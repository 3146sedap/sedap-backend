import { z } from "zod";

export const listReviewsQuerySchema = z.object({
  foodId: z.coerce.number().int().positive().optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  search: z.string().trim().optional(),
  needsReply: z.enum(["true", "false"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const reviewIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const createReviewSchema = z.object({
  orderId: z.coerce.number().int().positive(),
  foodId: z.coerce.number().int().positive(),
  rating: z.coerce.number().int().min(1).max(5),
  text: z.string().trim().min(2, "Review text must be at least 2 characters").max(1000),
});

export const replyReviewSchema = z.object({
  reply: z.string().trim().min(1, "Reply cannot be empty").max(1000),
});
