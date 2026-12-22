
import mongoose from "mongoose";
import User from "../modules/users/user.model.js";
import { verifyToken } from "../modules/auth/token.utils.js";

const createError = (message, status) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

export const authenticate = async (req, res, next) => {
  try {
    const authorization = req.headers.authorization;

    const match = authorization?.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
      return next(createError("Authentication required", 401));
    }

    const token = match[1];

    let decoded;

    try {
      decoded = verifyToken(token);
    } catch (error) {
      if (
        ["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"]
          .includes(error.name)
      ) {
        return next(createError("Invalid or expired token", 401));
      }

      return next(error);
    }

    if (
      typeof decoded?.sub !== "string" ||
      !mongoose.isObjectIdOrHexString(decoded.sub)
    ) {
      return next(createError("Invalid token payload", 401));
    }

    const user = await User.findById(decoded.sub)
      .select("_id name email role isActive");

    if (!user || !user.isActive) {
      return next(createError("Account unavailable", 401));
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    };

    return next();
  } catch (error) {
    return next(error);
  }
};

export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(createError("Authentication required", 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(createError("Access denied", 403));
    }

    return next();
  };
};
