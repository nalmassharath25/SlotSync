import mongoose from "mongoose";
import User from "../modules/users/user.model.js";
import { hashPassword } from "../modules/auth/password.utils.js";
import {
  provisionMissingAccounts,
  validateBootstrapEnvironment,
  verifyLocalBootstrapConnection,
} from "./dev-account-bootstrap.js";

const main = async () => {
  const { uri, accounts } = validateBootstrapEnvironment(process.env);

  try {
    const connection = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });

    await verifyLocalBootstrapConnection(connection.connection);
    const outcomes = await provisionMissingAccounts({ accounts, User, hashPassword });

    for (const { role, result } of outcomes) {
      console.log(`Development ${role} account: ${result}`);
    }
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
};

main().catch((error) => {
  console.error(`Development account bootstrap refused or failed: ${error.message}`);
  process.exitCode = 1;
});
