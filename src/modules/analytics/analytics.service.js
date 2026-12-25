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
    range: {
      from: range.from ? range.from.toISOString() : null,
      to: range.to ? range.to.toISOString() : null,
    },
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
