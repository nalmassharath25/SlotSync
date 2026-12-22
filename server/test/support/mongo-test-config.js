export const getDedicatedMongoTestUri = (env = process.env) => {
  const uri = env.SLOTSYNC_TEST_MONGODB_URI;
  if (!uri) return null;

  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error("SLOTSYNC_TEST_MONGODB_URI must be a valid MongoDB URI");
  }

  const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);
  const database = parsed.pathname.replace(/^\//, "");
  if (
    !["mongodb:", "mongodb+srv:"].includes(parsed.protocol) ||
    !localHosts.has(parsed.hostname) ||
    !database.endsWith("_test")
  ) {
    throw new Error(
      "Concurrency integration tests require a local MongoDB replica-set database ending in _test"
    );
  }
  return uri;
};
