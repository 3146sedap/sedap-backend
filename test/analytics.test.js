import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import jwt from "jsonwebtoken";
import app from "../src/app.js";
import { env } from "../src/config/env.js";
import { can } from "../src/lib/can.js";
import { prisma } from "../src/lib/prisma.js";
import {
  analyticsRangeQuerySchema,
  analyticsRevenueQuerySchema,
  analyticsTopFoodsQuerySchema,
} from "../src/modules/analytics/analytics.schema.js";
import {
  buildRevenuePayload,
  buildSummaryPayload,
  buildTopFoodsPayload,
} from "../src/modules/analytics/analytics.service.js";

function startTestServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${port}`,
      });
    });
  });
}

function makeDbUser({
  id = 1,
  key = "manager",
  permissions = ["analytics.read"],
  isActive = true,
}) {
  return {
    id,
    name: "Test User",
    email: `${key}@sedap.uz`,
    phone: "+998901000000",
    avatarUrl: null,
    isActive,
    roleId: 2,
    role: {
      id: 2,
      key,
      name: key,
      isSystem: false,
      permissions: permissions.map((permission) => ({ permission })),
    },
  };
}

test("can() enforces analytics.read permission", () => {
  const owner = { isActive: true, role: { key: "owner" }, permissions: [] };
  const manager = {
    isActive: true,
    role: { key: "manager" },
    permissions: ["analytics.read"],
  };
  const operator = {
    isActive: true,
    role: { key: "operator" },
    permissions: ["orders.read"],
  };
  const customer = {
    isActive: true,
    role: { key: "customer" },
    permissions: ["analytics.read"],
  };
  const blocked = {
    isActive: false,
    role: { key: "manager" },
    permissions: ["analytics.read"],
  };

  assert.equal(can(owner, "analytics.read"), true);
  assert.equal(can(manager, "analytics.read"), true);
  assert.equal(can(operator, "analytics.read"), false);
  assert.equal(can(customer, "analytics.read"), false);
  assert.equal(can(blocked, "analytics.read"), false);
});

test("analytics query schemas parse valid parameters and reject invalid inputs", () => {
  const empty = analyticsRangeQuerySchema.safeParse({});
  assert.equal(empty.success, true);
  assert.equal(empty.data.from, undefined);
  assert.equal(empty.data.to, undefined);

  const dayRange = analyticsRangeQuerySchema.safeParse({
    from: "2026-12-01",
    to: "2026-12-31",
  });
  assert.equal(dayRange.success, true);
  assert.equal(dayRange.data.from.toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(dayRange.data.to.toISOString(), "2026-12-31T23:59:59.999Z");

  assert.equal(
    analyticsRangeQuerySchema.safeParse({ from: "2026-02-30" }).success,
    false
  );
  assert.equal(
    analyticsRangeQuerySchema.safeParse({ to: "not-a-date" }).success,
    false
  );
  assert.equal(
    analyticsRangeQuerySchema.safeParse({ from: "2026-12-20", to: "2026-12-10" })
      .success,
    false
  );

  const revDefault = analyticsRevenueQuerySchema.safeParse({});
  assert.equal(revDefault.success, true);
  assert.equal(revDefault.data.groupBy, "day");
  const revEmptyStrings = analyticsRevenueQuerySchema.safeParse({
    from: "",
    to: "",
    groupBy: "",
  });
  assert.equal(revEmptyStrings.success, true);
  assert.equal(revEmptyStrings.data.groupBy, "day");
  assert.equal(revEmptyStrings.data.from, undefined);
  assert.equal(
    analyticsRevenueQuerySchema.safeParse({ groupBy: "month" }).success,
    true
  );
  assert.equal(
    analyticsRevenueQuerySchema.safeParse({ groupBy: "week" }).success,
    false
  );

  const topDefault = analyticsTopFoodsQuerySchema.safeParse({});
  assert.equal(topDefault.success, true);
  assert.equal(topDefault.data.limit, 5);
  const topEmptyStrings = analyticsTopFoodsQuerySchema.safeParse({
    from: "",
    to: "",
    limit: "",
  });
  assert.equal(topEmptyStrings.success, true);
  assert.equal(topEmptyStrings.data.limit, 5);
  assert.equal(
    analyticsTopFoodsQuerySchema.safeParse({ limit: "10" }).data.limit,
    10
  );
  assert.equal(
    analyticsTopFoodsQuerySchema.safeParse({ limit: "0" }).success,
    false
  );
  assert.equal(
    analyticsTopFoodsQuerySchema.safeParse({ limit: "1.5" }).success,
    false
  );
  assert.equal(
    analyticsTopFoodsQuerySchema.safeParse({ limit: "100" }).success,
    false
  );
});

test("buildSummaryPayload aggregates counts, revenue, active orders, and averageOrderValue", () => {
  const emptySummary = buildSummaryPayload([], null, {});
  assert.deepEqual(emptySummary, {
    totalOrders: 0,
    totalRevenue: 0,
    deliveredOrders: 0,
    canceledOrders: 0,
    activeOrders: 0,
    averageOrderValue: 0,
    statusCounts: {
      NEW: 0,
      ACCEPTED: 0,
      COOKING: 0,
      ON_DELIVERY: 0,
      DELIVERED: 0,
      CANCELED: 0,
    },
    range: { from: null, to: null },
  });

  const from = new Date("2026-12-01T00:00:00.000Z");
  const to = new Date("2026-12-31T23:59:59.999Z");
  const summary = buildSummaryPayload(
    [
      { status: "NEW", _count: { _all: 2 } },
      { status: "COOKING", _count: { _all: 1 } },
      { status: "DELIVERED", _count: { _all: 4 } },
      { status: "CANCELED", _count: { _all: 3 } },
    ],
    345000,
    { from, to }
  );

  assert.equal(summary.totalOrders, 10);
  assert.equal(summary.totalRevenue, 345000);
  assert.equal(summary.deliveredOrders, 4);
  assert.equal(summary.canceledOrders, 3);
  assert.equal(summary.activeOrders, 3);
  assert.equal(summary.averageOrderValue, 86250);
  assert.equal(summary.statusCounts.NEW, 2);
  assert.equal(summary.statusCounts.COOKING, 1);
  assert.deepEqual(summary.range, {
    from: "2026-12-01T00:00:00.000Z",
    to: "2026-12-31T23:59:59.999Z",
  });
});

test("buildRevenuePayload groups delivered orders by day and month", () => {
  const emptyRevenue = buildRevenuePayload([], "day", {});
  assert.deepEqual(emptyRevenue, {
    groupBy: "day",
    totalRevenue: 0,
    deliveredOrders: 0,
    averageOrderValue: 0,
    items: [],
    range: { from: null, to: null },
  });

  const sampleOrders = [
    { total: 82000, createdAt: new Date("2026-12-20T09:15:00.000Z") },
    { total: 118000, createdAt: new Date("2026-12-20T18:40:00.000Z") },
    { total: 55000, createdAt: new Date("2026-12-22T12:00:00.000Z") },
    { total: 105000, createdAt: new Date("2026-11-15T14:00:00.000Z") },
  ];

  const daily = buildRevenuePayload(sampleOrders, "day", {});
  assert.equal(daily.totalRevenue, 360000);
  assert.equal(daily.deliveredOrders, 4);
  assert.equal(daily.averageOrderValue, 90000);
  assert.deepEqual(daily.items, [
    { period: "2026-11-15", revenue: 105000, orders: 1 },
    { period: "2026-12-20", revenue: 200000, orders: 2 },
    { period: "2026-12-22", revenue: 55000, orders: 1 },
  ]);

  const monthly = buildRevenuePayload(sampleOrders, "month", {});
  assert.deepEqual(monthly.items, [
    { period: "2026-11", revenue: 105000, orders: 1 },
    { period: "2026-12", revenue: 255000, orders: 3 },
  ]);
});

test("buildTopFoodsPayload aggregates quantities, distinct orders, revenue, and applies limit", () => {
  const emptyTop = buildTopFoodsPayload([], 5, {});
  assert.deepEqual(emptyTop, {
    items: [],
    total: 0,
    limit: 5,
    range: { from: null, to: null },
  });

  const orderItems = [
    {
      orderId: 1,
      foodId: 10,
      name: "Spicy Tuna Salad",
      price: 45000,
      quantity: 2,
      food: {
        id: 10,
        name: "Spicy Tuna Salad",
        imageUrl: null,
        category: { id: 1, name: "Salads", group: "food" },
      },
    },
    {
      orderId: 2,
      foodId: 10,
      name: "Spicy Tuna Salad",
      price: 45000,
      quantity: 1,
      food: {
        id: 10,
        name: "Spicy Tuna Salad",
        imageUrl: null,
        category: { id: 1, name: "Salads", group: "food" },
      },
    },
    {
      orderId: 2,
      foodId: 11,
      name: "Chicken Curry Special",
      price: 58000,
      quantity: 4,
      food: {
        id: 11,
        name: "Chicken Curry Special",
        imageUrl: null,
        category: { id: 2, name: "Main Course", group: "food" },
      },
    },
    {
      orderId: 3,
      foodId: null,
      name: "Seasonal Soup",
      price: 30000,
      quantity: 1,
      food: null,
    },
  ];

  const top = buildTopFoodsPayload(orderItems, 2, {});
  assert.equal(top.total, 3);
  assert.equal(top.limit, 2);
  assert.equal(top.items.length, 2);
  assert.deepEqual(top.items[0], {
    foodId: 11,
    name: "Chicken Curry Special",
    imageUrl: null,
    category: { id: 2, name: "Main Course", group: "food" },
    quantity: 4,
    ordersCount: 1,
    revenue: 232000,
  });
  assert.deepEqual(top.items[1], {
    foodId: 10,
    name: "Spicy Tuna Salad",
    imageUrl: null,
    category: { id: 1, name: "Salads", group: "food" },
    quantity: 3,
    ordersCount: 2,
    revenue: 135000,
  });
});

test("Analytics HTTP routes enforce auth, permissions, validation, and return payloads", async (t) => {
  const { server, baseUrl } = await startTestServer();
  const originalUserDesc = Object.getOwnPropertyDescriptor(prisma, "user");
  const originalOrderDesc = Object.getOwnPropertyDescriptor(prisma, "order");
  const originalOrderItemDesc = Object.getOwnPropertyDescriptor(
    prisma,
    "orderItem"
  );

  let mockUser = makeDbUser({
    id: 3,
    key: "operator",
    permissions: ["orders.read"],
  });
  let capturedGroupWhere;
  let capturedAggWhere;
  let capturedRevenueWhere;
  let capturedTopFoodsWhere;

  Object.defineProperty(prisma, "user", {
    configurable: true,
    value: {
      findUnique: async () => mockUser,
    },
  });
  Object.defineProperty(prisma, "order", {
    configurable: true,
    value: {
      groupBy: async (args) => {
        capturedGroupWhere = args.where;
        return [
          { status: "DELIVERED", _count: { _all: 5 } },
          { status: "CANCELED", _count: { _all: 1 } },
          { status: "NEW", _count: { _all: 2 } },
        ];
      },
      aggregate: async (args) => {
        capturedAggWhere = args.where;
        return { _sum: { total: 400000 } };
      },
      findMany: async (args) => {
        capturedRevenueWhere = args.where;
        return [
          { total: 150000, createdAt: new Date("2026-12-10T10:00:00.000Z") },
          { total: 250000, createdAt: new Date("2026-12-10T18:00:00.000Z") },
        ];
      },
    },
  });
  Object.defineProperty(prisma, "orderItem", {
    configurable: true,
    value: {
      findMany: async (args) => {
        capturedTopFoodsWhere = args.where;
        return [
          {
            orderId: 10,
            foodId: 1,
            name: "Spicy Tuna Salad",
            price: 45000,
            quantity: 3,
            food: {
              id: 1,
              name: "Spicy Tuna Salad",
              imageUrl: null,
              category: { id: 1, name: "Salads", group: "food" },
            },
          },
          {
            orderId: 11,
            foodId: 2,
            name: "Watermelon Juice with Ice",
            price: 22000,
            quantity: 2,
            food: {
              id: 2,
              name: "Watermelon Juice with Ice",
              imageUrl: null,
              category: { id: 2, name: "Fresh Drinks", group: "drink" },
            },
          },
        ];
      },
    },
  });

  t.after(() => {
    if (originalUserDesc) Object.defineProperty(prisma, "user", originalUserDesc);
    if (originalOrderDesc)
      Object.defineProperty(prisma, "order", originalOrderDesc);
    if (originalOrderItemDesc)
      Object.defineProperty(prisma, "orderItem", originalOrderItemDesc);
    server.close();
  });

  // 1. Missing token -> 401 across all analytics endpoints
  for (const path of ["/summary", "/revenue", "/top-foods"]) {
    const res = await fetch(`${baseUrl}/api/analytics${path}`);
    assert.equal(res.status, 401);
  }

  // 2. Operator without analytics.read -> 403
  const operatorToken = jwt.sign({ sub: 3 }, env.jwtSecret, { expiresIn: "1h" });
  for (const path of ["/summary", "/revenue", "/top-foods"]) {
    const res = await fetch(`${baseUrl}/api/analytics${path}`, {
      headers: { Authorization: `Bearer ${operatorToken}` },
    });
    assert.equal(res.status, 403);
  }

  // 3. Manager validation errors -> 400
  mockUser = makeDbUser({
    id: 2,
    key: "manager",
    permissions: ["analytics.read"],
  });
  const managerToken = jwt.sign({ sub: 2 }, env.jwtSecret, { expiresIn: "1h" });

  assert.equal(
    (
      await fetch(
        `${baseUrl}/api/analytics/summary?from=2026-12-31&to=2026-12-01`,
        { headers: { Authorization: `Bearer ${managerToken}` } }
      )
    ).status,
    400
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/analytics/revenue?groupBy=year`, {
        headers: { Authorization: `Bearer ${managerToken}` },
      })
    ).status,
    400
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/analytics/top-foods?limit=0`, {
        headers: { Authorization: `Bearer ${managerToken}` },
      })
    ).status,
    400
  );

  // 4. GET /api/analytics/summary -> 200
  const summaryRes = await fetch(
    `${baseUrl}/api/analytics/summary?from=2026-12-01&to=2026-12-31`,
    { headers: { Authorization: `Bearer ${managerToken}` } }
  );
  assert.equal(summaryRes.status, 200);
  const summaryBody = await summaryRes.json();
  assert.equal(summaryBody.totalOrders, 8);
  assert.equal(summaryBody.totalRevenue, 400000);
  assert.equal(
    capturedGroupWhere.createdAt.gte.toISOString(),
    "2026-12-01T00:00:00.000Z"
  );
  assert.equal(capturedAggWhere.status, "DELIVERED");

  // 5. GET /api/analytics/revenue -> 200
  const revenueRes = await fetch(
    `${baseUrl}/api/analytics/revenue?from=2026-12-01&to=2026-12-31&groupBy=month`,
    { headers: { Authorization: `Bearer ${managerToken}` } }
  );
  assert.equal(revenueRes.status, 200);
  const revenueBody = await revenueRes.json();
  assert.equal(revenueBody.groupBy, "month");
  assert.equal(revenueBody.totalRevenue, 400000);
  assert.equal(revenueBody.deliveredOrders, 2);
  assert.deepEqual(revenueBody.items, [
    { period: "2026-12", revenue: 400000, orders: 2 },
  ]);
  assert.equal(capturedRevenueWhere.status, "DELIVERED");

  // 6. GET /api/analytics/top-foods -> 200
  const topFoodsRes = await fetch(
    `${baseUrl}/api/analytics/top-foods?from=2026-12-01&to=2026-12-31&limit=1`,
    { headers: { Authorization: `Bearer ${managerToken}` } }
  );
  assert.equal(topFoodsRes.status, 200);
  const topFoodsBody = await topFoodsRes.json();
  assert.equal(topFoodsBody.total, 2);
  assert.equal(topFoodsBody.limit, 1);
  assert.equal(topFoodsBody.items.length, 1);
  assert.equal(topFoodsBody.items[0].name, "Spicy Tuna Salad");
  assert.equal(topFoodsBody.items[0].quantity, 3);
  assert.equal(topFoodsBody.items[0].revenue, 135000);
  assert.equal(capturedTopFoodsWhere.order.status, "DELIVERED");
});
