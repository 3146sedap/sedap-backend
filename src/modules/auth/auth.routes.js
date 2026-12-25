import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import { validate } from "../../middleware/validate.js";
import * as authController from "./auth.controller.js";
import { loginSchema, registerSchema, updateMeSchema } from "./auth.schema.js";

const router = Router();

// POST /api/auth/register — public, always assigns customer role
router.post(
  "/register",
  validate({ body: registerSchema }),
  authController.register
);

// POST /api/auth/login — public, returns { token, user }
router.post(
  "/login",
  validate({ body: loginSchema }),
  authController.login
);

// GET /api/auth/me — authenticated user's profile
router.get("/me", requireAuth, authController.getMe);

// PATCH /api/auth/me — update authenticated user's own profile
router.patch(
  "/me",
  requireAuth,
  validate({ body: updateMeSchema }),
  authController.updateMe
);

export default router;
