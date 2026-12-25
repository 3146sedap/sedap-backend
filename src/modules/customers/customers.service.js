import { prisma } from "../../lib/prisma.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";

const CUSTOMER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  avatarUrl: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  role: {
    select: {
      id: true,
      key: true,
      name: true,
    },
  },
};

const ORDER_SUMMARY_SELECT = {
  id: true,
  customerId: true,
  status: true,
  total: true,
  address: true,
  createdAt: true,
};

const ORDER_DETAIL_SELECT = {
  id: true,
  status: true,
  address: true,
  phone: true,
  note: true,
  itemsTotal: true,
  deliveryFee: true,
  total: true,
  paymentMethod: true,
  createdAt: true,
  updatedAt: true,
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

async function buildOrderStatsMap(customerIds) {
  const statsMap = new Map();
  if (customerIds.length === 0) return statsMap;

  for (const id of customerIds) {
    statsMap.set(id, {
      ordersCount: 0,
      deliveredOrdersCount: 0,
      totalSpent: 0,
      lastOrder: null,
    });
  }

  const [allOrderGroups, deliveredGroups, recentOrders] = await Promise.all([
    prisma.order.groupBy({
      by: ["customerId"],
      where: { customerId: { in: customerIds } },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ["customerId"],
      where: {
        customerId: { in: customerIds },
        status: "DELIVERED",
      },
      _count: { _all: true },
      _sum: { total: true },
    }),
    prisma.order.findMany({
      where: { customerId: { in: customerIds } },
      select: ORDER_SUMMARY_SELECT,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
  ]);

  for (const row of allOrderGroups) {
    const entry = statsMap.get(row.customerId);
    if (entry) entry.ordersCount = row._count._all;
  }

  for (const row of deliveredGroups) {
    const entry = statsMap.get(row.customerId);
    if (entry) {
      entry.deliveredOrdersCount = row._count._all;
      entry.totalSpent = row._sum.total || 0;
    }
  }

  for (const order of recentOrders) {
    const entry = statsMap.get(order.customerId);
    if (entry && !entry.lastOrder) {
      const { customerId: _customerId, ...summary } = order;
      entry.lastOrder = summary;
    }
  }

  return statsMap;
}

export async function listCustomers(query = {}) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  const where = {
    role: { key: "customer" },
  };

  if (query.isActive === "true") {
    where.isActive = true;
  } else if (query.isActive === "false") {
    where.isActive = false;
  }

  if (query.search) {
    where.OR = [
      { name: { contains: query.search } },
      { email: { contains: query.search } },
      { phone: { contains: query.search } },
    ];
  }

  const [customers, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: CUSTOMER_SELECT,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  const statsMap = await buildOrderStatsMap(customers.map((c) => c.id));

  const items = customers.map((customer) => ({
    ...customer,
    ...(statsMap.get(customer.id) || {
      ordersCount: 0,
      deliveredOrdersCount: 0,
      totalSpent: 0,
      lastOrder: null,
    }),
  }));

  return {
    items,
    total,
    page,
    limit,
  };
}

export async function getCustomerById(customerId, query = {}) {
  const ordersLimit = query.ordersLimit || 10;

  const customer = await prisma.user.findFirst({
    where: {
      id: customerId,
      role: { key: "customer" },
    },
    select: CUSTOMER_SELECT,
  });

  if (!customer) {
    throw new NotFoundError("Customer not found");
  }

  const [statsMap, orders] = await Promise.all([
    buildOrderStatsMap([customer.id]),
    prisma.order.findMany({
      where: { customerId: customer.id },
      select: ORDER_DETAIL_SELECT,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: ordersLimit,
    }),
  ]);

  return {
    ...customer,
    ...statsMap.get(customer.id),
    orders,
  };
}

export async function updateCustomer(customerId, payload) {
  const existing = await prisma.user.findFirst({
    where: {
      id: customerId,
      role: { key: "customer" },
    },
    select: { id: true, email: true },
  });

  if (!existing) {
    throw new NotFoundError("Customer not found");
  }

  if (payload.email !== undefined && payload.email !== existing.email) {
    const emailTaken = await prisma.user.findUnique({
      where: { email: payload.email },
      select: { id: true },
    });
    if (emailTaken) {
      throw new ConflictError("Email is already in use");
    }
  }

  const data = {};
  if (payload.name !== undefined) data.name = payload.name;
  if (payload.email !== undefined) data.email = payload.email;
  if (payload.phone !== undefined) data.phone = payload.phone;
  if (payload.avatarUrl !== undefined) data.avatarUrl = payload.avatarUrl;
  if (payload.isActive !== undefined) data.isActive = payload.isActive;

  const updated = await prisma.user.update({
    where: { id: customerId },
    data,
    select: CUSTOMER_SELECT,
  });

  const statsMap = await buildOrderStatsMap([updated.id]);

  return {
    ...updated,
    ...statsMap.get(updated.id),
  };
}
