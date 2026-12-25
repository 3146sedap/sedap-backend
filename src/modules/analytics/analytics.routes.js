import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validate } from "../../middleware/validate.js";
import * as analyticsController from "./analytics.controller.js";
import {
  analyticsRangeQuerySchema,
  analyticsRevenueQuerySchema,
  analyticsTopFoodsQuerySchema,
} from "./analytics.schema.js";

const router = Router();

// GET /api/analytics/summary?from=&to= — requires analytics.read permission
router.get(
  "/summary",
  requireAuth,
  requirePermission("analytics.read"),
  validate({ query: analyticsRangeQuerySchema }),
  analyticsController.getSummary
);

// GET /api/analytics/revenue?from=&to=&groupBy=day|month — requires analytics.read
router.get(
  "/revenue",
  requireAuth,
  requirePermission("analytics.read"),
  validate({ query: analyticsRevenueQuerySchema }),
  analyticsController.getRevenue
);

// GET /api/analytics/top-foods?from=&to=&limit=5 — requires analytics.read
router.get(
  "/top-foods",
  requireAuth,
  requirePermission("analytics.read"),
  validate({ query: analyticsTopFoodsQuerySchema }),
  analyticsController.getTopFoods
);

export default router;
