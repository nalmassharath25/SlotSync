import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { generateToken } from "../src/modules/auth/token.utils.js";
import Appointment from "../src/modules/appointments/appointment.model.js";
import Availability from "../src/modules/availability/availability.model.js";
import {
  generateAvailableSlots,
  validateAvailabilityUpdate,
} from "../src/modules/availability/availability.service.js";
import Provider from "../src/modules/providers/provider.model.js";
import Service from "../src/modules/services/service.model.js";
import User from "../src/modules/users/user.model.js";

process.env.JWT_SECRET =
  "slotsync-availability-tests-only-secret-not-for-production-0123456789";
process.env.JWT_EXPIRES_IN = "1d";

const makeUser = (role = "provider") => ({
  _id: new mongoose.Types.ObjectId(),
  name: "Test User",
  email: "test@example.com",
  role,
  isActive: true,
});

const makeProvider = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(),
  timezone: "UTC",
  isActive: true,
  ...overrides,
});

const makeAvailability = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(),
  timezone: "UTC",
  weeklySchedule: [],
  exceptions: [],
  isActive: true,
  ...overrides,
});

function withModelMocks(mocks, callback) {
  const originals = [];
  const models = {
    provider: Provider,
    service: Service,
    availability: Availability,
    appointment: Appointment,
  };
  for (const [name, methods] of Object.entries(mocks)) {
    const model = models[name];
    for (const [method, replacement] of Object.entries(methods)) {
      originals.push([model, method, model[method]]);
      model[method] = replacement;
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
  const originalFindById = User.findById;
  User.findById = () => ({
    select: async () => user,
  });
  return Promise.resolve()
    .then(callback)
    .finally(() => {
      User.findById = originalFindById;
    });
}

function withAuth(user, callback) {
  const authorization = `Bearer ${generateToken(user._id)}`;
  const authorizedRequest = {
    get(path) {
      return request(app).get(path).set("Authorization", authorization);
    },
    patch(path) {
      return request(app).patch(path).set("Authorization", authorization);
    },
  };
  return withUserLookup(user, () => callback(authorizedRequest));
}

function queryChain(value) {
  const chain = {
    select() {
      return chain;
    },
    lean: async () => value,
  };
  return chain;
}

const validSchedule = (overrides = {}) => ({
  timezone: "UTC",
  weeklySchedule: [{
    dayOfWeek: 1,
    windows: [{ startTime: "09:00", endTime: "12:00" }],
  }],
  exceptions: [],
  ...overrides,
});

test("schedule validation accepts multiple intervals and closed exceptions", () => {
  const schedule = validateAvailabilityUpdate({
    ...validSchedule({
      weeklySchedule: [{
        dayOfWeek: 1,
        windows: [
          { startTime: "09:00", endTime: "10:00" },
          { startTime: "11:00", endTime: "12:00" },
        ],
      }],
    }),
    exceptions: [{
      date: "2030-01-07",
      isClosed: true,
      reason: "Holiday",
      windows: [],
    }],
  });
  assert.equal(schedule.weeklySchedule[0].windows.length, 2);
  assert.equal(schedule.exceptions[0].isClosed, true);
});

test("schedule validation rejects invalid weekdays, times, timezones, overlaps, and extra fields", () => {
  const invalidSchedules = [
    validSchedule({ weeklySchedule: [{ dayOfWeek: 7, windows: [] }] }),
    validSchedule({ weeklySchedule: [{ dayOfWeek: 1, windows: [
      { startTime: "9:00", endTime: "10:00" },
    ] }] }),
    validSchedule({ timezone: "Not/A_Timezone" }),
    validSchedule({ weeklySchedule: [{ dayOfWeek: 1, windows: [
      { startTime: "09:00", endTime: "10:30" },
      { startTime: "10:00", endTime: "11:00" },
    ] }] }),
    { ...validSchedule(), providerId: new mongoose.Types.ObjectId().toString() },
    { ...validSchedule(), exceptions: [{
      date: "2030-02-30",
      isClosed: true,
      windows: [],
    }] },
    { ...validSchedule(), exceptions: [{
      date: "2030-01-07",
      isClosed: false,
      windows: [],
    }] },
  ];

  for (const schedule of invalidSchedules) {
    assert.throws(() => validateAvailabilityUpdate(schedule));
  }
});

test("slot generation uses service duration and converts provider-local time to UTC", () => {
  const slots = generateAvailableSlots({
    date: "2030-01-07",
    timezone: "Asia/Kolkata",
    weeklySchedule: [{
      dayOfWeek: 1,
      windows: [{ startTime: "09:00", endTime: "10:00" }],
    }],
    durationMinutes: 30,
    now: new Date("2030-01-01T00:00:00.000Z"),
  });

  assert.deepEqual(slots.map(({ startAt, endAt }) => [startAt, endAt]), [
    ["2030-01-07T03:30:00.000Z", "2030-01-07T04:00:00.000Z"],
    ["2030-01-07T04:00:00.000Z", "2030-01-07T04:30:00.000Z"],
  ]);
});

test("slot generation excludes past slots, appointments, and closed days", () => {
  const args = {
    date: "2030-01-07",
    timezone: "UTC",
    weeklySchedule: [{
      dayOfWeek: 1,
      windows: [{ startTime: "09:00", endTime: "10:00" }],
    }],
    durationMinutes: 30,
    now: new Date("2030-01-07T09:00:00.000Z"),
    appointments: [{
      startAt: new Date("2030-01-07T09:30:00.000Z"),
      endAt: new Date("2030-01-07T10:00:00.000Z"),
    }],
  };
  assert.deepEqual(generateAvailableSlots(args), []);
  assert.deepEqual(generateAvailableSlots({
    ...args,
    now: new Date("2030-01-01T00:00:00.000Z"),
    appointments: [],
    exceptions: [{ date: "2030-01-07", isClosed: true, windows: [] }],
  }), []);
});

test("slot generation skips nonexistent daylight-saving local times", () => {
  const slots = generateAvailableSlots({
    date: "2030-03-10",
    timezone: "America/New_York",
    weeklySchedule: [{
      dayOfWeek: 0,
      windows: [{ startTime: "01:00", endTime: "04:00" }],
    }],
    durationMinutes: 30,
    now: new Date("2030-03-01T00:00:00.000Z"),
  });

  assert.equal(slots.some((slot) => slot.startAt === "2030-03-10T07:00:00.000Z"), true);
  assert.equal(slots.some((slot) => slot.startAt === "2030-03-10T06:30:00.000Z"), true);
});

test("provider can retrieve and update only their own availability fields", async () => {
  const user = makeUser();
  const provider = makeProvider();
  const existing = makeAvailability({
    providerId: provider._id,
    weeklySchedule: [],
    save: async function () { return this; },
  });
  let availabilityFilter;
  const response = await withModelMocks({
    provider: {
      findOne: (filter) => {
        assert.deepEqual(filter, { userId: user._id.toString(), isActive: true });
        return queryChain(provider);
      },
    },
    availability: {
      findOne: (filter) => {
        availabilityFilter = filter;
        return existing;
      },
    },
  }, () => withAuth(user, (authorizedRequest) =>
    authorizedRequest.patch("/api/availability/me").send({
      weeklySchedule: [{
        dayOfWeek: 2,
        windows: [{ startTime: "10:00", endTime: "12:00" }],
      }],
      timezone: "America/Los_Angeles",
    })
  ));

  assert.equal(response.status, 200);
  assert.equal(availabilityFilter.providerId.toString(), provider._id.toString());
  assert.equal(existing.timezone, "America/Los_Angeles");
  assert.equal(existing.weeklySchedule[0].dayOfWeek, 2);
  assert.equal(response.body.data.availability.providerId, provider._id.toString());
});

test("provider availability retrieval is scoped to the authenticated profile", async () => {
  const user = makeUser();
  const provider = makeProvider();
  const availability = makeAvailability({
    providerId: provider._id,
    weeklySchedule: [{
      dayOfWeek: 3,
      windows: [{ startTime: "08:00", endTime: "09:00" }],
    }],
  });
  let availabilityFilter;

  const response = await withModelMocks({
    provider: {
      findOne: () => queryChain(provider),
    },
    availability: {
      findOne: (filter) => {
        availabilityFilter = filter;
        return queryChain(availability);
      },
    },
  }, () => withAuth(user, (authorizedRequest) =>
    authorizedRequest.get("/api/availability/me")
  ));

  assert.equal(response.status, 200);
  assert.equal(availabilityFilter.providerId.toString(), provider._id.toString());
  assert.equal(response.body.data.availability.weeklySchedule[0].dayOfWeek, 3);
});

test("availability management requires authentication and provider role", async () => {
  const unauthenticated = await request(app).get("/api/availability/me");
  const customer = makeUser("customer");
  const forbidden = await withAuth(customer, (authorizedRequest) =>
    authorizedRequest.patch("/api/availability/me").send(validSchedule())
  );
  assert.equal(unauthenticated.status, 401);
  assert.equal(forbidden.status, 403);
});

test("slot lookup requires customer role and rejects invalid IDs", async () => {
  const providerUser = makeUser();
  const customer = makeUser("customer");
  const forbidden = await withAuth(providerUser, (authorizedRequest) =>
    authorizedRequest.get("/api/availability/slots")
  );
  const invalidId = await withAuth(customer, (authorizedRequest) =>
    authorizedRequest.get("/api/availability/slots?providerId=bad&serviceId=bad&date=2030-01-07")
  );
  assert.equal(forbidden.status, 403);
  assert.equal(invalidId.status, 400);
});

test("customer slot lookup excludes active appointment conflicts", async () => {
  const customer = makeUser("customer");
  const provider = makeProvider();
  const serviceId = new mongoose.Types.ObjectId();
  const availability = makeAvailability({
    providerId: provider._id,
    weeklySchedule: [{
      dayOfWeek: 1,
      windows: [{ startTime: "09:00", endTime: "10:00" }],
    }],
  });
  let appointmentFilter;
  const response = await withModelMocks({
    provider: {
      findOne: () => queryChain(provider),
    },
    service: {
      findOne: () => queryChain({
        _id: serviceId,
        durationMinutes: 30,
      }),
    },
    availability: {
      findOne: () => queryChain(availability),
    },
    appointment: {
      find: (filter) => {
        appointmentFilter = filter;
        return queryChain([{
          startAt: new Date("2030-01-07T09:15:00.000Z"),
          endAt: new Date("2030-01-07T09:45:00.000Z"),
        }]);
      },
    },
  }, () => withAuth(customer, (authorizedRequest) =>
    authorizedRequest.get(
      `/api/availability/slots?providerId=${provider._id}&serviceId=${serviceId}&date=2030-01-07`
    )
  ));

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data.slots, []);
  assert.deepEqual(appointmentFilter.status, { $in: ["pending", "confirmed"] });
  assert.equal(appointmentFilter.providerId, provider._id.toString());
});
