import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { generateToken } from "../src/modules/auth/token.utils.js";
import Provider from "../src/modules/providers/provider.model.js";
import User from "../src/modules/users/user.model.js";

process.env.JWT_SECRET =
  "slotsync-provider-tests-only-secret-not-for-production-0123456789";
process.env.JWT_EXPIRES_IN = "1d";

const publicProvider = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(),
  businessName: "Example Clinic",
  description: "A public clinic profile",
  category: "Healthcare",
  timezone: "Asia/Kolkata",
  createdAt: new Date("2030-01-01T00:00:00.000Z"),
  updatedAt: new Date("2030-01-02T00:00:00.000Z"),
  ...overrides,
});

function providerUser(role = "provider") {
  return {
    _id: new mongoose.Types.ObjectId(),
    name: "Private User Name",
    email: "private@example.com",
    role,
    isActive: true,
    passwordHash: "never-include-this",
  };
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

function withProviderMocks(mocks, callback) {
  const originals = new Map();

  for (const [key, value] of Object.entries(mocks)) {
    originals.set(key, Provider[key]);
    Provider[key] = value;
  }

  return Promise.resolve()
    .then(callback)
    .finally(() => {
      for (const [key, value] of originals) {
        Provider[key] = value;
      }
    });
}

function withProviderSave(save, callback) {
  const originalSave = Provider.prototype.save;
  Provider.prototype.save = save;

  return Promise.resolve()
    .then(callback)
    .finally(() => {
      Provider.prototype.save = originalSave;
    });
}

function withAuth(user, callback) {
  const authorization = `Bearer ${generateToken(user._id)}`;
  const authenticatedRequest = {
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

  return withUserLookup(user, () => callback(authenticatedRequest));
}

function queryChain(value) {
  const chain = {
    select() {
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

test("GET /api/providers lists only active public profiles with bounded pagination", async () => {
  const provider = publicProvider();
  let filter;

  const response = await withProviderMocks({
    find: (query) => {
      filter = query;
      return queryChain([provider]);
    },
    countDocuments: async () => 1,
  }, () => request(app).get("/api/providers?page=2&limit=5"));

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.data[0].id, provider._id.toString());
  assert.equal(response.body.pagination.page, 2);
  assert.equal(response.body.pagination.limit, 5);
  assert.equal(filter.isActive, true);
  assert.equal("userId" in response.body.data[0], false);
  assert.equal("passwordHash" in response.body.data[0], false);
});

test("provider listing safely escapes search input", async () => {
  let filter;

  const response = await withProviderMocks({
    find: (query) => {
      filter = query;
      return queryChain([]);
    },
    countDocuments: async () => 0,
  }, () => request(app).get("/api/providers?search=.*"));

  assert.equal(response.status, 200);
  assert.equal(filter.$or.length, 3);
  assert.equal(filter.$or[0].businessName.source, "\\.\\*");
});

test("provider listing rejects invalid query fields and unbounded limits", async () => {
  const invalidLimit = await request(app)
    .get("/api/providers?limit=1000");
  const unknownQueryField = await request(app)
    .get("/api/providers?role=admin");

  assert.equal(invalidLimit.status, 400);
  assert.equal(unknownQueryField.status, 400);
});

test("GET /api/providers/:id returns an active public profile", async () => {
  const provider = publicProvider();
  let filter;

  const response = await withProviderMocks({
    findOne: (query) => {
      filter = query;
      return queryChain(provider);
    },
  }, () => request(app).get(`/api/providers/${provider._id}`));

  assert.equal(response.status, 200);
  assert.equal(response.body.data.provider.id, provider._id.toString());
  assert.equal(filter.isActive, true);
  assert.equal("userId" in response.body.data.provider, false);
});

test("provider detail rejects malformed IDs and returns 404 for missing profiles", async () => {
  const invalidIdResponse = await request(app)
    .get("/api/providers/not-an-object-id");
  const missingResponse = await withProviderMocks({
    findOne: () => queryChain(null),
  }, () => request(app).get(
    `/api/providers/${new mongoose.Types.ObjectId()}`
  ));

  assert.equal(invalidIdResponse.status, 400);
  assert.equal(missingResponse.status, 404);
});

test("GET /api/providers/me requires provider authorization and uses the user ID", async () => {
  const user = providerUser();
  const provider = publicProvider();
  let filter;

  const response = await withProviderMocks({
    findOne: (query) => {
      filter = query;
      return queryChain(provider);
    },
  }, () => withAuth(user, (authorizedRequest) =>
    authorizedRequest.get("/api/providers/me")
  ));

  assert.equal(response.status, 200);
  assert.equal(filter.userId, user._id.toString());
  assert.equal(filter.isActive, true);
});

test("GET /api/providers/me returns a clear 404 when an authorized provider has no profile", async () => {
  const user = providerUser();
  const response = await withProviderMocks({
    findOne: () => queryChain(null),
  }, () => withAuth(user, (authorizedRequest) =>
    authorizedRequest.get("/api/providers/me")
  ));

  assert.equal(response.status, 404);
  assert.equal(response.body.code, "PROVIDER_PROFILE_NOT_FOUND");
  assert.match(response.body.message, /Create your business profile/);
});

test("provider self-service endpoints return 401 without authentication", async () => {
  const response = await request(app)
    .get("/api/providers/me");

  assert.equal(response.status, 401);
});

test("customers cannot create or update provider profiles", async () => {
  const user = providerUser("customer");
  const responses = await withAuth(user, async (authorizedRequest) => Promise.all([
    authorizedRequest
      .post("/api/providers")
      .send({ businessName: "Example Clinic", category: "Healthcare" }),
    authorizedRequest
      .patch("/api/providers/me")
      .send({ businessName: "New Clinic" }),
  ]));

  assert.deepEqual(responses.map((response) => response.status), [403, 403]);
});

test("provider profile creation derives ownership from the authenticated user", async () => {
  const user = providerUser();
  let savedUserId;

  const response = await withProviderSave(async function () {
    savedUserId = this.userId.toString();
    return this;
  }, () => withAuth(user, (authorizedRequest) =>
    authorizedRequest
      .post("/api/providers")
      .send({
        businessName: "Example Clinic",
        description: "Appointments available",
        category: "Healthcare",
      })
  ));

  assert.equal(response.status, 201);
  assert.equal(savedUserId, user._id.toString());
  assert.equal(response.body.data.provider.businessName, "Example Clinic");
  assert.equal("userId" in response.body.data.provider, false);
});

test("provider creation rejects missing, invalid, and protected fields", async () => {
  const user = providerUser();

  const responses = await withAuth(user, async (authorizedRequest) => Promise.all([
    authorizedRequest.post("/api/providers").send({}),
    authorizedRequest.post("/api/providers").send({
      businessName: "X",
      category: "Healthcare",
    }),
    authorizedRequest.post("/api/providers").send({
      businessName: "Example Clinic",
      category: "Healthcare",
      userId: new mongoose.Types.ObjectId().toString(),
      isActive: false,
    }),
  ]));

  assert.deepEqual(responses.map((response) => response.status), [
    400,
    400,
    400,
  ]);
});

test("duplicate provider profile creation returns HTTP 409", async () => {
  const user = providerUser();
  const response = await withProviderSave(async () => {
    const error = new Error("duplicate key detail must not escape");
    error.code = 11000;
    throw error;
  }, () => withAuth(user, (authorizedRequest) =>
    authorizedRequest
      .post("/api/providers")
      .send({
        businessName: "Example Clinic",
        category: "Healthcare",
      })
  ));

  assert.equal(response.status, 409);
  assert.equal(response.body.message, "Invalid request");
  assert.equal(response.text.includes("duplicate key detail"), false);
});

test("provider can update only their own allowed profile fields", async () => {
  const user = providerUser();
  const provider = publicProvider({ businessName: "Updated Clinic" });
  let query;
  let update;

  const response = await withProviderMocks({
    findOneAndUpdate: (filter, changes) => {
      query = filter;
      update = changes;
      return queryChain(provider);
    },
  }, () => withAuth(user, (authorizedRequest) =>
    authorizedRequest
      .patch("/api/providers/me")
      .send({ businessName: "Updated Clinic" })
  ));

  assert.equal(response.status, 200);
  assert.deepEqual(query, {
    userId: user._id.toString(),
    isActive: true,
  });
  assert.deepEqual(update, { $set: { businessName: "Updated Clinic" } });
  assert.equal(response.body.data.provider.businessName, "Updated Clinic");
});

test("provider update rejects empty updates and protected fields", async () => {
  const user = providerUser();
  const responses = await withAuth(user, async (authorizedRequest) => Promise.all([
    authorizedRequest.patch("/api/providers/me").send({}),
    authorizedRequest.patch("/api/providers/me").send({
      userId: new mongoose.Types.ObjectId().toString(),
    }),
    authorizedRequest.patch("/api/providers/me").send({
      isActive: false,
    }),
  ]));

  assert.deepEqual(responses.map((response) => response.status), [
    400,
    400,
    400,
  ]);
});
