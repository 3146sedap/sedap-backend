import test from "node:test";
import assert from "node:assert/strict";
import { can } from "../src/lib/can.js";
import { canAccessConversation } from "../src/modules/chat/chat.service.js";
import {
  conversationIdParamSchema,
  createMessageSchema,
  listConversationsQuerySchema,
  listMessagesQuerySchema,
} from "../src/modules/chat/chat.schema.js";

test("can() enforces chat.reply permission across roles", () => {
  const owner = { isActive: true, role: { key: "owner" }, permissions: [] };
  const operator = {
    isActive: true,
    role: { key: "operator" },
    permissions: ["chat.reply"],
  };
  const chef = {
    isActive: true,
    role: { key: "chef" },
    permissions: ["orders.cook"],
  };
  const customer = {
    isActive: true,
    role: { key: "customer" },
    permissions: ["chat.reply"],
  };
  const blockedOperator = {
    isActive: false,
    role: { key: "operator" },
    permissions: ["chat.reply"],
  };

  assert.equal(can(owner, "chat.reply"), true);
  assert.equal(can(operator, "chat.reply"), true);
  assert.equal(can(chef, "chat.reply"), false);
  assert.equal(can(customer, "chat.reply"), false);
  assert.equal(can(blockedOperator, "chat.reply"), false);
});

test("canAccessConversation allows owner or chat.reply and denies others", () => {
  const conversation = { id: 1, customerId: 10 };
  const ownerCustomer = {
    id: 10,
    isActive: true,
    role: { key: "customer" },
    permissions: [],
  };
  const otherCustomer = {
    id: 20,
    isActive: true,
    role: { key: "customer" },
    permissions: [],
  };
  const operator = {
    id: 30,
    isActive: true,
    role: { key: "operator" },
    permissions: ["chat.reply"],
  };
  const chef = {
    id: 40,
    isActive: true,
    role: { key: "chef" },
    permissions: ["orders.cook"],
  };
  const shopOwner = {
    id: 1,
    isActive: true,
    role: { key: "owner" },
    permissions: [],
  };
  const blockedOwner = {
    id: 10,
    isActive: false,
    role: { key: "customer" },
    permissions: [],
  };

  assert.equal(canAccessConversation(conversation, ownerCustomer), true);
  assert.equal(canAccessConversation(conversation, operator), true);
  assert.equal(canAccessConversation(conversation, shopOwner), true);
  assert.equal(canAccessConversation(conversation, otherCustomer), false);
  assert.equal(canAccessConversation(conversation, chef), false);
  assert.equal(canAccessConversation(conversation, blockedOwner), false);
  assert.equal(canAccessConversation(null, operator), false);
});

test("conversationIdParamSchema coerces positive integers and rejects invalid IDs", () => {
  const valid = conversationIdParamSchema.safeParse({ id: "7" });
  assert.equal(valid.success, true);
  assert.equal(valid.data.id, 7);

  assert.equal(conversationIdParamSchema.safeParse({ id: "0" }).success, false);
  assert.equal(conversationIdParamSchema.safeParse({ id: "-3" }).success, false);
  assert.equal(conversationIdParamSchema.safeParse({ id: "abc" }).success, false);
});

test("listConversationsQuerySchema validates pagination defaults and limits", () => {
  const defaults = listConversationsQuerySchema.safeParse({});
  assert.equal(defaults.success, true);
  assert.equal(defaults.data.page, 1);
  assert.equal(defaults.data.limit, 20);

  const custom = listConversationsQuerySchema.safeParse({
    search: "  Jons  ",
    page: "2",
    limit: "15",
  });
  assert.equal(custom.success, true);
  assert.equal(custom.data.search, "Jons");
  assert.equal(custom.data.page, 2);
  assert.equal(custom.data.limit, 15);

  assert.equal(listConversationsQuerySchema.safeParse({ limit: "200" }).success, false);
  assert.equal(listConversationsQuerySchema.safeParse({ page: "0" }).success, false);
});

test("listMessagesQuerySchema validates pagination defaults and limits", () => {
  const defaults = listMessagesQuerySchema.safeParse({});
  assert.equal(defaults.success, true);
  assert.equal(defaults.data.page, 1);
  assert.equal(defaults.data.limit, 50);

  assert.equal(listMessagesQuerySchema.safeParse({ limit: "150" }).success, false);
  assert.equal(listMessagesQuerySchema.safeParse({ page: "-1" }).success, false);
});

test("createMessageSchema trims valid text and rejects blank or oversized messages", () => {
  const valid = createMessageSchema.safeParse({ text: "  Salom! Buyurtmam qachon keladi?  " });
  assert.equal(valid.success, true);
  assert.equal(valid.data.text, "Salom! Buyurtmam qachon keladi?");

  assert.equal(createMessageSchema.safeParse({ text: "   " }).success, false);
  assert.equal(createMessageSchema.safeParse({}).success, false);
  assert.equal(createMessageSchema.safeParse({ text: "a".repeat(2001) }).success, false);
});
