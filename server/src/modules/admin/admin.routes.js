import { Router } from "express";
import {
  authenticate,
  authorizeRoles,
} from "../../middleware/auth.middleware.js";
import {
  getAdminAppointments,
  getAdminDashboard,
  getAdminProviders,
  getAdminUsers,
  updateAdminProviderStatus,
} from "./admin.controller.js";

const router = Router();
const adminOnly = [authenticate, authorizeRoles("admin")];

router.get("/dashboard", ...adminOnly, getAdminDashboard);
router.get("/users", ...adminOnly, getAdminUsers);
router.get("/providers", ...adminOnly, getAdminProviders);
router.patch(
  "/providers/:id/status",
  ...adminOnly,
  updateAdminProviderStatus
);
router.get("/appointments", ...adminOnly, getAdminAppointments);

export default router;
