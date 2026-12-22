import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { generateToken } from "../src/modules/auth/token.utils.js";
import Provider from "../src/modules/providers/provider.model.js";
import Service from "../src/modules/services/service.model.js";
import User from "../src/modules/users/user.model.js";

process.env.JWT_SECRET =
  "slotsync-service-tests-only-secret-not-for-production-0123456789";
process.env.JWT_EXPIRES_IN = "1d";

const makeService = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(),
  providerId: new mongoose.Types.ObjectId(),
  name: "Consultation",
  description: "Initial consultation",
  durationMinutes: 30,
  priceMinor: 5000,
  currency: "INR",
  isActive: true,
  createdAt: new Date("2030-01-01T00:00:00.000Z"),
  updatedAt: new Date("2030-01-02T00:00:00.000Z"),
  ...overrides,
});

const makeUser = (role = "provider") => ({
  _id: new mongoose.Types.ObjectId(),
  name: "Private User Name",
  email: "private@example.com",
  role,
  isActive: true,
  passwordHash: "must-not-be-exposed",
});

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

function withModelMocks({ provider = {}, service = {} }, callback) {
  const originals = [];
  const replace = (model, mocks) => {
    for (const [key, value] of Object.entries(mocks)) {
      originals.push([model, key, model[key]]);
      model[key] = value;
    }
  };

  replace(Provider, provider);
  replace(Service, service);

  return Promise.resolve()
    .then(callback)
    .finally(() => {
      for (const [model, key, value] of originals.reverse()) {
        model[key] = value;
      }
    });
}

function withServiceSave(save, callback) {
  const originalSave = Service.prototype.save;
  Service.prototype.save = save;

  return Promise.resolve()
    .then(callback)
    .finally(() => {
      Service.prototype.save = originalSave;
    });
}

function withAuth(user, callback) {
  const authorization = `Bearer ${generateToken(user._id)}`;
  const authorizedRequest = {
    get(path) {
      return request(app).get(path).set("Authorization", authorization);
    },
    post(path) {
      return request(app).post(path).set("Authorization", authorization);
    },
    patch(path) {
      return request(app).patch(path).set("Authorization", authorization);
    },
    delete(path) {
      return request(app).delete(path).set("Authorization", authorization);
    },
  };

  return withUserLookup(user, () => callback(authorizedRequest));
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

function providerLookup(provider) {
  return {
    findOne: (filter) => {
      assert.equal(filter.isActive, true);
      return {
        select() {
          return {
            lean: async () => provider,
          };
        },
      };
    },
  };
}

const validPayload = (overrides = {}) => ({
  name: "Consultation",
  description: "Initial consultation",
  durationMinutes: 30,
  priceMinor: 5000,
  currency: "INR",
  ...overrides,
});

test("GET /api/services lists active public services with pagination", async () => {
  const service = makeService();
  let filter;

  const response = await withModelMocks({
    service: {
      find: (query) => {
        filter = query;
        return queryChain([service]);
      },
      countDocuments: async () => 1,
    },
  }, () => request(app).get("/api/services?page=1&limit=10"));

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.data[0].id, service._id.toString());
  assert.equal(response.body.data[0].providerId, service.providerId.toString());
  assert.equal(response.body.pagination.total, 1);
  assert.equal(filter.isActive, true);
  assert.equal("user" in response.body.data[0], false);
  assert.equal("passwordHash" in response.body.data[0], false);
});

test("GET /api/services supports safe search and provider filtering", async () => {
  const providerId = new mongoose.Types.ObjectId();
  let filter;

  const response = await withModelMocks({
    service: {
      find: (query) => {
        filter = query;
        return queryChain([]);
      },
      countDocuments: async () => 0,
    },
  }, () => request(app).get(
    `/api/services?providerId=${providerId}&search=.*`
  ));

  assert.equal(response.status, 200);
  assert.equal(filter.providerId, providerId.toString());
  assert.equal(filter.$or[0].name.source, "\\.\\*");
});

test("public service listing rejects invalid query values", async () => {
  const badProviderId = await request(app)
    .get("/api/services?providerId=invalid");
  const excessiveLimit = await request(app)
    .get("/api/services?limit=1000");

  assert.equal(badProviderId.status, 400);
  assert.equal(excessiveLimit.status, 400);
});

test("GET /api/services/:id returns active details and rejects invalid IDs", async () => {
  const service = makeService();
  let filter;

  const response = await withModelMocks({
    service: {
      findOne: (query) => {
        filter = query;
        return queryChain(service);
      },
    },
  }, () => request(app).get(`/api/services/${service._id}`));
  const invalidIdResponse = await request(app)
    .get("/api/services/not-an-object-id");

  assert.equal(response.status, 200);
  assert.equal(response.body.data.service.id, service._id.toString());
  assert.equal(filter.isActive, true);
  assert.equal(invalidIdResponse.status, 400);
});

test("public service detail hides inactive services", async () => {
  const response = await withModelMocks({
    service: {
      findOne: (filter) => {
        assert.equal(filter.isActive, true);
        return queryChain(null);
      },
    },
  }, () => request(app).get(
    `/api/services/${new mongoose.Types.ObjectId()}`
  ));

  assert.equal(response.status, 404);
});

test("service management requires authentication", async () => {
  const response = await request(app)
    .post("/api/services")
    .send(validPayload());

  assert.equal(response.status, 401);
});

test("customers cannot list, create, update, or deactivate provider services", async () => {
  const user = makeUser("customer");
  const serviceId = new mongoose.Types.ObjectId().toString();

  const responses = await withAuth(user, async (authorizedRequest) => Promise.all([
    authorizedRequest.get("/api/services/me"),
    authorizedRequest.post("/api/services").send(validPayload()),
    authorizedRequest.patch(`/api/services/${serviceId}`).send({
      name: "Updated service",
    }),
    authorizedRequest.delete(`/api/services/${serviceId}`),
  ]));

  assert.deepEqual(responses.map((response) => response.status), [
    403,
    403,
    403,
    403,
  ]);
});

test("provider service creation assigns the authenticated user's provider profile", async () => {
  const user = makeUser();
  const provider = { _id: new mongoose.Types.ObjectId() };
  let lookupFilter;
  let savedProviderId;

  const response = await withServiceSave(async function () {
    savedProviderId = this.providerId.toString();
    return this;
  }, () => withModelMocks({
    provider: {
      findOne: (filter) => {
        lookupFilter = filter;
        return {
          select() {
            return {
              lean: async () => provider,
            };
          },
        };
      },
    },
  }, () => withAuth(user, (authorizedRequest) =>
    authorizedRequest.post("/api/services").send(validPayload())
  )));

  assert.equal(response.status, 201);
  assert.deepEqual(lookupFilter, {
    userId: user._id.toString(),
    isActive: true,
  });
  assert.equal(savedProviderId, provider._id.toString());
  assert.equal(response.body.data.service.name, "Consultation");
});

test("provider creation rejects invalid values and protected fields", async () => {
  const user = makeUser();
  const responses = await withAuth(user, async (authorizedRequest) => Promise.all([
    authorizedRequest.post("/api/services").send({}),
    authorizedRequest.post("/api/services").send(validPayload({
      name: "X",
    })),
    authorizedRequest.post("/api/services").send(validPayload({
      durationMinutes: 4,
    })),
    authorizedRequest.post("/api/services").send(validPayload({
      durationMinutes: 30.5,
    })),
    authorizedRequest.post("/api/services").send(validPayload({
      priceMinor: -1,
    })),
    authorizedRequest.post("/api/services").send(validPayload({
      priceMinor: 0.5,
    })),
    authorizedRequest.post("/api/services").send(validPayload({
      providerId: new mongoose.Types.ObjectId().toString(),
      isActive: false,
    })),
  ]));

  assert.deepEqual(responses.map((response) => response.status), [
    400,
    400,
    400,
    400,
    400,
    400,
    400,
  ]);
});

test("service creation fails when the provider profile is missing", async () => {
  const user = makeUser();
  const response = await withModelMocks({
    provider: {
      findOne: () => ({
        select() {
          return {
            lean: async () => null,
          };
        },
      }),
    },
  }, () => withAuth(user, (authorizedRequest) =>
    authorizedRequest.post("/api/services").send(validPayload())
  ));

  assert.equal(response.status, 404);
});

test("GET /api/services/me lists only services owned by the authenticated provider", async () => {
  const user = makeUser();
  const provider = { _id: new mongoose.Types.ObjectId() };
  const inactiveService = makeService({
    providerId: provider._id,
    isActive: false,
  });
  let serviceFilter;

  const response = await withModelMocks({
    provider: providerLookup(provider),
    service: {
      find: (filter) => {
        serviceFilter = filter;
        return queryChain([inactiveService]);
      },
      countDocuments: async () => 1,
    },
  }, () => withAuth(user, (authorizedRequest) =>
    authorizedRequest.get("/api/services/me")
  ));

  assert.equal(response.status, 200);
  assert.equal(serviceFilter.providerId.toString(), provider._id.toString());
  assert.equal(response.body.data[0].isActive, false);
});

test("provider cannot update another provider's service", async () => {
  const user = makeUser();
  const provider = { _id: new mongoose.Types.ObjectId() };
  const serviceId = new mongoose.Types.ObjectId();
  let filter;

  const response = await withModelMocks({
    provider: providerLookup(provider),
    service: {
      findOneAndUpdate: (query) => {
        filter = query;
        return queryChain(null);
      },
    },
  }, () => withAuth(user, (authorizedRequest) =>
    authorizedRequest
      .patch(`/api/services/${serviceId}`)
      .send({ name: "Changed name" })
  ));

  assert.equal(response.status, 404);
  assert.equal(filter._id, serviceId.toString());
  assert.equal(filter.providerId.toString(), provider._id.toString());
});

test("provider updates only allowed fields on their own active service", async () => {
  const user = makeUser();
  const provider = { _id: new mongoose.Types.ObjectId() };
  const service = makeService({
    providerId: provider._id,
    name: "Updated consultation",
  });
  let filter;
  let update;

  const response = await withModelMocks({
    provider: providerLookup(provider),
    service: {
      findOneAndUpdate: (query, changes) => {
        filter = query;
        update = changes;
        return queryChain(service);
      },
    },
  }, () => withAuth(user, (authorizedRequest) =>
    authorizedRequest
      .patch(`/api/services/${service._id}`)
      .send({ name: "Updated consultation" })
  ));

  assert.equal(response.status, 200);
  assert.equal(filter.providerId.toString(), provider._id.toString());
  assert.equal(filter.isActive, true);
  assert.deepEqual(update, { $set: { name: "Updated consultation" } });
  assert.equal(response.body.data.service.name, "Updated consultation");
});

test("service update validates IDs and rejects empty or protected updates", async () => {
  const user = makeUser();
  const serviceId = new mongoose.Types.ObjectId();

  const responses = await withAuth(user, async (authorizedRequest) => Promise.all([
    authorizedRequest.patch("/api/services/bad-id").send({
      name: "Updated service",
    }),
    authorizedRequest.patch(`/api/services/${serviceId}`).send({}),
    authorizedRequest.patch(`/api/services/${serviceId}`).send({
      providerId: new mongoose.Types.ObjectId().toString(),
    }),
    authorizedRequest.patch(`/api/services/${serviceId}`).send({
      isActive: false,
    }),
    authorizedRequest.patch(`/api/services/${serviceId}`).send({
      priceMinor: -5,
    }),
    authorizedRequest.patch(`/api/services/${serviceId}`).send({
      durationMinutes: 481,
    }),
  ]));

  assert.deepEqual(responses.map((response) => response.status), [
    400,
    400,
    400,
    400,
    400,
    400,
  ]);
});

test("provider deactivation soft-updates the owned service", async () => {
  const user = makeUser();
  const provider = { _id: new mongoose.Types.ObjectId() };
  const service = makeService({
    providerId: provider._id,
    isActive: false,
  });
  let filter;
  let update;

  const response = await withModelMocks({
    provider: providerLookup(provider),
    service: {
      findOneAndUpdate: (query, changes) => {
        filter = query;
        update = changes;
        return queryChain(service);
      },
    },
  }, () => withAuth(user, (authorizedRequest) =>
    authorizedRequest.delete(`/api/services/${service._id}`)
  ));

  assert.equal(response.status, 200);
  assert.equal(filter.providerId.toString(), provider._id.toString());
  assert.equal(filter.isActive, true);
  assert.deepEqual(update, { $set: { isActive: false } });
  assert.equal(response.body.data.service.isActive, false);
});

test("provider deactivation rejects invalid IDs and inactive or unowned services", async () => {
  const user = makeUser();
  const provider = { _id: new mongoose.Types.ObjectId() };
  const responses = await withModelMocks({
    provider: providerLookup(provider),
    service: {
      findOneAndUpdate: () => queryChain(null),
    },
  }, () => withAuth(user, async (authorizedRequest) => Promise.all([
    authorizedRequest.delete("/api/services/invalid-id"),
    authorizedRequest.delete(
      `/api/services/${new mongoose.Types.ObjectId()}`
    ),
  ])));

  assert.deepEqual(responses.map((response) => response.status), [400, 404]);
});
