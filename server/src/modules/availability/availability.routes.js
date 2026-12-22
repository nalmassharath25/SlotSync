import { Router } from "express";
import {
  authenticate,
  authorizeRoles,
} from "../../middleware/auth.middleware.js";
import {
  getAvailability,
  listAvailableSlots,
  updateAvailability,
} from "./availability.controller.js";

const router = Router();

router.get(
  "/me",
  authenticate,
  authorizeRoles("provider"),
  getAvailability
);
router.patch(
  "/me",
  authenticate,
  authorizeRoles("provider"),
  updateAvailability
);
router.get(
  "/slots",
  authenticate,
  authorizeRoles("customer"),
  listAvailableSlots
);

export default router;
