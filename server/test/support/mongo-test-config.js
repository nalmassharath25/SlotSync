const TEST_DATABASE = "slotsync_integration_test";
const TEST_PORT = "27018";
const REPLICA_SET = "rs0";
const TEST_HOST = "127.0.0.1";

export const getDedicatedMongoTestUri = (env = process.env) => {
  const value = env.SLOTSYNC_TEST_MONGODB_URI;
  if (!value) return null;

  let uri;
  try {
    uri = new URL(value);
  } catch {
    throw new Error("SLOTSYNC_TEST_MONGODB_URI must be a valid MongoDB URI");
  }

  const database = decodeURIComponent(uri.pathname.replace(/^\//, ""));
  const options = [...uri.searchParams.entries()];
  if (
    uri.protocol !== "mongodb:" ||
    uri.host.toLowerCase() !== `${TEST_HOST}:${TEST_PORT}` ||
    uri.hostname !== TEST_HOST ||
    uri.username ||
    uri.password ||
    database !== TEST_DATABASE ||
    options.length !== 2 ||
    uri.searchParams.get("replicaSet") !== REPLICA_SET ||
    uri.searchParams.get("directConnection") !== "true"
  ) {
    throw new Error(
      `Appointment integration tests require mongodb://${TEST_HOST}:${TEST_PORT}/${TEST_DATABASE}?replicaSet=${REPLICA_SET}&directConnection=true`
    );
  }

  return uri.toString();
};

export const verifyDedicatedMongoTestConnection = async (connection) => {
  if (connection.name !== TEST_DATABASE) {
    throw new Error(`Appointment integration tests must use ${TEST_DATABASE}`);
  }

  const topology = connection.getClient().topology?.description;
  const addresses = topology ? [...topology.servers.keys()] : [];
  if (
    !topology ||
    topology.type !== "Single" ||
    addresses.length !== 1 ||
    addresses[0] !== `${TEST_HOST}:${TEST_PORT}`
  ) {
    throw new Error("Appointment integration test connection is not pinned to the dedicated local MongoDB host");
  }

  const hello = await connection.db.admin().command({ hello: 1 });
  if (hello.setName !== REPLICA_SET || hello.isWritablePrimary !== true) {
    throw new Error("Appointment integration database must be a writable primary in replica set rs0");
  }
};
