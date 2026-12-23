import { URL } from "node:url";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);
const TEST_DATABASE = "slotsync_dev_test";
const MONGO_PORT = "27018";
const REPLICA_SET = "rs0";
const LOCAL_URI_HOSTS = new Set([
  "127.0.0.1:27018",
  "localhost:27018",
  "[::1]:27018",
]);

const createError = (message) => new Error(message);

export const validateBootstrapEnvironment = (env) => {
  if (env.NODE_ENV !== "development") {
    throw createError("Development account bootstrap requires NODE_ENV=development");
  }
  if (env.SLOTSYNC_ALLOW_DEV_BOOTSTRAP !== "true") {
    throw createError("Set SLOTSYNC_ALLOW_DEV_BOOTSTRAP=true to authorize development bootstrap");
  }
  if (!env.MONGO_URI) {
    throw createError("MONGO_URI must be explicitly provided for the local test database");
  }

  const uri = parseLocalMongoUri(env.MONGO_URI);
  const accounts = [
    {
      role: "admin",
      name: env.DEV_ADMIN_NAME,
      email: env.DEV_ADMIN_EMAIL,
      password: env.DEV_ADMIN_PASSWORD,
    },
    {
      role: "provider",
      name: env.DEV_PROVIDER_NAME,
      email: env.DEV_PROVIDER_EMAIL,
      password: env.DEV_PROVIDER_PASSWORD,
    },
  ].map((account) => ({
    ...account,
    name: account.name?.trim(),
    email: account.email?.trim().toLowerCase(),
  }));

  for (const account of accounts) {
    if (!account.name || account.name.length < 2 || account.name.length > 100) {
      throw createError(`A valid DEV_${account.role.toUpperCase()}_NAME is required`);
    }
    if (!account.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account.email) || account.email.length > 254) {
      throw createError(`A valid DEV_${account.role.toUpperCase()}_EMAIL is required`);
    }
    if (
      typeof account.password !== "string" ||
      account.password.length < 8 ||
      Buffer.byteLength(account.password, "utf8") > 72
    ) {
      throw createError(
        `DEV_${account.role.toUpperCase()}_PASSWORD must be 8–72 UTF-8 bytes`
      );
    }
  }

  if (accounts[0].email === accounts[1].email) {
    throw createError("Admin and provider test accounts must use different email addresses");
  }

  return { uri, accounts };
};

const parseLocalMongoUri = (value) => {
  let uri;
  try {
    uri = new URL(value);
  } catch {
    throw createError("MONGO_URI must be a valid local MongoDB connection URI");
  }

  if (uri.protocol !== "mongodb:") {
    throw createError("Bootstrap accepts only mongodb:// local connections; Atlas and SRV URIs are refused");
  }

  const host = uri.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!LOCAL_URI_HOSTS.has(uri.host.toLowerCase()) || !LOCAL_HOSTS.has(host) || uri.port !== MONGO_PORT) {
    throw createError("MongoDB must be the local Docker instance on port 27018");
  }

  if (uri.username || uri.password) {
    throw createError("Credentials in the local MongoDB URI are not accepted by the dev bootstrap");
  }

  const database = decodeURIComponent(uri.pathname.replace(/^\//, ""));
  if (database !== TEST_DATABASE || !database.endsWith("_test")) {
    throw createError(`MongoDB database must be exactly ${TEST_DATABASE}`);
  }

  const options = [...uri.searchParams.entries()];
  if (
    options.length !== 2 ||
    uri.searchParams.get("replicaSet") !== REPLICA_SET ||
    uri.searchParams.get("directConnection") !== "true"
  ) {
    throw createError(
      `MongoDB URI must specify only replicaSet=${REPLICA_SET}&directConnection=true`
    );
  }

  return uri.toString();
};

const assertLocalReplicaSet = async (connection) => {
  if (connection.name !== TEST_DATABASE) {
    throw createError(`Connected MongoDB database is not ${TEST_DATABASE}`);
  }

  const topology = connection.getClient().topology?.description;
  const addresses = topology ? [...topology.servers.keys()] : [];
  if (
    !topology ||
    topology.type !== "Single" ||
    addresses.length === 0 ||
    addresses.some((address) => {
      const separator = address.lastIndexOf(":");
      const host = address.slice(0, separator).replace(/^\[|\]$/g, "").toLowerCase();
      const port = address.slice(separator + 1);
      return !LOCAL_HOSTS.has(host) || port !== MONGO_PORT;
    })
  ) {
    throw createError("MongoDB connection is not pinned to the expected local host and port");
  }

  const hello = await connection.db.admin().command({ hello: 1 });
  if (hello.setName !== REPLICA_SET || hello.isWritablePrimary !== true) {
    throw createError("Connected MongoDB server is not a writable primary in the expected rs0 replica set");
  }
};

export const provisionMissingAccounts = async ({ accounts, User, hashPassword }) => {
  const outcomes = [];

  for (const account of accounts) {
    const existing = await User.findOne({ email: account.email }).select("_id role");
    if (existing) {
      if (existing.role !== account.role) {
        throw createError(
          `Existing account ${account.email} has a different role; no account was changed`
        );
      }
      outcomes.push({ email: account.email, role: account.role, result: "already-exists" });
      continue;
    }

    const passwordHash = await hashPassword(account.password);
    try {
      await User.create({
        name: account.name,
        email: account.email,
        passwordHash,
        role: account.role,
        isActive: true,
      });
    } catch (error) {
      if (error.code === 11000) {
        throw createError(
          `Account ${account.email} was concurrently created; no existing account was changed`
        );
      }
      throw error;
    }
    outcomes.push({ email: account.email, role: account.role, result: "created" });
  }

  return outcomes;
};

export const verifyLocalBootstrapConnection = assertLocalReplicaSet;
