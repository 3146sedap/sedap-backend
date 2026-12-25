import test from "node:test";
import assert from "node:assert/strict";
import { can } from "../src/lib/can.js";
import {
  customerIdParamSchema,
  getCustomerQuerySchema,
  listCustomersQuerySchema,
  updateCustomerSchema,
} from "../src/modules/customers/customers.schema.js";

test("can() enforces customers.read and customers.write permissions", () => {
  const owner = { isActive: true, role: { key: "owner" }, permissions: [] };
  const manager = {
    isActive: true,
    role: { key: "manager" },
    permissions: ["customers.read", "customers.write"],
  };
  const operator = {
    isActive: true,
    role: { key: "operator" },
    permissions: ["customers.read"],
  };
  const chef = {
    isActive: true,
    role: { key: "chef" },
    permissions: ["orders.cook"],
  };
  const customer = {
    isActive: true,
    role: { key: "customer" },
    permissions: ["customers.read", "customers.write"],
  };
  const blockedManager = {
    isActive: false,
    role: { key: "manager" },
    permissions: ["customers.read", "customers.write"],
  };

  assert.equal(can(owner, "customers.read"), true);
  assert.equal(can(owner, "customers.write"), true);
  assert.equal(can(manager, "customers.read"), true);
  assert.equal(can(manager, "customers.write"), true);
  assert.equal(can(operator, "customers.read"), true);
  assert.equal(can(operator, "customers.write"), false);
  assert.equal(can(chef, "customers.read"), false);
  assert.equal(can(customer, "customers.read"), false);
  assert.equal(can(blockedManager, "customers.write"), false);
});

test("customerIdParamSchema coerces positive integers and rejects invalid IDs", () => {
  const valid = customerIdParamSchema.safeParse({ id: "12" });
  assert.equal(valid.success, true);
  assert.equal(valid.data.id, 12);

  assert.equal(customerIdParamSchema.safeParse({ id: "0" }).success, false);
  assert.equal(customerIdParamSchema.safeParse({ id: "-5" }).success, false);
  assert.equal(customerIdParamSchema.safeParse({ id: "xyz" }).success, false);
});

test("listCustomersQuerySchema validates defaults, filters, and bounds", () => {
  const defaults = listCustomersQuerySchema.safeParse({});
  assert.equal(defaults.success, true);
  assert.equal(defaults.data.page, 1);
  assert.equal(defaults.data.limit, 20);

  const custom = listCustomersQuerySchema.safeParse({
    search: "  Jons  ",
    isActive: "true",
    page: "2",
    limit: "50",
  });
  assert.equal(custom.success, true);
  assert.equal(custom.data.search, "Jons");
  assert.equal(custom.data.isActive, "true");
  assert.equal(custom.data.page, 2);
  assert.equal(custom.data.limit, 50);

  assert.equal(listCustomersQuerySchema.safeParse({ isActive: "yes" }).success, false);
  assert.equal(listCustomersQuerySchema.safeParse({ limit: "200" }).success, false);
  assert.equal(listCustomersQuerySchema.safeParse({ page: "0" }).success, false);
});

test("getCustomerQuerySchema validates ordersLimit bounds", () => {
  const defaults = getCustomerQuerySchema.safeParse({});
  assert.equal(defaults.success, true);
  assert.equal(defaults.data.ordersLimit, 10);

  assert.equal(getCustomerQuerySchema.safeParse({ ordersLimit: "5" }).success, true);
  assert.equal(getCustomerQuerySchema.safeParse({ ordersLimit: "100" }).success, false);
});

test("updateCustomerSchema accepts valid updates, lowercases email, and strips forbidden fields", () => {
  const valid = updateCustomerSchema.safeParse({
    name: "  Jons Updated  ",
    email: "  Ali@Mail.UZ  ",
    phone: "+998901234567",
    isActive: false,
    roleId: 1,
    passwordHash: "hacked",
  });

  assert.equal(valid.success, true);
  assert.equal(valid.data.name, "Jons Updated");
  assert.equal(valid.data.email, "ali@mail.uz");
  assert.equal(valid.data.isActive, false);
  assert.equal(valid.data.roleId, undefined);
  assert.equal(valid.data.passwordHash, undefined);
});

test("updateCustomerSchema rejects empty updates, bad email, or only stripped fields", () => {
  assert.equal(updateCustomerSchema.safeParse({}).success, false);
  assert.equal(updateCustomerSchema.safeParse({ roleId: 1 }).success, false);
  assert.equal(updateCustomerSchema.safeParse({ email: "not-an-email" }).success, false);
  assert.equal(updateCustomerSchema.safeParse({ name: "A" }).success, false);
});
