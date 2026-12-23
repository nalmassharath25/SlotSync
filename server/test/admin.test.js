import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { generateToken } from "../src/modules/auth/token.utils.js";
import Appointment from "../src/modules/appointments/appointment.model.js";
import Provider from "../src/modules/providers/provider.model.js";
import Service from "../src/modules/services/service.model.js";
import User from "../src/modules/users/user.model.js";

process.env.JWT_SECRET =
  "slotsync-admin-tests-only-secret-never-use-in-production-0123456789";
process.env.JWT_EXPIRES_IN = "1d";

const models = {
  appointment: Appointment,
  provider: Provider,
  service: Service,
  user: User,
};

const makeUser = (role = "admin", overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(),
  name: "Admin Test User",
  email: "admin@example.test",
  role,
  isActive: true,
  passwordHash: "never-return-this",
  resetToken: "private-auth-secret",
  emailVerifiedAt: null,
  createdAt: new Date("2030-01-01T00:00:00.000Z"),
  updatedAt: new Date("2030-01-02T00:00:00.000Z"),
  ...overrides,
});

const makeProvider = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(),
  userId: new mongoose.Types.ObjectId(),
  businessName: "Admin Test Clinic",
  description: "Provider profile",
  category: "Healthcare",
  timezone: "UTC",
  isActive: true,
  createdAt: new Date("2030-01-01T00:00:00.000Z"),
  updatedAt: new Date("2030-01-02T00:00:00.000Z"),
  ...overrides,
});

const makeAppointment = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(),
  customerId: new mongoose.Types.ObjectId(),
  providerId: new mongoose.Types.ObjectId(),
  serviceId: new mongoose.Types.ObjectId(),
  startAt: new Date("2030-02-01T10:00:00.000Z"),
  endAt: new Date("2030-02-01T10:30:00.000Z"),
  status: "pending",
  serviceSnapshot: {
    name: "Consultation",
    durationMinutes: 30,
    priceMinor: 2000,
    currency: "INR",
  },
  notes: "",
  createdAt: new Date("2030-01-30T00:00:00.000Z"),
  updatedAt: new Date("2030-01-30T00:00:00.000Z"),
  ...overrides,
});

function withModelMocks(mocks, callback) {
  const originals = [];
  for (const [modelName, methods] of Object.entries(mocks)) {
    for (const [method, replacement] of Object.entries(methods)) {
      const model = models[modelName];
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
    patch(path) {
      return request(app).patch(path).set("Authorization", authorization);
    },
  };

  return withUserLookup(user, () => callback(authorized));
}

function queryChain(value, onSelect) {
  const chain = {
    select(fields) {
      onSelect?.(fields);
      return chain;
    },
    sort() {
      return chain;
    },
    skip() {
      return chain;
    },
    limit() {
      return chain;
    },
    lean: async () => value,
  };

  return chain;
}

test("admin can retrieve dashboard totals, all appointment statuses, and recent bookings", async () => {
  const admin = makeUser();
  const appointment = makeAppointment();
  const countCalls = [];
  const statusAggregation = [{
    _id: "pending",
    count: 3,
  }, {
    _id: "confirmed",
    count: 2,
  }];
  const response = await withModelMocks({
    user: {
      countDocuments: async (filter) => {
        countCalls.push(["users", filter]);
        return filter.role === "customer" ? 12 : 0;
      },
    },
    provider: {
      countDocuments: async (filter) => {
        countCalls.push(["providers", filter]);
        return filter.isActive === true
          ? 4
          : filter.isActive === false
            ? 2
            : 6;
      },
    },
    service: {
      countDocuments: async () => 9,
    },
    appointment: {
      countDocuments: async () => 25,
      aggregate: async () => statusAggregation,
      find: () => queryChain([appointment]),
    },
  }, () => withAuth(admin, (authorized) =>
    authorized.get("/api/admin/dashboard")
  ));

  assert.equal(response.status, 200);
  assert.equal(response.body.data.totalCustomers, 12);
  assert.equal(response.body.data.totalProviders, 6);
  assert.equal(response.body.data.activeProviders, 4);
  assert.equal(response.body.data.inactiveProviders, 2);
  assert.equal(response.body.data.totalServices, 9);
  assert.equal(response.body.data.totalAppointments, 25);
  assert.deepEqual(response.body.data.appointmentsByStatus, {
    pending: 3,
    confirmed: 2,
    cancelled: 0,
    completed: 0,
    no_show: 0,
  });
  assert.equal(response.body.data.recentAppointments[0].id, appointment._id.toString());
  assert.equal(countCalls.length, 4);
});

test("admin endpoints reject unauthenticated and non-admin requests", async () => {
  const unauthorized = await request(app).get("/api/admin/dashboard");
  const customer = makeUser("customer");
  const forbidden = await withAuth(customer, (authorized) =>
    authorized.get("/api/admin/users")
  );

  assert.equal(unauthorized.status, 401);
  assert.equal(forbidden.status, 403);
});

test("admin user listing supports pagination, search, role filtering, and omits secrets", async () => {
  const admin = makeUser();
  const user = makeUser("customer");
  let filter;
  let selection;
  const response = await withModelMocks({
    user: {
      find: (query) => {
        filter = query;
        return queryChain([user], (fields) => {
          selection = fields;
        });
      },
      countDocuments: async () => 1,
    },
  }, () => withAuth(admin, (authorized) =>
    authorized.get("/api/admin/users?page=2&limit=5&role=customer&search=.*")
  ));

  assert.equal(response.status, 200);
  assert.equal(response.body.pagination.page, 2);
  assert.equal(response.body.pagination.limit, 5);
  assert.equal(filter.role, "customer");
  assert.equal(filter.$or[0].name.source, "\\.\\*");
  assert.match(selection, /name email role/);
  assert.doesNotMatch(selection, /passwordHash|resetToken/);
  assert.equal("passwordHash" in response.body.data[0], false);
  assert.equal("resetToken" in response.body.data[0], false);
});

test("admin user listing rejects invalid role, pagination, and unknown query fields", async () => {
  const admin = makeUser();
  const responses = await withAuth(admin, async (authorized) => Promise.all([
    authorized.get("/api/admin/users?role=superadmin"),
    authorized.get("/api/admin/users?limit=500"),
    authorized.get("/api/admin/users?passwordHash=x"),
  ]));

  assert.deepEqual(responses.map((response) => response.status), [
    400,
    400,
    400,
  ]);
});

test("admin provider listing supports active filtering and omits user data", async () => {
  const admin = makeUser();
  const provider = makeProvider({ isActive: false });
  let filter;
  let selection;

  const response = await withModelMocks({
    provider: {
      find: (query) => {
        filter = query;
        return queryChain([provider], (fields) => {
          selection = fields;
        });
      },
      countDocuments: async () => 1,
    },
  }, () => withAuth(admin, (authorized) =>
    authorized.get("/api/admin/providers?isActive=false&search=clinic")
  ));

  assert.equal(response.status, 200);
  assert.equal(filter.isActive, false);
  assert.equal(filter.$or[0].businessName.flags.includes("i"), true);
  assert.doesNotMatch(selection, /userId|email|password/);
  assert.equal(response.body.data[0].isActive, false);
});

test("admin can activate or deactivate a provider without changing other fields", async () => {
  const admin = makeUser();
  const provider = makeProvider({ isActive: true });
  let filter;
  const updates = [];
  const [response, activated] = await withModelMocks({
    provider: {
      findOneAndUpdate: (query, changes) => {
        filter = query;
        updates.push(changes);
        provider.isActive = changes.$set.isActive;
        return queryChain(provider);
      },
    },
  }, () => withAuth(admin, async (authorized) => {
    const deactivated = await authorized
      .patch(`/api/admin/providers/${provider._id}/status`)
      .send({ isActive: false });
    const activated = await authorized
      .patch(`/api/admin/providers/${provider._id}/status`)
      .send({ isActive: true });
    return [deactivated, activated];
  }));

  assert.equal(response.status, 200);
  assert.deepEqual(filter, { _id: provider._id.toString() });
  assert.deepEqual(updates[0], { $set: { isActive: false } });
  assert.equal(response.body.data.provider.isActive, false);
  assert.equal(activated.status, 200);
  assert.deepEqual(updates[1], { $set: { isActive: true } });
  assert.equal(activated.body.data.provider.isActive, true);
});

test("admin provider status rejects malformed IDs, extra fields, and missing providers", async () => {
  const admin = makeUser();
  const providerId = new mongoose.Types.ObjectId();
  const responses = await withModelMocks({
    provider: {
      findOneAndUpdate: () => queryChain(null),
    },
  }, () => withAuth(admin, async (authorized) => Promise.all([
    authorized.patch("/api/admin/providers/bad-id/status")
      .send({ isActive: false }),
    authorized.patch(`/api/admin/providers/${providerId}/status`)
      .send({ isActive: false, role: "admin" }),
    authorized.patch(`/api/admin/providers/${providerId}/status`)
      .send({ isActive: false }),
  ])));

  assert.deepEqual(responses.map((response) => response.status), [
    400,
    400,
    404,
  ]);
});

test("admin appointment monitoring filters by status, provider, and inclusive UTC dates", async () => {
  const admin = makeUser();
  const providerId = new mongoose.Types.ObjectId();
  const appointment = makeAppointment();
  let filter;

  const response = await withModelMocks({
    appointment: {
      find: (query) => {
        filter = query;
        return queryChain([appointment]);
      },
      countDocuments: async () => 1,
    },
  }, () => withAuth(admin, (authorized) =>
    authorized.get(
      `/api/admin/appointments?status=confirmed&providerId=${providerId}&dateFrom=2030-02-01&dateTo=2030-02-02`
    )
  ));

  assert.equal(response.status, 200);
  assert.equal(filter.status, "confirmed");
  assert.equal(filter.providerId, providerId.toString());
  assert.equal(filter.startAt.$gte.toISOString(), "2030-02-01T00:00:00.000Z");
  assert.equal(filter.startAt.$lt.toISOString(), "2030-02-03T00:00:00.000Z");
  assert.equal(response.body.data[0].customerId, appointment.customerId.toString());
});

test("admin appointment monitoring rejects invalid status, IDs, dates, and date ranges", async () => {
  const admin = makeUser();
  const responses = await withAuth(admin, async (authorized) => Promise.all([
    authorized.get("/api/admin/appointments?status=scheduled"),
    authorized.get("/api/admin/appointments?providerId=bad"),
    authorized.get("/api/admin/appointments?dateFrom=2030-02-30"),
    authorized.get("/api/admin/appointments?dateFrom=2030-02-03&dateTo=2030-02-01"),
  ]));

  assert.deepEqual(responses.map((response) => response.status), [
    400,
    400,
    400,
    400,
  ]);
});
