import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import jwt from "jsonwebtoken";
import app from "../src/app.js";
import { env } from "../src/config/env.js";
import { can } from "../src/lib/can.js";
import { prisma } from "../src/lib/prisma.js";
import { analyticsRangeQuerySchema } from "../src/modules/analytics/analytics.schema.js";
import { buildSummaryPayload } from "../src/modules/analytics/analytics.service.js";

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

function makeDbUser({ id = 1, key = "manager", permissions = ["analytics.read"], isActive = true }) {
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

test("analyticsRangeQuerySchema parses valid date boundaries and rejects invalid ranges", () => {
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

  const rolloverDate = analyticsRangeQuerySchema.safeParse({
    from: "2026-02-30",
  });
  assert.equal(rolloverDate.success, false);

  const badFormat = analyticsRangeQuerySchema.safeParse({
    to: "not-a-date",
  });
  assert.equal(badFormat.success, false);

  const inverted = analyticsRangeQuerySchema.safeParse({
    from: "2026-12-20",
    to: "2026-12-10",
  });
  assert.equal(inverted.success, false);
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

test("GET /api/analytics/summary enforces auth, permissions, validation, and returns summary", async (t) => {
  const { server, baseUrl } = await startTestServer();
  const originalUserDesc = Object.getOwnPropertyDescriptor(prisma, "user");
  const originalOrderDesc = Object.getOwnPropertyDescriptor(prisma, "order");

  let mockUser = makeDbUser({ id: 3, key: "operator", permissions: ["orders.read"] });
  let capturedGroupWhere;
  let capturedAggWhere;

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
    },
  });

  t.after(() => {
    if (originalUserDesc) Object.defineProperty(prisma, "user", originalUserDesc);
    if (originalOrderDesc) Object.defineProperty(prisma, "order", originalOrderDesc);
    server.close();
  });

  // 1. Missing token -> 401
  const unauthRes = await fetch(`${baseUrl}/api/analytics/summary`);
  assert.equal(unauthRes.status, 401);

  // 2. Operator without analytics.read -> 403
  const operatorToken = jwt.sign({ sub: 3 }, env.jwtSecret, { expiresIn: "1h" });
  const forbiddenRes = await fetch(`${baseUrl}/api/analytics/summary`, {
    headers: { Authorization: `Bearer ${operatorToken}` },
  });
  assert.equal(forbiddenRes.status, 403);

  // 3. Manager with invalid date query -> 400
  mockUser = makeDbUser({ id: 2, key: "manager", permissions: ["analytics.read"] });
  const managerToken = jwt.sign({ sub: 2 }, env.jwtSecret, { expiresIn: "1h" });

  const badQueryRes = await fetch(
    `${baseUrl}/api/analytics/summary?from=2026-12-31&to=2026-12-01`,
    { headers: { Authorization: `Bearer ${managerToken}` } }
  );
  assert.equal(badQueryRes.status, 400);

  // 4. Manager with valid range -> 200 and accurate aggregation
  const okRes = await fetch(
    `${baseUrl}/api/analytics/summary?from=2026-12-01&to=2026-12-31`,
    { headers: { Authorization: `Bearer ${managerToken}` } }
  );
  assert.equal(okRes.status, 200);
  const body = await okRes.json();

  assert.equal(body.totalOrders, 8);
  assert.equal(body.totalRevenue, 400000);
  assert.equal(body.deliveredOrders, 5);
  assert.equal(body.canceledOrders, 1);
  assert.equal(body.activeOrders, 2);
  assert.equal(body.averageOrderValue, 80000);
  assert.equal(
    capturedGroupWhere.createdAt.gte.toISOString(),
    "2026-12-01T00:00:00.000Z"
  );
  assert.equal(
    capturedGroupWhere.createdAt.lte.toISOString(),
    "2026-12-31T23:59:59.999Z"
  );
  assert.equal(capturedAggWhere.status, "DELIVERED");
});
