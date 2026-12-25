import { prisma } from "../../lib/prisma.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";

const FAVORITE_INCLUDE = {
  food: {
    select: {
      id: true,
      name: true,
      description: true,
      price: true,
      imageUrl: true,
      servings: true,
      cookMinutes: true,
      isAvailable: true,
      categoryId: true,
      category: {
        select: {
          id: true,
          name: true,
          group: true,
        },
      },
    },
  },
};

export async function listFavorites(userId, query = {}) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  const where = { userId };

  const [items, total] = await Promise.all([
    prisma.favorite.findMany({
      where,
      include: FAVORITE_INCLUDE,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.favorite.count({ where }),
  ]);

  return {
    items,
    total,
    page,
    limit,
  };
}

export async function addFavorite(userId, foodId) {
  const food = await prisma.food.findUnique({
    where: { id: foodId },
    select: { id: true },
  });

  if (!food) {
    throw new NotFoundError("Food not found");
  }

  const existing = await prisma.favorite.findUnique({
    where: {
      userId_foodId: { userId, foodId },
    },
  });

  if (existing) {
    throw new ConflictError("Food is already in favorites");
  }

  return prisma.favorite.create({
    data: {
      userId,
      foodId,
    },
    include: FAVORITE_INCLUDE,
  });
}

export async function removeFavorite(userId, foodId) {
  const existing = await prisma.favorite.findUnique({
    where: {
      userId_foodId: { userId, foodId },
    },
  });

  if (!existing) {
    throw new NotFoundError("Favorite not found");
  }

  await prisma.favorite.delete({
    where: {
      userId_foodId: { userId, foodId },
    },
  });

  return { deleted: true, foodId };
}
