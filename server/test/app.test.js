
import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";

// Test 1: Root endpoint
test("GET / should return welcome message", async () => {
  const response = await request(app).get("/");

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(
    response.body.message,
    "Welcome to SlotSync API"
  );
});

// Test 2: Health endpoint
test("GET /api/health should return server status", async () => {
  const response = await request(app).get("/api/health");

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(
    response.body.message,
    "SlotSync API is running"
  );
});

// Test 3: Unknown routes
test("Unknown route should return 404", async () => {
  const response = await request(app).get("/api/invalid");

  assert.equal(response.status, 404);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, "Route not found");
});

// Test 4: Security headers
test("API should include security headers", async () => {
  const response = await request(app).get("/api/health");

  assert.equal(
    response.headers["x-content-type-options"],
    "nosniff"
  );
});

// Test 5: Invalid JSON handling
test("Invalid JSON should return 400", async () => {
  const response = await request(app)
    .post("/api/health")
    .set("Content-Type", "application/json")
    .send('{"invalid":');

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
});
