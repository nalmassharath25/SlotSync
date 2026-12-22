import { Router } from "express";
import {
  authenticate,
  authorizeRoles,
} from "../../middleware/auth.middleware.js";
import {
  createService,
  deactivateService,
  getServiceById,
  listMyServices,
  listServices,
  updateService,
} from "./service.controller.js";

const router = Router();
const providerOnly = [authenticate, authorizeRoles("provider")];

router.get("/", listServices);
router.get("/me", ...providerOnly, listMyServices);
router.post("/", ...providerOnly, createService);
router.get("/:id", getServiceById);
router.patch("/:id", ...providerOnly, updateService);
router.delete("/:id", ...providerOnly, deactivateService);

export default router;
