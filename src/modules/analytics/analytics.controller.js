import * as analyticsService from "./analytics.service.js";

export async function getSummary(req, res) {
  const query = req.validated?.query || {};
  const summary = await analyticsService.getSummary(query);
  res.json(summary);
}

export async function getRevenue(req, res) {
  const query = req.validated?.query || {};
  const revenue = await analyticsService.getRevenue(query);
  res.json(revenue);
}

export async function getTopFoods(req, res) {
  const query = req.validated?.query || {};
  const topFoods = await analyticsService.getTopFoods(query);
  res.json(topFoods);
}
