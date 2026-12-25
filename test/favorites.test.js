import test from "node:test";
import assert from "node:assert/strict";
import {
  foodIdParamSchema,
  listFavoritesQuerySchema,
} from "../src/modules/favorites/favorites.schema.js";

test("foodIdParamSchema validates positive integer foodId", () => {
  assert.deepEqual(foodIdParamSchema.safeParse({ foodId: "12" }), {
    success: true,
    data: { foodId: 12 },
  });
  assert.equal(foodIdParamSchema.safeParse({ foodId: 0 }).success, false);
  assert.equal(foodIdParamSchema.safeParse({ foodId: -3 }).success, false);
  assert.equal(foodIdParamSchema.safeParse({ foodId: "abc" }).success, false);
  assert.equal(foodIdParamSchema.safeParse({ foodId: "1.5" }).success, false);
});

test("listFavoritesQuerySchema applies defaults and validates bounds", () => {
  assert.deepEqual(listFavoritesQuerySchema.safeParse({}), {
    success: true,
    data: { page: 1, limit: 20 },
  });

  assert.deepEqual(
    listFavoritesQuerySchema.safeParse({ page: "2", limit: "50" }),
    {
      success: true,
      data: { page: 2, limit: 50 },
    }
  );

  assert.equal(listFavoritesQuerySchema.safeParse({ page: 0 }).success, false);
  assert.equal(
    listFavoritesQuerySchema.safeParse({ limit: 101 }).success,
    false
  );
});
