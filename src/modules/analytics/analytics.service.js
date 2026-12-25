import { prisma } from "../../lib/prisma.js";

export const ORDER_STATUSES = [
  "NEW",
  "ACCEPTED",
  "COOKING",
  "ON_DELIVERY",
  "DELIVERED",
  "CANCELED",
];

function buildDateWhere(range = {}) {
  if (!range.from && !range.to) return {};

  const createdAt = {};
  if (range.from) createdAt.gte = range.from;
  if (range.to) createdAt.lte = range.to;
  return { createdAt };
}

function formatRange(range = {}) {
  return {
    from: range.from ? range.from.toISOString() : null,
    to: range.to ? range.to.toISOString() : null,
  };
}

/**
 * Aggregates grouped order counts and delivered revenue into the summary payload.
 */
export function buildSummaryPayload(groupedRows, deliveredRevenue, range = {}) {
  const statusCounts = Object.fromEntries(
    ORDER_STATUSES.map((status) => [status, 0])
  );

  let totalOrders = 0;
  for (const row of groupedRows) {
    const count = row._count?._all ?? 0;
    if (Object.hasOwn(statusCounts, row.status)) {
      statusCounts[row.status] = count;
    }
    totalOrders += count;
  }

  const deliveredOrders = statusCounts.DELIVERED;
  const canceledOrders = statusCounts.CANCELED;
  const activeOrders = totalOrders - deliveredOrders - canceledOrders;
  const totalRevenue = Math.round(deliveredRevenue || 0);
  const averageOrderValue =
    deliveredOrders > 0 ? Math.round(totalRevenue / deliveredOrders) : 0;

  return {
    totalOrders,
    totalRevenue,
    deliveredOrders,
    canceledOrders,
    activeOrders,
    averageOrderValue,
    statusCounts,
    range: formatRange(range),
  };
}

/**
 * Groups delivered orders by day (YYYY-MM-DD) or month (YYYY-MM) for revenue series.
 */
export function buildRevenuePayload(orders, groupBy = "day", range = {}) {
  const buckets = new Map();
  let totalRevenue = 0;
  const keyLength = groupBy === "month" ? 7 : 10;

  for (const order of orders) {
    const date =
      order.createdAt instanceof Date
        ? order.createdAt
        : new Date(order.createdAt);
    const period = date.toISOString().slice(0, keyLength);
    const revenue = Math.round(order.total || 0);

    totalRevenue += revenue;
    const current = buckets.get(period) || { period, revenue: 0, orders: 0 };
    current.revenue += revenue;
    current.orders += 1;
    buckets.set(period, current);
  }

  const items = [...buckets.values()].sort((a, b) =>
    a.period.localeCompare(b.period)
  );
  const deliveredOrders = orders.length;
  const averageOrderValue =
    deliveredOrders > 0 ? Math.round(totalRevenue / deliveredOrders) : 0;

  return {
    groupBy,
    totalRevenue,
    deliveredOrders,
    averageOrderValue,
    items,
    range: formatRange(range),
  };
}

/**
 * Aggregates delivered order items into ranked top-selling foods.
 */
export function buildTopFoodsPayload(orderItems, limit = 5, range = {}) {
  const byFood = new Map();

  for (const item of orderItems) {
    const key =
      item.foodId !== null && item.foodId !== undefined
        ? `food:${item.foodId}`
        : `deleted:${item.name}`;

    let entry = byFood.get(key);
    if (!entry) {
      entry = {
        foodId: item.foodId ?? null,
        name: item.food?.name || item.name,
        imageUrl: item.food?.imageUrl ?? null,
        category: item.food?.category ?? null,
        quantity: 0,
        ordersCount: 0,
        revenue: 0,
        _orderIds: new Set(),
      };
      byFood.set(key, entry);
    }

    const qty = Number(item.quantity) || 0;
    const unitPrice = Math.round(item.price || 0);
    entry.quantity += qty;
    entry.revenue += unitPrice * qty;
    if (item.orderId !== undefined && item.orderId !== null) {
      entry._orderIds.add(item.orderId);
    }
  }

  const ranked = [...byFood.values()]
    .map(({ _orderIds, ...rest }) => ({
      ...rest,
      ordersCount: _orderIds.size,
    }))
    .sort(
      (a, b) =>
        b.quantity - a.quantity ||
        b.revenue - a.revenue ||
        a.name.localeCompare(b.name)
    );

  return {
    items: ranked.slice(0, limit),
    total: ranked.length,
    limit,
    range: formatRange(range),
  };
}

export async function getSummary(range = {}, db = prisma) {
  const where = buildDateWhere(range);

  const [groupedRows, revenueAgg] = await Promise.all([
    db.order.groupBy({
      by: ["status"],
      where,
      _count: { _all: true },
    }),
    db.order.aggregate({
      where: {
        ...where,
        status: "DELIVERED",
      },
      _sum: {
        total: true,
      },
    }),
  ]);

  return buildSummaryPayload(groupedRows, revenueAgg._sum.total, range);
}

export async function getRevenue(query = {}, db = prisma) {
  const groupBy = query.groupBy || "day";
  const where = {
    ...buildDateWhere(query),
    status: "DELIVERED",
  };

  const orders = await db.order.findMany({
    where,
    select: {
      total: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });

  return buildRevenuePayload(orders, groupBy, query);
}

export async function getTopFoods(query = {}, db = prisma) {
  const limit = query.limit || 5;
  const orderWhere = {
    ...buildDateWhere(query),
    status: "DELIVERED",
  };

  const orderItems = await db.orderItem.findMany({
    where: {
      order: orderWhere,
    },
    select: {
      orderId: true,
      foodId: true,
      name: true,
      price: true,
      quantity: true,
      food: {
        select: {
          id: true,
          name: true,
          imageUrl: true,
          category: {
            select: {
              id: true,
              name: true,
              group: true,
            },
          },
        },
      },
    },
  });

  return buildTopFoodsPayload(orderItems, limit, query);
}
