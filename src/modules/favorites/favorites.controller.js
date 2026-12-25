import * as favoritesService from "./favorites.service.js";

export async function getFavorites(req, res) {
  const query = req.validated?.query || {};
  const result = await favoritesService.listFavorites(req.user.id, query);
  res.json(result);
}

export async function addFavorite(req, res) {
  const { foodId } = req.validated.params;
  const favorite = await favoritesService.addFavorite(req.user.id, foodId);
  res.status(201).json(favorite);
}

export async function removeFavorite(req, res) {
  const { foodId } = req.validated.params;
  const result = await favoritesService.removeFavorite(req.user.id, foodId);
  res.json(result);
}
