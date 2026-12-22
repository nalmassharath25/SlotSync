import { Router } from "express";
import {
  authenticate,
  authorizeRoles,
} from "../../middleware/auth.middleware.js";
import {
  createMyProviderProfile,
  getMyProviderProfile,
  getProviderById,
  listProviders,
  updateMyProviderProfile,
} from "./provider.controller.js";

const router = Router();
const providerOnly = [authenticate, authorizeRoles("provider")];

router.get("/", listProviders);
router.get("/me", ...providerOnly, getMyProviderProfile);
router.post("/", ...providerOnly, createMyProviderProfile);
router.patch("/me", ...providerOnly, updateMyProviderProfile);
router.get("/:id", getProviderById);

export default router;
