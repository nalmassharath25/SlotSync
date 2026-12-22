import jwt from "jsonwebtoken";

const getJWTSecret = () => {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 64) {
    throw new Error("JWT_SECRET is not configured securely");
  }

  return secret;
};

export const generateToken = (userId) => {
  if (!userId) {
    throw new Error("User ID is required");
  }

  return jwt.sign(
    { sub: userId.toString() },
    getJWTSecret(),
    {
      algorithm: "HS256",
      expiresIn: process.env.JWT_EXPIRES_IN || "1d",
      issuer: "slotsync",
      audience: "slotsync-api",
    }
  );
};

export const verifyToken = (token) => {
  return jwt.verify(token, getJWTSecret(), {
    algorithms: ["HS256"],
    issuer: "slotsync",
    audience: "slotsync-api",
  });
};