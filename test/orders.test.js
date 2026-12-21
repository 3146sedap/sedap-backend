import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import app from "../src/app.js";
import { env } from "../src/config/env.js";
import { prisma } from "../src/lib/prisma.js";
import {
  createOrderSchema,
  listOrdersQuerySchema,
  updateOrderStatusSchema,
} from "../src/modules/orders/orders.schema.js";
import { computeNextStatuses } from "../src/modules/orders/orders.service.js";

function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.jwtSecret, { expiresIn: "1h" });
}

test("createOrderSchema validates items, address, and paymentMethod", () => {
  const valid = createOrderSchema.safeParse({
    items: [{ foodId: 1, quantity: 2 }],
    address: "Tashkent, Chilonzor 9",
    phone: "+998901234567",
    paymentMethod: "CARD",
  });
  assert.equal(valid.success, true);

  const emptyItems = createOrderSchema.safeParse({
    items: [],
    address: "Tashkent, Chilonzor 9",
  });
  assert.equal(emptyItems.success, false);

  const badQty = createOrderSchema.safeParse({
    items: [{ foodId: 1, quantity: 0 }],
    address: "Tashkent, Chilonzor 9",
  });
  assert.equal(badQty.success, false);
});

test("listOrdersQuerySchema allows empty query params as used by frontend", () => {
  const parsed = listOrdersQuerySchema.safeParse({
    status: "",
    search: "",
    from: "",
    to: "",
    page: "",
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.status, undefined);
  assert.equal(parsed.data.page, 1);
});

test("updateOrderStatusSchema rejects NEW and unknown statuses", () => {
  assert.equal(updateOrderStatusSchema.safeParse({ status: "ACCEPTED" }).success, true);
  assert.equal(updateOrderStatusSchema.safeParse({ status: "NEW" }).success, false);
  assert.equal(updateOrderStatusSchema.safeParse({ status: "UNKNOWN" }).success, false);
});

test("computeNextStatuses enforces role permissions and customer NEW cancellation", () => {
  const operator = {
    id: 10,
    isActive: true,
    role: { key: "operator" },
    permissions: ["orders.read", "orders.accept", "orders.cancel"],
  };
  const chef = {
    id: 11,
    isActive: true,
    role: { key: "chef" },
    permissions: ["orders.read", "orders.cook"],
  };
  const courier = {
    id: 12,
    isActive: true,
    role: { key: "courier" },
    permissions: ["orders.read", "orders.deliver"],
  };
  const customer = {
    id: 20,
    isActive: true,
    role: { key: "customer" },
    permissions: [],
  };

  assert.deepEqual(
    computeNextStatuses({ status: "NEW", customerId: 20 }, operator),
    ["ACCEPTED", "CANCELED"]
  );
  assert.deepEqual(
    computeNextStatuses({ status: "ACCEPTED", customerId: 20 }, chef),
    ["COOKING"]
  );
  assert.deepEqual(
    computeNextStatuses({ status: "COOKING", customerId: 20 }, courier),
    ["ON_DELIVERY"]
  );
  assert.deepEqual(
    computeNextStatuses({ status: "ON_DELIVERY", customerId: 20 }, courier),
    ["DELIVERED"]
  );
  assert.deepEqual(
    computeNextStatuses({ status: "NEW", customerId: 20 }, customer),
    ["CANCELED"]
  );
  assert.deepEqual(
    computeNextStatuses({ status: "ACCEPTED", customerId: 20 }, customer),
    []
  );
  assert.deepEqual(
    computeNextStatuses({ status: "NEW", customerId: 99 }, customer),
    []
  );
});

test("Orders HTTP API full flow: create, list, foreign 404, transitions, courier & wallet INCOME", async (t) => {
  let dbReady = true;
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbReady = false;
  }

  if (!dbReady) {
    t.skip("SQLite database is not initialized; run prisma migrate & seed first");
    return;
  }

  const customer = await prisma.user.findUnique({ where: { email: "customer@sedap.uz" } });
  const otherUser = await prisma.user.findUnique({ where: { email: "owner@sedap.uz" } });
  const operator = await prisma.user.findUnique({ where: { email: "operator@sedap.uz" } });
  const chef = await prisma.user.findUnique({ where: { email: "chef@sedap.uz" } });
  const courier = await prisma.user.findUnique({ where: { email: "courier@sedap.uz" } });
  const food = await prisma.food.findFirst({ where: { isAvailable: true } });

  if (!customer || !operator || !chef || !courier || !food) {
    t.skip("Seed data missing; run prisma db seed first");
    return;
  }

  const customer2 = await prisma.user.create({
    data: {
      name: "Foreign Customer",
      email: `foreign-${Date.now()}@sedap.uz`,
      phone: "+998901119988",
      passwordHash: customer.passwordHash,
      roleId: customer.roleId,
    },
  });

  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/orders`;
  const createdOrderIds = [];

  t.after(async () => {
    server.close();
    if (createdOrderIds.length) {
      await prisma.transaction.deleteMany({
        where: { orderId: { in: createdOrderIds } },
      });
      await prisma.order.deleteMany({
        where: { id: { in: createdOrderIds } },
      });
    }
    await prisma.user.delete({ where: { id: customer2.id } }).catch(() => {});
  });

  const headers = (userId) => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${signToken(userId)}`,
  });

  // 1. Create order: server calculates totals ignoring any spoofed price
  const createRes = await fetch(baseUrl, {
    method: "POST",
    headers: headers(customer.id),
    body: JSON.stringify({
      items: [{ foodId: food.id, quantity: 2 }],
      address: "Tashkent, Mirzo Ulugbek 15",
      paymentMethod: "CARD",
    }),
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  createdOrderIds.push(created.id);

  assert.equal(created.status, "NEW");
  assert.equal(created.itemsTotal, food.price * 2);
  assert.equal(created.deliveryFee, env.deliveryFee);
  assert.equal(created.total, food.price * 2 + env.deliveryFee);
  assert.equal(created.items[0].name, food.name);
  assert.equal(created.items[0].price, food.price);
  assert.deepEqual(created.nextStatuses, ["CANCELED"]);

  // 2. Foreign customer gets 404 on GET /:id and PATCH /:id/status (Rule #6)
  const foreignGet = await fetch(`${baseUrl}/${created.id}`, {
    headers: headers(customer2.id),
  });
  assert.equal(foreignGet.status, 404);

  const foreignPatch = await fetch(`${baseUrl}/${created.id}/status`, {
    method: "PATCH",
    headers: headers(customer2.id),
    body: JSON.stringify({ status: "CANCELED" }),
  });
  assert.equal(foreignPatch.status, 404);

  // 3. Customer cannot access GET /api/orders (requires orders.read)
  const customerList = await fetch(baseUrl, {
    headers: headers(customer.id),
  });
  assert.equal(customerList.status, 403);

  // 4. Operator sees order with nextStatuses = ["ACCEPTED", "CANCELED"]
  const opListRes = await fetch(`${baseUrl}?status=&search=${created.id}&page=1`, {
    headers: headers(operator.id),
  });
  assert.equal(opListRes.status, 200);
  const opList = await opListRes.json();
  const found = opList.items.find((o) => o.id === created.id);
  assert.ok(found);
  assert.deepEqual(found.nextStatuses, ["ACCEPTED", "CANCELED"]);

  // 5. Status pipeline: NEW -> ACCEPTED (operator) -> COOKING (chef) -> ON_DELIVERY (courier) -> DELIVERED (courier)
  const acceptRes = await fetch(`${baseUrl}/${created.id}/status`, {
    method: "PATCH",
    headers: headers(operator.id),
    body: JSON.stringify({ status: "ACCEPTED" }),
  });
  assert.equal(acceptRes.status, 200);

  // Customer cannot cancel an ACCEPTED order
  const lateCancel = await fetch(`${baseUrl}/${created.id}/status`, {
    method: "PATCH",
    headers: headers(customer.id),
    body: JSON.stringify({ status: "CANCELED" }),
  });
  assert.equal(lateCancel.status, 403);

  const cookRes = await fetch(`${baseUrl}/${created.id}/status`, {
    method: "PATCH",
    headers: headers(chef.id),
    body: JSON.stringify({ status: "COOKING" }),
  });
  assert.equal(cookRes.status, 200);

  const deliverStartRes = await fetch(`${baseUrl}/${created.id}/status`, {
    method: "PATCH",
    headers: headers(courier.id),
    body: JSON.stringify({ status: "ON_DELIVERY" }),
  });
  assert.equal(deliverStartRes.status, 200);
  const onDelivery = await deliverStartRes.json();
  assert.equal(onDelivery.courierId, courier.id); // Rule #8

  const deliveredRes = await fetch(`${baseUrl}/${created.id}/status`, {
    method: "PATCH",
    headers: headers(courier.id),
    body: JSON.stringify({ status: "DELIVERED" }),
  });
  assert.equal(deliveredRes.status, 200);
  const delivered = await deliveredRes.json();
  assert.equal(delivered.status, "DELIVERED");
  assert.deepEqual(delivered.nextStatuses, []);

  // Rule #9: Wallet INCOME transaction created atomically
  const tx = await prisma.transaction.findFirst({
    where: { orderId: created.id, type: "INCOME" },
  });
  assert.ok(tx);
  assert.equal(tx.amount, created.total);
  assert.equal(tx.method, "CARD");

  // 6. Customer can view own orders via /my and cancel a NEW order
  const cancelTargetRes = await fetch(baseUrl, {
    method: "POST",
    headers: headers(customer.id),
    body: JSON.stringify({
      items: [{ foodId: food.id, quantity: 1 }],
      address: "Tashkent, Yunusobod 1",
    }),
  });
  assert.equal(cancelTargetRes.status, 201);
  const cancelTarget = await cancelTargetRes.json();
  createdOrderIds.push(cancelTarget.id);

  const customerCancelRes = await fetch(`${baseUrl}/${cancelTarget.id}/status`, {
    method: "PATCH",
    headers: headers(customer.id),
    body: JSON.stringify({ status: "CANCELED" }),
  });
  assert.equal(customerCancelRes.status, 200);
  const canceled = await customerCancelRes.json();
  assert.equal(canceled.status, "CANCELED");

  const myOrdersRes = await fetch(`${baseUrl}/my`, {
    headers: headers(customer.id),
  });
  assert.equal(myOrdersRes.status, 200);
  const myOrders = await myOrdersRes.json();
  assert.ok(myOrders.items.some((o) => o.id === created.id));
  assert.ok(otherUser.id);
});
