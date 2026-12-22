import bcrypt from "bcryptjs";

const SALT_ROUNDS = 12;

export const hashPassword = async (password) => {
  if (typeof password !== "string") {
    throw new Error("Password must be a string");
  }

  if (password.length < 8) {
    throw new Error(
      "Password must contain at least 8 characters"
    );
  }

  if (Buffer.byteLength(password, "utf8") > 72) {
    throw new Error(
      "Password must not exceed 72 bytes"
    );
  }

  return bcrypt.hash(password, SALT_ROUNDS);
};

export const comparePassword = async (
  password,
  passwordHash
) => {
  if (
    typeof password !== "string" ||
    typeof passwordHash !== "string" ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return false;
  }

  return bcrypt.compare(password, passwordHash);
};