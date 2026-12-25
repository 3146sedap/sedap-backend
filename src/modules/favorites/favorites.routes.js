import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import { validate } from "../../middleware/validate.js";
import * as favoritesController from "./favorites.controller.js";
import {
  foodIdParamSchema,
  listFavoritesQuerySchema,
} from "./favorites.schema.js";

const router = Router();

// All favorites endpoints require authentication
router.use(requireAuth);

// GET /api/favorites — current user's favorites
router.get(
  "/",
  validate({ query: listFavoritesQuerySchema }),
  favoritesController.getFavorites
);

// POST /api/favorites/:foodId — add food to current user's favorites
router.post(
  "/:foodId",
  validate({ params: foodIdParamSchema }),
  favoritesController.addFavorite
);

// DELETE /api/favorites/:foodId — remove food from current user's favorites
router.delete(
  "/:foodId",
  validate({ params: foodIdParamSchema }),
  favoritesController.removeFavorite
);

export default router;
