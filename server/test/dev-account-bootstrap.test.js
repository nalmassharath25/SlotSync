import { test } from "node:test";
import assert from "node:assert/strict";

import {
  provisionMissingAccounts,
  validateBootstrapEnvironment,
  verifyLocalBootstrapConnection,
} from "../src/scripts/dev-account-bootstrap.js";

const localUri =
  "mongodb://127.0.0.1:27018/slotsync_dev_test?replicaSet=rs0&directConnection=true";

const validEnvironment = (overrides = {}) => ({
  NODE_ENV: "development",
  SLOTSYNC_ALLOW_DEV_BOOTSTRAP: "true",
  MONGO_URI: localUri,
  DEV_ADMIN_NAME: "Test Admin",
  DEV_ADMIN_EMAIL: "admin.test@example.test",
  DEV_ADMIN_PASSWORD: "test-admin-pass",
  DEV_PROVIDER_NAME: "Test Provider",
  DEV_PROVIDER_EMAIL: "provider.test@example.test",
  DEV_PROVIDER_PASSWORD: "test-provider-pass",
  ...overrides,
});

test("bootstrap accepts explicitly authorized development and isolated local test database", () => {
  const { uri, accounts } = validateBootstrapEnvironment(validEnvironment());

  assert.equal(uri, localUri);
  assert.deepEqual(accounts.map(({ role, email }) => ({ role, email })), [
    { role: "admin", email: "admin.test@example.test" },
    { role: "provider", email: "provider.test@example.test" },
  ]);
});

test("bootstrap refuses production, missing authorization, and missing explicit Mongo URI", () => {
  assert.throws(
    () => validateBootstrapEnvironment(validEnvironment({ NODE_ENV: "production" })),
    /NODE_ENV=development/
  );
  assert.throws(
    () => validateBootstrapEnvironment(validEnvironment({ SLOTSYNC_ALLOW_DEV_BOOTSTRAP: undefined })),
    /SLOTSYNC_ALLOW_DEV_BOOTSTRAP=true/
  );
  assert.throws(
    () => validateBootstrapEnvironment(validEnvironment({ MONGO_URI: undefined })),
    /MONGO_URI must be explicitly provided/
  );
});

test("bootstrap refuses Atlas, remote hosts, alternate ports, databases, and replica targets", () => {
  const unsafeUris = [
    "mongodb+srv://cluster.example.mongodb.net/slotsync_dev_test",
    "mongodb://cluster.example.mongodb.net:27018/slotsync_dev_test?replicaSet=rs0&directConnection=true",
    "mongodb://127.0.0.1:27017/slotsync_dev_test?replicaSet=rs0&directConnection=true",
    "mongodb://127.0.0.1:27018/slotsync_test?replicaSet=rs0&directConnection=true",
    "mongodb://127.0.0.1:27018/slotsync_dev_test?replicaSet=other&directConnection=true",
    "mongodb://127.0.0.1:27018/slotsync_dev_test?replicaSet=rs0",
    "mongodb://127.0.0.1:27018/slotsync_dev_test?replicaSet=rs0&directConnection=false",
    "mongodb://127.0.0.1:27018,remote.example:27017/slotsync_dev_test?replicaSet=rs0&directConnection=true",
    "mongodb://user:password@127.0.0.1:27018/slotsync_dev_test?replicaSet=rs0&directConnection=true",
  ];

  for (const MONGO_URI of unsafeUris) {
    assert.throws(
      () => validateBootstrapEnvironment(validEnvironment({ MONGO_URI })),
      undefined,
      MONGO_URI
    );
  }
});

test("bootstrap validates explicit unique test account credentials", () => {
  assert.throws(
    () => validateBootstrapEnvironment(validEnvironment({ DEV_ADMIN_PASSWORD: undefined })),
    /DEV_ADMIN_PASSWORD/
  );
  assert.throws(
    () => validateBootstrapEnvironment(validEnvironment({
      DEV_PROVIDER_EMAIL: " ADMIN.TEST@example.test ",
    })),
    /different email addresses/
  );
});

const connection = ({
  name = "slotsync_dev_test",
  type = "Single",
  address = "127.0.0.1:27018",
  setName = "rs0",
  primary = true,
} = {}) => ({
  name,
  getClient: () => ({
    topology: {
      description: {
        type,
        servers: new Map([[address, {}]]),
      },
    },
  }),
  db: {
    admin: () => ({
      command: async () => ({ setName, isWritablePrimary: primary }),
    }),
  },
});

test("connected database verification requires local pinned socket and writable rs0 primary", async () => {
  await verifyLocalBootstrapConnection(connection());
  await assert.rejects(
    verifyLocalBootstrapConnection(connection({ name: "production" })),
    /database is not/
  );
  await assert.rejects(
    verifyLocalBootstrapConnection(connection({ type: "ReplicaSetWithPrimary" })),
    /pinned to the expected local/
  );
  await assert.rejects(
    verifyLocalBootstrapConnection(connection({ address: "10.0.0.4:27018" })),
    /pinned to the expected local/
  );
  await assert.rejects(
    verifyLocalBootstrapConnection(connection({ setName: "other" })),
    /expected rs0/
  );
  await assert.rejects(
    verifyLocalBootstrapConnection(connection({ primary: false })),
    /writable primary/
  );
});

test("bootstrap inserts only absent accounts using hashed passwords", async () => {
  const stored = new Map();
  const hashes = [];
  const User = {
    findOne: (filter) => ({
      select: async () => stored.get(filter.email) || null,
    }),
    create: async (account) => {
      stored.set(account.email, { ...account, _id: account.email });
    },
  };
  const accounts = validateBootstrapEnvironment(validEnvironment()).accounts;
  const hashPassword = async (password) => {
    hashes.push(password);
    return `hashed:${password}`;
  };

  const result = await provisionMissingAccounts({ accounts, User, hashPassword });

  assert.deepEqual(result.map(({ result: outcome }) => outcome), ["created", "created"]);
  assert.equal(stored.get(accounts[0].email).role, "admin");
  assert.equal(stored.get(accounts[1].email).role, "provider");
  assert.equal(stored.get(accounts[0].email).passwordHash, `hashed:${accounts[0].password}`);
  assert.deepEqual(hashes, accounts.map(({ password }) => password));
  assert.equal(Object.values(stored.get(accounts[0].email)).includes(accounts[0].password), false);
});

test("repeated bootstrap skips existing matching accounts without changing them", async () => {
  const accounts = validateBootstrapEnvironment(validEnvironment()).accounts;
  const stored = new Map(accounts.map((account) => [
    account.email,
    { _id: account.email, email: account.email, role: account.role, marker: "unchanged" },
  ]));
  const before = structuredClone([...stored.entries()]);
  let createCalls = 0;
  const User = {
    findOne: (filter) => ({
      select: async () => stored.get(filter.email) || null,
    }),
    create: async () => { createCalls += 1; },
  };

  const result = await provisionMissingAccounts({
    accounts,
    User,
    hashPassword: async () => { throw new Error("Existing users must not be re-hashed"); },
  });

  assert.deepEqual(result.map(({ result: outcome }) => outcome), ["already-exists", "already-exists"]);
  assert.equal(createCalls, 0);
  assert.deepEqual([...stored.entries()], before);
});

test("role conflict refuses without modifying or creating an existing account", async () => {
  const accounts = validateBootstrapEnvironment(validEnvironment()).accounts;
  const existing = { email: accounts[0].email, role: "customer", marker: "unchanged" };
  let createCalls = 0;
  const User = {
    findOne: () => ({ select: async () => existing }),
    create: async () => { createCalls += 1; },
  };

  await assert.rejects(
    provisionMissingAccounts({
      accounts,
      User,
      hashPassword: async () => "unused",
    }),
    /different role; no account was changed/
  );
  assert.deepEqual(existing, {
    email: accounts[0].email,
    role: "customer",
    marker: "unchanged",
  });
  assert.equal(createCalls, 0);
});
