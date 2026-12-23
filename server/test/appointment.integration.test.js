import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { generateToken } from "../src/modules/auth/token.utils.js";
import Appointment from "../src/modules/appointments/appointment.model.js";
import Availability from "../src/modules/availability/availability.model.js";
import Provider from "../src/modules/providers/provider.model.js";
import Service from "../src/modules/services/service.model.js";
import User from "../src/modules/users/user.model.js";
import {
  getDedicatedMongoTestUri,
  verifyDedicatedMongoTestConnection,
} from "./support/mongo-test-config.js";

const mongoUri = getDedicatedMongoTestUri();
const skipReason = mongoUri
  ? false
  : "Set SLOTSYNC_TEST_MONGODB_URI to the isolated local slotsync_integration_test replica-set URI";

test("concurrent overlapping bookings allow only one transaction to commit", {
  skip: skipReason,
}, async () => {
  process.env.JWT_SECRET =
    "slotsync-test-only-appointment-integration-secret-never-use-in-production-0123456789";
  process.env.JWT_EXPIRES_IN = "1d";
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  const created = { users: [], providers: [], services: [], availabilities: [], appointments: [] };
  try {
    await verifyDedicatedMongoTestConnection(mongoose.connection);

    const customerA = await User.create({
      name: "Concurrency Customer A",
      email: `booking-a-${new mongoose.Types.ObjectId()}@example.test`,
      passwordHash: "not-used",
      role: "customer",
    });
    const customerB = await User.create({
      name: "Concurrency Customer B",
      email: `booking-b-${new mongoose.Types.ObjectId()}@example.test`,
      passwordHash: "not-used",
      role: "customer",
    });
    created.users.push(customerA._id, customerB._id);
    const providerUser = await User.create({
      name: "Concurrency Provider",
      email: `booking-provider-${new mongoose.Types.ObjectId()}@example.test`,
      passwordHash: "not-used",
      role: "provider",
    });
    created.users.push(providerUser._id);

    const provider = await Provider.create({
      userId: providerUser._id,
      businessName: "Concurrency Test Provider",
      category: "Testing",
      timezone: "UTC",
    });
    created.providers.push(provider._id);
    const service = await Service.create({
      providerId: provider._id,
      name: "Test Appointment",
      durationMinutes: 30,
      priceMinor: 1000,
    });
    created.services.push(service._id);
    const longService = await Service.create({
      providerId: provider._id,
      name: "Long Test Appointment",
      durationMinutes: 60,
      priceMinor: 2000,
    });
    created.services.push(longService._id);

    const startAt = new Date(Date.now() + 3 * 24 * 60 * 60_000);
    startAt.setUTCHours(10, 0, 0, 0);
    const date = startAt.toISOString().slice(0, 10);
    const availability = await Availability.create({
      providerId: provider._id,
      timezone: "UTC",
      weeklySchedule: [{
        dayOfWeek: startAt.getUTCDay(),
        windows: [{ startTime: "09:00", endTime: "12:00" }],
      }],
      exceptions: [],
    });
    created.availabilities.push(availability._id);

    const authorize = (user) =>
      `Bearer ${generateToken(user._id)}`;
    const longStart = new Date(startAt.getTime() - 60 * 60_000);
    const longBooking = await request(app)
      .post("/api/appointments")
      .set("Authorization", authorize(customerA))
      .send({
        providerId: provider._id.toString(),
        serviceId: longService._id.toString(),
        startAt: longStart.toISOString(),
      });
    assert.equal(longBooking.status, 201);
    created.appointments.push(longBooking.body.data.appointment.id);

    const overlappingBooking = await request(app)
      .post("/api/appointments")
      .set("Authorization", authorize(customerB))
      .send({
        providerId: provider._id.toString(),
        serviceId: service._id.toString(),
        startAt: new Date(longStart.getTime() + 30 * 60_000).toISOString(),
      });
    assert.equal(overlappingBooking.status, 409);

    const body = {
      providerId: provider._id.toString(),
      serviceId: service._id.toString(),
      startAt: startAt.toISOString(),
    };
    const responses = await Promise.all([
      request(app).post("/api/appointments")
        .set("Authorization", authorize(customerA)).send(body),
      request(app).post("/api/appointments")
        .set("Authorization", authorize(customerB)).send(body),
    ]);

    assert.deepEqual(
      responses.map((response) => response.status).sort(),
      [201, 409]
    );
    const winnerIndex = responses.findIndex((response) => response.status === 201);
    const winningCustomer = winnerIndex === 0 ? customerA : customerB;
    const bookings = await Appointment.find({
  providerId: provider._id,
  startAt: startAt,
});
    assert.equal(bookings.length, 1);
    created.appointments.push(...bookings.map((appointment) => appointment._id));

    const original = bookings[0];
    const failedReschedule = await request(app)
      .patch(`/api/appointments/${original._id}/reschedule`)
      .set("Authorization", authorize(winningCustomer))
      .send({ startAt: new Date(startAt.getTime() + 4 * 60 * 60_000).toISOString() });
    assert.equal(failedReschedule.status, 409);
    const preserved = await Appointment.findById(original._id);
    assert.equal(preserved.status, "pending");

    const movedStart = new Date(startAt.getTime() + 60 * 60_000);
    const rescheduled = await request(app)
      .patch(`/api/appointments/${original._id}/reschedule`)
      .set("Authorization", authorize(winningCustomer))
      .send({ startAt: movedStart.toISOString() });
    assert.equal(rescheduled.status, 200);
    assert.equal(rescheduled.body.data.appointment.startAt, movedStart.toISOString());
    const updatedOriginal = await Appointment.findById(original._id);
    assert.equal(updatedOriginal.status, "cancelled");

    const getSlots = () => request(app)
      .get("/api/availability/slots")
      .query({
        providerId: provider._id.toString(),
        serviceId: service._id.toString(),
        date,
      })
      .set("Authorization", authorize(winningCustomer));
    const slotsAfterReschedule = (await getSlots()).body.data.slots;
    assert.ok(slotsAfterReschedule.some((slot) => slot.startAt === startAt.toISOString()));
    assert.ok(!slotsAfterReschedule.some((slot) => slot.startAt === movedStart.toISOString()));

    const cancelReplacement = await request(app)
      .patch(`/api/appointments/${rescheduled.body.data.appointment.id}/cancel`)
      .set("Authorization", authorize(winningCustomer))
      .send({ reason: "Integration test cleanup" });
    assert.equal(cancelReplacement.status, 200);
    const slotsAfterCancellation = (await getSlots()).body.data.slots;
    assert.ok(slotsAfterCancellation.some((slot) => slot.startAt === movedStart.toISOString()));
  } finally {
    await Appointment.deleteMany({ providerId: { $in: created.providers } });
    await Availability.deleteMany({ _id: { $in: created.availabilities } });
    await Service.deleteMany({ _id: { $in: created.services } });
    await Provider.deleteMany({ _id: { $in: created.providers } });
    await User.deleteMany({ _id: { $in: created.users } });
    await mongoose.disconnect();
  }
});
