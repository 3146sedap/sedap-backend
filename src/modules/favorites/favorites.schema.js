import { z } from "zod";

export const listFavoritesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const foodIdParamSchema = z.object({
  foodId: z.coerce.number().int().positive(),
});
