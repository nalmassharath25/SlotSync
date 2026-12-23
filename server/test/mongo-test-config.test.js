import test from "node:test";
import assert from "node:assert/strict";

import { getDedicatedMongoTestUri } from "./support/mongo-test-config.js";

const validUri =
  "mongodb://127.0.0.1:27018/slotsync_integration_test?replicaSet=rs0&directConnection=true";

test("dedicated Mongo test URI is optional when integration tests are not configured", () => {
  assert.equal(getDedicatedMongoTestUri({}), null);
});

test("dedicated Mongo test URI accepts only the pinned local integration database", () => {
  assert.equal(getDedicatedMongoTestUri({ SLOTSYNC_TEST_MONGODB_URI: validUri }), validUri);
});

test("dedicated Mongo test URI rejects remote, alternate, and discovery-enabled targets", () => {
  const invalidUris = [
    validUri.replace("127.0.0.1", "db.example.com"),
    validUri.replace(":27018", ":27017"),
    validUri.replace("slotsync_integration_test", "slotsync_dev_test"),
    validUri.replace("&directConnection=true", ""),
    `${validUri}&readPreference=secondary`,
    validUri.replace("mongodb://", "mongodb+srv://"),
  ];

  for (const uri of invalidUris) {
    assert.throws(
      () => getDedicatedMongoTestUri({ SLOTSYNC_TEST_MONGODB_URI: uri }),
      /Appointment integration tests require/
    );
  }
});
