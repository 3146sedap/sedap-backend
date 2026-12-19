import { prisma } from "../../lib/prisma.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../../lib/errors.js";

const REVIEW_INCLUDE = {
  user: {
    select: {
      id: true,
      name: true,
      avatarUrl: true,
    },
  },
  food: {
    select: {
      id: true,
      name: true,
      category: {
        select: {
          id: true,
          name: true,
          group: true,
        },
      },
    },
  },
  order: {
    select: {
      id: true,
      status: true,
      createdAt: true,
    },
  },
};

export async function listReviews(query) {
  const page = query.page || 1;
  const limit = query.limit || 10;
  const skip = (page - 1) * limit;

  const where = {};

  if (query.foodId) {
    where.foodId = query.foodId;
  }

  if (query.rating) {
    where.rating = query.rating;
  }

  if (query.needsReply === "true") {
    where.reply = null;
  } else if (query.needsReply === "false") {
    where.reply = { not: null };
  }

  if (query.search) {
    where.OR = [
      { text: { contains: query.search } },
      { user: { name: { contains: query.search } } },
      { food: { name: { contains: query.search } } },
    ];
  }

  const [items, total, allRatings] = await Promise.all([
    prisma.review.findMany({
      where,
      include: REVIEW_INCLUDE,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.review.count({ where }),
    prisma.review.findMany({
      where: query.foodId ? { foodId: query.foodId } : undefined,
      select: { rating: true, reply: true },
    }),
  ]);

  const ratingCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let ratingSum = 0;
  let repliedCount = 0;

  for (const row of allRatings) {
    ratingSum += row.rating;
    ratingCounts[row.rating] = (ratingCounts[row.rating] || 0) + 1;
    if (row.reply) repliedCount += 1;
  }

  const totalAll = allRatings.length;

  return {
    items,
    total,
    page,
    limit,
    stats: {
      totalCount: totalAll,
      averageRating: totalAll > 0 ? Number((ratingSum / totalAll).toFixed(2)) : 0,
      ratingCounts,
      needsReplyCount: totalAll - repliedCount,
      responseRate: totalAll > 0 ? Math.round((repliedCount / totalAll) * 100) : 0,
    },
  };
}

export async function createReview(userId, payload) {
  const order = await prisma.order.findUnique({
    where: { id: payload.orderId },
    include: {
      items: {
        select: { foodId: true },
      },
    },
  });

  // Rule #6: Foreign or missing order returns 404 without revealing existence
  if (!order || order.customerId !== userId) {
    throw new NotFoundError("Order not found");
  }

  if (order.status !== "DELIVERED") {
    throw new BadRequestError(
      "Reviews can only be submitted for delivered orders"
    );
  }

  const orderedFood = order.items.some((item) => item.foodId === payload.foodId);
  if (!orderedFood) {
    throw new BadRequestError("Food item does not belong to this order");
  }

  const existing = await prisma.review.findUnique({
    where: {
      orderId_foodId: {
        orderId: payload.orderId,
        foodId: payload.foodId,
      },
    },
  });

  if (existing) {
    throw new ConflictError("You have already reviewed this item for this order");
  }

  return prisma.review.create({
    data: {
      userId,
      orderId: payload.orderId,
      foodId: payload.foodId,
      rating: payload.rating,
      text: payload.text,
    },
    include: REVIEW_INCLUDE,
  });
}

export async function replyToReview(reviewId, replyText) {
  const review = await prisma.review.findUnique({
    where: { id: reviewId },
  });

  if (!review) {
    throw new NotFoundError("Review not found");
  }

  return prisma.review.update({
    where: { id: reviewId },
    data: { reply: replyText },
    include: REVIEW_INCLUDE,
  });
}
