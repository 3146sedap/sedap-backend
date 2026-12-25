import * as analyticsService from "./analytics.service.js";

export async function getSummary(req, res) {
  const query = req.validated?.query || {};
  const summary = await analyticsService.getSummary(query);
  res.json(summary);
}
