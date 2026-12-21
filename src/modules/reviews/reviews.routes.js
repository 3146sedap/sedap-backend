import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validate } from "../../middleware/validate.js";
import * as reviewsController from "./reviews.controller.js";
import {
  createReviewSchema,
  listReviewsQuerySchema,
  replyReviewSchema,
  reviewIdParamSchema,
} from "./reviews.schema.js";

const router = Router();

// GET /api/reviews?foodId= — public
router.get(
  "/",
  validate({ query: listReviewsQuerySchema }),
  reviewsController.getReviews
);

// POST /api/reviews — order owner only, delivered orders only
router.post(
  "/",
  requireAuth,
  validate({ body: createReviewSchema }),
  reviewsController.createReview
);

// PATCH /api/reviews/:id/reply — requires reviews.reply permission
router.patch(
  "/:id/reply",
  requireAuth,
  requirePermission("reviews.reply"),
  validate({ params: reviewIdParamSchema, body: replyReviewSchema }),
  reviewsController.replyToReview
);

export default router;
