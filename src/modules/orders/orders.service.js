import { env } from "../../config/env.js";
import { can } from "../../lib/can.js";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";

export const ORDER_TRANSITIONS = {
  NEW: ["ACCEPTED", "CANCELED"],
  ACCEPTED: ["COOKING", "CANCELED"],
  COOKING: ["ON_DELIVERY", "CANCELED"],
  ON_DELIVERY: ["DELIVERED", "CANCELED"],
  DELIVERED: [],
  CANCELED: [],
};

export const STATUS_PERMISSION = {
  ACCEPTED: "orders.accept",
  COOKING: "orders.cook",
  ON_DELIVERY: "orders.deliver",
  DELIVERED: "orders.deliver",
  CANCELED: "orders.cancel",
};

const ORDER_LIST_INCLUDE = {
  customer: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      avatarUrl: true,
    },
  },
  courier: {
    select: {
      id: true,
      name: true,
      phone: true,
    },
  },
  items: {
    select: {
      id: true,
      foodId: true,
      name: true,
      price: true,
      quantity: true,
    },
  },
};

const ORDER_DETAIL_INCLUDE = {
  ...ORDER_LIST_INCLUDE,
  history: {
    select: {
      id: true,
      status: true,
      createdAt: true,
      changedBy: {
        select: {
          id: true,
          name: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  },
};

/**
 * Computes which next statuses the given user can move this order to.
 * Staff use granular permissions; a customer may only cancel their own NEW order.
 */
export function computeNextStatuses(order, user) {
  if (!order || !user || !user.isActive) return [];

  const candidates = ORDER_TRANSITIONS[order.status] || [];
  return candidates.filter((nextStatus) => {
    const requiredPermission = STATUS_PERMISSION[nextStatus];
    if (requiredPermission && can(user, requiredPermission)) {
      return true;
    }
    return (
      nextStatus === "CANCELED" &&
      order.status === "NEW" &&
      order.customerId === user.id
    );
  });
}

function withNextStatuses(order, user) {
  return {
    ...order,
    nextStatuses: computeNextStatuses(order, user),
  };
}

export async function createOrder(user, payload) {
  const phone = payload.phone || user.phone;
  if (!phone) {
    throw new BadRequestError("Phone number is required");
  }

  // Merge duplicate foodId entries in case the client submits the same item twice
  const qtyByFoodId = new Map();
  for (const item of payload.items) {
    qtyByFoodId.set(item.foodId, (qtyByFoodId.get(item.foodId) || 0) + item.quantity);
  }

  const foodIds = [...qtyByFoodId.keys()];
  const foods = await prisma.food.findMany({
    where: { id: { in: foodIds } },
    select: {
      id: true,
      name: true,
      price: true,
      isAvailable: true,
    },
  });

  const foodMap = new Map(foods.map((f) => [f.id, f]));
  const orderItemsData = [];
  let itemsTotal = 0;

  for (const [foodId, quantity] of qtyByFoodId.entries()) {
    const food = foodMap.get(foodId);
    if (!food) {
      throw new BadRequestError(`Food item #${foodId} does not exist`);
    }
    if (!food.isAvailable) {
      throw new BadRequestError(`Food item "${food.name}" is currently unavailable`);
    }

    const price = Math.round(food.price);
    itemsTotal += price * quantity;
    orderItemsData.push({
      foodId: food.id,
      name: food.name,
      price,
      quantity,
    });
  }

  const deliveryFee = Math.round(env.deliveryFee);
  const total = itemsTotal + deliveryFee;

  const created = await prisma.$transaction(async (tx) => {
    return tx.order.create({
      data: {
        customerId: user.id,
        status: "NEW",
        address: payload.address,
        phone,
        note: payload.note || null,
        itemsTotal,
        deliveryFee,
        total,
        paymentMethod: payload.paymentMethod,
        items: {
          create: orderItemsData,
        },
        history: {
          create: {
            status: "NEW",
            changedById: user.id,
          },
        },
      },
      include: ORDER_DETAIL_INCLUDE,
    });
  });

  return withNextStatuses(created, user);
}

export async function listOrders(query, user) {
  const page = query.page || 1;
  const limit = query.limit || 10;
  const skip = (page - 1) * limit;

  const baseWhere = {};

  if (query.from || query.to) {
    baseWhere.createdAt = {};
    if (query.from) {
      baseWhere.createdAt.gte = new Date(`${query.from}T00:00:00.000Z`);
    }
    if (query.to) {
      baseWhere.createdAt.lte = new Date(`${query.to}T23:59:59.999Z`);
    }
  }

  if (query.search) {
    const raw = query.search.trim();
    const numericCandidate = raw.startsWith("#") ? raw.slice(1) : raw;
    const parsedId = /^\d+$/.test(numericCandidate) ? Number(numericCandidate) : null;

    baseWhere.OR = [
      { phone: { contains: raw } },
      { address: { contains: raw } },
      { customer: { name: { contains: raw } } },
    ];
    if (parsedId) {
      baseWhere.OR.push({ id: parsedId });
    }
  }

  const where = { ...baseWhere };
  if (query.status && query.status !== "ALL") {
    where.status = query.status;
  }

  const [items, total, grouped] = await Promise.all([
    prisma.order.findMany({
      where,
      include: ORDER_LIST_INCLUDE,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.order.count({ where }),
    prisma.order.groupBy({
      by: ["status"],
      where: baseWhere,
      _count: { status: true },
    }),
  ]);

  const counts = {
    ALL: 0,
    NEW: 0,
    ACCEPTED: 0,
    COOKING: 0,
    ON_DELIVERY: 0,
    DELIVERED: 0,
    CANCELED: 0,
  };
  for (const row of grouped) {
    counts[row.status] = row._count.status;
    counts.ALL += row._count.status;
  }

  return {
    items: items.map((order) => withNextStatuses(order, user)),
    total,
    page,
    limit,
    counts,
  };
}

export async function listMyOrders(user, query) {
  const page = query.page || 1;
  const limit = query.limit || 10;
  const skip = (page - 1) * limit;

  const where = { customerId: user.id };
  if (query.status && query.status !== "ALL") {
    where.status = query.status;
  }

  const [items, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: ORDER_LIST_INCLUDE,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.order.count({ where }),
  ]);

  return {
    items: items.map((order) => withNextStatuses(order, user)),
    total,
    page,
    limit,
  };
}

export async function getOrderById(orderId, user) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: ORDER_DETAIL_INCLUDE,
  });

  // Rule #6: Foreign or missing order returns 404 without revealing existence
  if (!order || (order.customerId !== user.id && !can(user, "orders.read"))) {
    throw new NotFoundError("Order not found");
  }

  return withNextStatuses(order, user);
}

export async function updateOrderStatus(orderId, nextStatus, user) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
  });

  // Rule #6: Foreign or missing order returns 404
  if (!order || (order.customerId !== user.id && !can(user, "orders.read"))) {
    throw new NotFoundError("Order not found");
  }

  const validTransitions = ORDER_TRANSITIONS[order.status] || [];
  if (!validTransitions.includes(nextStatus)) {
    throw new BadRequestError(
      `Cannot transition order from ${order.status} to ${nextStatus}`
    );
  }

  const allowedForUser = computeNextStatuses(order, user);
  if (!allowedForUser.includes(nextStatus)) {
    throw new ForbiddenError(
      `Missing permission to move order to ${nextStatus}`
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const updateData = { status: nextStatus };

    // Rule #8: Courier auto-assigned when moving to ON_DELIVERY
    if (nextStatus === "ON_DELIVERY") {
      updateData.courierId = user.id;
    }

    const saved = await tx.order.update({
      where: { id: order.id },
      data: {
        ...updateData,
        history: {
          create: {
            status: nextStatus,
            changedById: user.id,
          },
        },
      },
      include: ORDER_DETAIL_INCLUDE,
    });

    // Rule #9: Delivering an order atomically logs INCOME in wallet transactions
    if (nextStatus === "DELIVERED") {
      await tx.transaction.create({
        data: {
          type: "INCOME",
          status: "COMPLETED",
          amount: saved.total,
          title: `Order #${saved.id}`,
          method: saved.paymentMethod,
          orderId: saved.id,
        },
      });
    }

    return saved;
  });

  return withNextStatuses(updated, user);
}
