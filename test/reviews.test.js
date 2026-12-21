import test from "node:test";
import assert from "node:assert/strict";
import { can } from "../src/lib/can.js";
import {
  createReviewSchema,
  replyReviewSchema,
} from "../src/modules/reviews/reviews.schema.js";

test("can() grants all permissions to owner and none to customer", () => {
  const owner = { isActive: true, role: { key: "owner" }, permissions: [] };
  const customer = {
    isActive: true,
    role: { key: "customer" },
    permissions: ["reviews.reply"],
  };
  const operator = {
    isActive: true,
    role: { key: "operator" },
    permissions: ["reviews.reply"],
  };

  assert.equal(can(owner, "roles.manage"), true);
  assert.equal(can(customer, "reviews.reply"), false);
  assert.equal(can(operator, "reviews.reply"), true);
  assert.equal(can(operator, "wallet.write"), false);
});

test("createReviewSchema validates rating range 1-5 and required fields", () => {
  const valid = createReviewSchema.safeParse({
    orderId: 1,
    foodId: 2,
    rating: 5,
    text: "Great meal!",
  });
  assert.equal(valid.success, true);

  const invalidRating = createReviewSchema.safeParse({
    orderId: 1,
    foodId: 2,
    rating: 6,
    text: "Too high",
  });
  assert.equal(invalidRating.success, false);
});

test("replyReviewSchema rejects empty replies", () => {
  const empty = replyReviewSchema.safeParse({ reply: "   " });
  assert.equal(empty.success, false);
});
