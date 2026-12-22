import { z } from "zod";
import User from "../users/user.model.js";
import {
  hashPassword,
  comparePassword,
} from "./password.utils.js";
import { generateToken } from "./token.utils.js";

const registrationSchema = z.object({
  name: z.string().trim().min(2).max(100),

  email: z.string().trim().email().max(254)
    .transform((email) => email.toLowerCase()),

  password: z.string().min(8).refine(
    (password) => Buffer.byteLength(password, "utf8") <= 72,
    "Password must not exceed 72 bytes"
  ),
}).strict();

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

export const registerUser = async (input) => {
  const result = registrationSchema.safeParse(input);

  if (!result.success) {
    throw createError("Invalid registration details", 400);
  }

  const { name, email, password } = result.data;

  const existingUser = await User.findOne({ email });

  if (existingUser) {
    throw createError("Email is already registered", 409);
  }

  const passwordHash = await hashPassword(password);

  try {
    const user = new User({
      name,
      email,
      passwordHash,
      role: "customer",
      isActive: true,
    });

    const token = generateToken(user._id);

    await user.save();

    return {
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      },
      token,
    };

  } catch (error) {
    if (error.code === 11000) {
      throw createError("Email is already registered", 409);
    }

    throw error;
  }
};


const loginSchema = z.object({
  email: z.string()
    .trim()
    .email()
    .max(254)
    .transform((email) => email.toLowerCase()),

  password: z.string()
    .min(1)
    .refine(
      (password) =>
        Buffer.byteLength(password, "utf8") <= 72,
      "Password must not exceed 72 bytes"
    ),
}).strict();

let dummyHashPromise;

export const loginUser = async (input) => {
  const result = loginSchema.safeParse(input);

  if (!result.success) {
    throw createError("Invalid login details", 400);
  }

  const { email, password } = result.data;

  const user = await User.findOne({ email })
    .select("+passwordHash");

  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword(
      "SlotSync-Dummy-Password-Not-An-Account"
    );
  }

  const dummyHash = await dummyHashPromise;

  const isPasswordValid = await comparePassword(
    password,
    user?.passwordHash || dummyHash
  );

  if (!user || !user.isActive || !isPasswordValid) {
    throw createError("Invalid email or password", 401);
  }

  const token = generateToken(user._id);

  return {
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    },
    token,
  };
};

