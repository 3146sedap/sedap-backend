import * as reviewsService from "./reviews.service.js";

export async function getReviews(req, res) {
  const query = req.validated?.query || {};
  const result = await reviewsService.listReviews(query);
  res.json(result);
}

export async function createReview(req, res) {
  const review = await reviewsService.createReview(req.user.id, req.body);
  res.status(201).json(review);
}

export async function replyToReview(req, res) {
  const { id } = req.validated.params;
  const updated = await reviewsService.replyToReview(id, req.body.reply);
  res.json(updated);
}
