import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validate } from "../../middleware/validate.js";
import * as analyticsController from "./analytics.controller.js";
import { analyticsRangeQuerySchema } from "./analytics.schema.js";

const router = Router();

// GET /api/analytics/summary?from=&to= — requires analytics.read permission
router.get(
  "/summary",
  requireAuth,
  requirePermission("analytics.read"),
  validate({ query: analyticsRangeQuerySchema }),
  analyticsController.getSummary
);

export default router;
