
import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import {
  register,
  login,
  getMe,
} from "./auth.controller.js";

import {
  authenticate,
} from "../../middleware/auth.middleware.js";

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication attempts. Try again later.",
  },
});

router.post("/register", authLimiter, register);

router.post("/login", authLimiter, login);

router.get("/me", authenticate, getMe);

export default router;
