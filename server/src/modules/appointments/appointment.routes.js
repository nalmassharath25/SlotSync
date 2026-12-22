import { Router } from "express";
import {
  authenticate,
  authorizeRoles,
} from "../../middleware/auth.middleware.js";
import {
  bookAppointment,
  cancelAppointment,
  getCustomerAppointments,
  getProviderAppointments,
  rescheduleAppointment,
  updateAppointmentStatus,
} from "./appointment.controller.js";

const router = Router();
const customerOnly = [authenticate, authorizeRoles("customer")];
const providerOnly = [authenticate, authorizeRoles("provider")];

router.post("/", ...customerOnly, bookAppointment);
router.get("/me", ...customerOnly, getCustomerAppointments);
router.get("/provider", ...providerOnly, getProviderAppointments);
router.patch("/:id/cancel", ...customerOnly, cancelAppointment);
router.patch("/:id/reschedule", ...customerOnly, rescheduleAppointment);
router.patch("/:id/status", ...providerOnly, updateAppointmentStatus);

export default router;
