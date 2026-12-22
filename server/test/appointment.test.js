import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { generateToken } from "../src/modules/auth/token.utils.js";
import Appointment from "../src/modules/appointments/appointment.model.js";
import {
  cancelCustomerAppointment,
  canTransitionStatus,
  createCustomerAppointment,
  parseBookingInput,
  updateProviderAppointmentStatus,
} from "../src/modules/appointments/appointment.service.js";
import Availability from "../src/modules/availability/availability.model.js";
import Provider from "../src/modules/providers/provider.model.js";
import Service from "../src/modules/services/service.model.js";
import User from "../src/modules/users/user.model.js";

process.env.JWT_SECRET =
  "slotsync-appointment-tests-only-secret-not-for-production-0123456789";
process.env.JWT_EXPIRES_IN = "1d";

const makeUser = (role = "customer") => ({
  _id: new mongoose.Types.ObjectId(),
  name: "Test User",
  email: "appointment-test@example.com",
  role,
  isActive: true,
});

function withModelMocks(mocks, callback) {
  const models = {
    appointment: Appointment,
    availability: Availability,
    provider: Provider,
    service: Service,
    user: User,
  };
  const originals = [];
  for (const [name, methods] of Object.entries(mocks)) {
    for (const [method, replacement] of Object.entries(methods)) {
      originals.push([models[name], method, models[name][method]]);
      models[name][method] = replacement;
    }
  }
  return Promise.resolve()
    .then(callback)
    .finally(() => {
      for (const [model, method, original] of originals.reverse()) {
        model[method] = original;
      }
    });
}

function withUserLookup(user, callback) {
  const original = User.findById;
  User.findById = () => ({ select: async () => user });
  return Promise.resolve()
    .then(callback)
    .finally(() => {
      User.findById = original;
    });
}

function withAuth(user, callback) {
  const authorization = `Bearer ${generateToken(user._id)}`;
  const authorized = {
    get(path) {
      return request(app).get(path).set("Authorization", authorization);
    },
    post(path) {
      return request(app).post(path).set("Authorization", authorization);
    },
    patch(path) {
      return request(app).patch(path).set("Authorization", authorization);
    },
  };
  return withUserLookup(user, () => callback(authorized));
}

function queryChain(value) {
  const chain = {
    select() { return chain; },
    session() { return chain; },
    lean: async () => value,
  };
  return chain;
}

const futureStart = () => {
  const date = new Date(Date.now() + 3 * 24 * 60 * 60_000);
  date.setUTCHours(9, 0, 0, 0);
  return date;
};

test("booking input validates ObjectIds and timestamp format and rejects mass assignment", () => {
  const valid = {
    providerId: new mongoose.Types.ObjectId().toString(),
    serviceId: new mongoose.Types.ObjectId().toString(),
    startAt: futureStart().toISOString(),
    notes: "First visit",
  };
  assert.deepEqual(parseBookingInput(valid), valid);
  for (const input of [
    { ...valid, providerId: "bad" },
    { ...valid, startAt: "2030-01-01 09:00" },
    { ...valid, customerId: new mongoose.Types.ObjectId().toString() },
    { ...valid, priceMinor: 1 },
    { ...valid, durationMinutes: 5 },
  ]) {
    assert.throws(() => parseBookingInput(input));
  }
});

test("status transitions reject reopening terminal appointments", () => {
  assert.equal(canTransitionStatus("pending", "confirmed"), true);
  assert.equal(canTransitionStatus("confirmed", "completed"), true);
  assert.equal(canTransitionStatus("pending", "completed"), false);
  assert.equal(canTransitionStatus("cancelled", "confirmed"), false);
  assert.equal(canTransitionStatus("completed", "cancelled"), false);
});

test("appointment booking requires customer authentication", async () => {
  const missing = await request(app).post("/api/appointments").send({});
  const provider = makeUser("provider");
  const forbidden = await withAuth(provider, (authorized) =>
    authorized.post("/api/appointments").send({})
  );
  assert.equal(missing.status, 401);
  assert.equal(forbidden.status, 403);
});

test("booking derives duration, price, owner, and end time from stored records", async () => {
  const customer = makeUser();
  const provider = {
    _id: new mongoose.Types.ObjectId(),
    timezone: "UTC",
    isActive: true,
  };
  const service = {
    _id: new mongoose.Types.ObjectId(),
    providerId: provider._id,
    name: "Consultation",
    durationMinutes: 30,
    priceMinor: 2500,
    currency: "INR",
  };
  const startAt = futureStart();
  const localDay = startAt.getUTCDay();
  const date = startAt.toISOString().slice(0, 10);
  const startHour = String(startAt.getUTCHours()).padStart(2, "0");
  const endHour = String(startAt.getUTCHours()).padStart(2, "0");
  const availability = {
    timezone: "UTC",
    weeklySchedule: [{
      dayOfWeek: localDay,
      windows: [{ startTime: `${startHour}:00`, endTime: `${String(Number(endHour) + 1).padStart(2, "0")}:00` }],
    }],
    exceptions: [],
  };
  const createdDocument = {
    _id: new mongoose.Types.ObjectId(),
    customerId: customer._id,
    providerId: provider._id,
    serviceId: service._id,
    startAt,
    endAt: new Date(startAt.getTime() + 30 * 60_000),
    timezone: "UTC",
    status: "pending",
    serviceSnapshot: {
      name: service.name,
      durationMinutes: service.durationMinutes,
      priceMinor: service.priceMinor,
      currency: service.currency,
    },
    notes: "",
  };
  const originalStartSession = mongoose.startSession;
  mongoose.startSession = async () => ({
    withTransaction: async (callback) => callback({}),
    endSession: async () => {},
  });
  try {
    const result = await withModelMocks({
      provider: {
        findOne: () => queryChain(provider),
        updateOne: async () => ({ matchedCount: 1 }),
      },
      service: {
        findOne: () => queryChain(service),
      },
      availability: {
        findOne: () => queryChain(availability),
      },
      appointment: {
        findOne: () => queryChain(null),
        create: async (docs) => {
          assert.equal(docs[0].customerId.toString(), customer._id.toString());
          assert.equal(docs[0].endAt.getTime(), startAt.getTime() + 30 * 60_000);
          assert.equal(docs[0].serviceSnapshot.priceMinor, 2500);
          assert.equal(docs[0].serviceSnapshot.durationMinutes, 30);
          return [createdDocument];
        },
      },
    }, () => createCustomerAppointment(customer._id.toString(), {
      providerId: provider._id.toString(),
      serviceId: service._id.toString(),
      startAt: startAt.toISOString(),
    }));

    assert.equal(result.customerId, customer._id.toString());
    assert.equal(result.endAt.getTime(), startAt.getTime() + 30 * 60_000);
  } finally {
    mongoose.startSession = originalStartSession;
  }
});

test("inactive providers cannot receive new bookings", async () => {
  const customer = makeUser();
  const providerId = new mongoose.Types.ObjectId();
  const serviceId = new mongoose.Types.ObjectId();
  const startAt = futureStart();
  let providerFilter;
  let transactionStarted = false;
  const originalStartSession = mongoose.startSession;
  mongoose.startSession = async () => {
    transactionStarted = true;
    throw new Error("Inactive provider should be rejected before transaction");
  };

  try {
    await withModelMocks({
      provider: {
        findOne: (filter) => {
          providerFilter = filter;
          return queryChain(null);
        },
      },
      service: {
        findOne: () => queryChain({
          _id: serviceId,
          providerId,
          durationMinutes: 30,
          name: "Consultation",
          priceMinor: 1000,
          currency: "INR",
        }),
      },
      availability: {
        findOne: () => queryChain({
          timezone: "UTC",
          weeklySchedule: [],
          exceptions: [],
        }),
      },
    }, async () => assert.rejects(
      createCustomerAppointment(customer._id.toString(), {
        providerId: providerId.toString(),
        serviceId: serviceId.toString(),
        startAt: startAt.toISOString(),
      }),
      { statusCode: 404 }
    ));
  } finally {
    mongoose.startSession = originalStartSession;
  }

  assert.deepEqual(providerFilter, {
    _id: providerId.toString(),
    isActive: true,
  });
  assert.equal(transactionStarted, false);
});

test("provider appointment listing and status changes require provider role", async () => {
  const customer = makeUser();
  const response = await withAuth(customer, (authorized) =>
    authorized.get("/api/appointments/provider")
  );
  assert.equal(response.status, 403);
});

test("customers can cancel only an appointment they own", async () => {
  const customer = makeUser();
  const appointmentId = new mongoose.Types.ObjectId();
  const appointment = {
    _id: appointmentId,
    customerId: customer._id,
    providerId: new mongoose.Types.ObjectId(),
    serviceId: new mongoose.Types.ObjectId(),
    startAt: futureStart(),
    endAt: new Date(futureStart().getTime() + 30 * 60_000),
    timezone: "UTC",
    status: "confirmed",
    serviceSnapshot: {
      name: "Consultation",
      durationMinutes: 30,
      priceMinor: 1000,
      currency: "INR",
    },
    notes: "",
    save: async function () { return this; },
  };
  let filter;
  const cancelled = await withModelMocks({
    appointment: {
      findOne: (value) => {
        filter = value;
        return appointment;
      },
    },
  }, () => cancelCustomerAppointment(customer._id.toString(), appointmentId.toString(), {
    reason: "Changed plans",
  }));
  assert.equal(filter.customerId, customer._id.toString());
  assert.equal(cancelled.status, "cancelled");
  assert.equal(cancelled.cancellationReason, "Changed plans");
  assert.equal(appointment.cancelledBy.toString(), customer._id.toString());

  await withModelMocks({
    appointment: {
      findOne: (value) => {
        assert.equal(value.customerId, customer._id.toString());
        return null;
      },
    },
  }, async () => assert.rejects(
    cancelCustomerAppointment(
      customer._id.toString(),
      new mongoose.Types.ObjectId().toString(),
      {}
    ),
    { statusCode: 404 }
  ));
});

test("provider status update enforces provider ownership and valid transitions", async () => {
  const providerUser = makeUser("provider");
  const provider = { _id: new mongoose.Types.ObjectId() };
  const appointment = {
    _id: new mongoose.Types.ObjectId(),
    customerId: new mongoose.Types.ObjectId(),
    providerId: provider._id,
    serviceId: new mongoose.Types.ObjectId(),
    startAt: futureStart(),
    endAt: new Date(futureStart().getTime() + 30 * 60_000),
    timezone: "UTC",
    status: "pending",
    serviceSnapshot: {
      name: "Consultation",
      durationMinutes: 30,
      priceMinor: 1000,
      currency: "INR",
    },
    notes: "",
    save: async function () { return this; },
  };
  let lookup;
  let appointmentFilter;
  const updated = await withModelMocks({
    provider: {
      findOne: (filter) => {
        lookup = filter;
        return queryChain(provider);
      },
    },
    appointment: {
      findOne: (filter) => {
        appointmentFilter = filter;
        return appointment;
      },
    },
  }, () => updateProviderAppointmentStatus(
    providerUser._id.toString(),
    appointment._id.toString(),
    { status: "confirmed" }
  ));
  assert.deepEqual(lookup, {
    userId: providerUser._id.toString(),
    isActive: true,
  });
  assert.equal(appointmentFilter.providerId.toString(), provider._id.toString());
  assert.equal(updated.status, "confirmed");

  appointment.status = "completed";
  await withModelMocks({
    provider: { findOne: () => queryChain(provider) },
    appointment: { findOne: () => appointment },
  }, async () => assert.rejects(
    updateProviderAppointmentStatus(
      providerUser._id.toString(),
      appointment._id.toString(),
      { status: "cancelled" }
    ),
    { statusCode: 409 }
  ));
});
