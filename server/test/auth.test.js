import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import {
  comparePassword,
  hashPassword,
} from "../src/modules/auth/password.utils.js";
import {
  generateToken,
  verifyToken,
} from "../src/modules/auth/token.utils.js";
import User from "../src/modules/users/user.model.js";
import {
  authenticate,
  authorizeRoles,
} from "../src/middleware/auth.middleware.js";

process.env.JWT_SECRET =
  "slotsync-test-only-secret-not-for-production-0123456789-abcdefgh";
process.env.JWT_EXPIRES_IN = "1d";

function createSignedToken(userId, claims = {}, expiresIn = "1h") {
  return jwt.sign(
    { sub: userId, ...claims },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn,
      issuer: "slotsync",
      audience: "slotsync-api",
    }
  );
}

function createAuthorizationApp() {
  const authorizationApp = express();

  authorizationApp.get(
    "/customer",
    authenticate,
    authorizeRoles("customer"),
    (req, res) => res.status(200).json({ user: req.user })
  );
  authorizationApp.get(
    "/provider",
    authenticate,
    authorizeRoles("provider"),
    (req, res) => res.sendStatus(200)
  );
  authorizationApp.get(
    "/admin",
    authenticate,
    authorizeRoles("admin"),
    (req, res) => res.sendStatus(200)
  );
  authorizationApp.use((err, req, res, next) => {
    const errorStatus = err.statusCode ?? err.status;
    const status =
      Number.isInteger(errorStatus) &&
      errorStatus >= 400 &&
      errorStatus <= 599
        ? errorStatus
        : 500;

    res.status(status).json({
      success: false,
      message: status === 500
        ? "Internal server error"
        : "Invalid request",
    });
  });

  return authorizationApp;
}

const authorizationApp = createAuthorizationApp();

async function withUserLookup(user, callback) {
  const originalFindById = User.findById;
  User.findById = () => ({
    select: async () => user,
  });

  try {
    return await callback();
  } finally {
    User.findById = originalFindById;
  }
}

function mockUser(role, overrides = {}) {
  return {
    _id: new mongoose.Types.ObjectId(),
    name: "Test User",
    email: "test@example.com",
    role,
    isActive: true,
    passwordHash: "must-not-be-attached",
    ...overrides,
  };
}

test("password hashing and verification accept the correct password", async () => {
  const password = "Strong-test-password-123";
  const passwordHash = await hashPassword(password);

  assert.notEqual(passwordHash, password);
  assert.equal(await comparePassword(password, passwordHash), true);
});

test("password verification rejects an incorrect password", async () => {
  const passwordHash = await hashPassword("Strong-test-password-123");

  assert.equal(
    await comparePassword("Wrong-test-password-123", passwordHash),
    false
  );
});

test("JWT generation and verification retain the user subject", () => {
  const userId = new mongoose.Types.ObjectId().toString();
  const token = generateToken(userId);
  const payload = verifyToken(token);

  assert.equal(payload.sub, userId);
  assert.equal(payload.iss, "slotsync");
  assert.equal(payload.aud, "slotsync-api");
});

test("JWT verification rejects an invalid token", () => {
  assert.throws(
    () => verifyToken("not-a-valid-jwt"),
    { name: "JsonWebTokenError" }
  );
});

test("JWT verification rejects an expired token", () => {
  const token = createSignedToken(
    new mongoose.Types.ObjectId().toString(),
    {},
    "-1s"
  );

  assert.throws(
    () => verifyToken(token),
    { name: "TokenExpiredError" }
  );
});

test("authentication rejects requests without a bearer token", async () => {
  const response = await request(authorizationApp).get("/customer");

  assert.equal(response.status, 401);
});

test("authentication rejects a malformed authorization header", async () => {
  const response = await request(authorizationApp)
    .get("/customer")
    .set("Authorization", "Basic invalid-token");

  assert.equal(response.status, 401);
});

test("authentication rejects an invalid bearer token", async () => {
  const response = await request(authorizationApp)
    .get("/customer")
    .set("Authorization", "Bearer invalid-token");

  assert.equal(response.status, 401);
});

test("authentication rejects a tampered bearer token", async () => {
  const token = generateToken(new mongoose.Types.ObjectId());
  const [header, payload, signature] = token.split(".");
  const tamperedToken = [
    header,
    payload,
    `${signature.slice(0, -1)}${signature.endsWith("a") ? "b" : "a"}`,
  ].join(".");
  const response = await request(authorizationApp)
    .get("/customer")
    .set("Authorization", `Bearer ${tamperedToken}`);

  assert.equal(response.status, 401);
});

test("authentication rejects an expired bearer token", async () => {
  const token = createSignedToken(
    new mongoose.Types.ObjectId().toString(),
    {},
    "-1s"
  );
  const response = await request(authorizationApp)
    .get("/customer")
    .set("Authorization", `Bearer ${token}`);

  assert.equal(response.status, 401);
});

test("authentication rejects a token for a nonexistent user", async () => {
  const token = generateToken(new mongoose.Types.ObjectId());
  const response = await withUserLookup(null, () =>
    request(authorizationApp)
      .get("/customer")
      .set("Authorization", `Bearer ${token}`)
  );

  assert.equal(response.status, 401);
});

test("authentication rejects an inactive user", async () => {
  const user = mockUser("customer", { isActive: false });
  const token = generateToken(user._id);
  const response = await withUserLookup(user, () =>
    request(authorizationApp)
      .get("/customer")
      .set("Authorization", `Bearer ${token}`)
  );

  assert.equal(response.status, 401);
});

test("authentication attaches a safe user object without passwordHash", async () => {
  const user = mockUser("customer");
  const token = generateToken(user._id);
  const response = await withUserLookup(user, () =>
    request(authorizationApp)
      .get("/customer")
      .set("Authorization", `Bearer ${token}`)
  );

  assert.equal(response.status, 200);
  assert.equal(response.body.user.id, user._id.toString());
  assert.equal(response.body.user.role, "customer");
  assert.equal("passwordHash" in response.body.user, false);
});

test("a customer cannot access admin functionality", async () => {
  const user = mockUser("customer");
  const token = generateToken(user._id);
  const response = await withUserLookup(user, () =>
    request(authorizationApp)
      .get("/admin")
      .set("Authorization", `Bearer ${token}`)
  );

  assert.equal(response.status, 403);
});

test("a customer cannot access provider functionality", async () => {
  const user = mockUser("customer");
  const token = generateToken(user._id);
  const response = await withUserLookup(user, () =>
    request(authorizationApp)
      .get("/provider")
      .set("Authorization", `Bearer ${token}`)
  );

  assert.equal(response.status, 403);
});

test("a customer can access customer functionality", async () => {
  const user = mockUser("customer");
  const token = generateToken(user._id);
  const response = await withUserLookup(user, () =>
    request(authorizationApp)
      .get("/customer")
      .set("Authorization", `Bearer ${token}`)
  );

  assert.equal(response.status, 200);
});

test("an admin can access admin functionality", async () => {
  const user = mockUser("admin");
  const token = generateToken(user._id);
  const response = await withUserLookup(user, () =>
    request(authorizationApp)
      .get("/admin")
      .set("Authorization", `Bearer ${token}`)
  );

  assert.equal(response.status, 200);
});

test("a provider can access provider functionality", async () => {
  const user = mockUser("provider");
  const token = generateToken(user._id);
  const response = await withUserLookup(user, () =>
    request(authorizationApp)
      .get("/provider")
      .set("Authorization", `Bearer ${token}`)
  );

  assert.equal(response.status, 200);
});

test("authorization uses the database role, not a JWT role claim", async () => {
  const user = mockUser("customer");
  const token = createSignedToken(user._id.toString(), { role: "admin" });
  const response = await withUserLookup(user, () =>
    request(authorizationApp)
      .get("/admin")
      .set("Authorization", `Bearer ${token}`)
  );

  assert.equal(response.status, 403);
});

test("registration rejects missing required fields with HTTP 400", async () => {
  const response = await request(app)
    .post("/api/auth/register")
    .send({});

  assert.equal(response.status, 400);
});

test("registration rejects invalid fields with HTTP 400", async () => {
  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "T",
      email: "not-an-email",
      password: "short",
    });

  assert.equal(response.status, 400);
});

test("public registration cannot assign a privileged role", async () => {
  const originalFindOne = User.findOne;
  let databaseLookupAttempted = false;
  User.findOne = () => {
    databaseLookupAttempted = true;
    throw new Error("Registration validation should run before database lookup");
  };

  try {
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Test User",
        email: "test@example.com",
        password: "Strong-test-password-123",
        role: "admin",
      });

    assert.equal(response.status, 400);
    assert.equal(databaseLookupAttempted, false);
  } finally {
    User.findOne = originalFindOne;
  }
});
