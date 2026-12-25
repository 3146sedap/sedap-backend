import test from "node:test";
import assert from "node:assert/strict";
import { can } from "../src/lib/can.js";
import {
  createEventSchema,
  eventIdParamSchema,
  listEventsQuerySchema,
  updateEventSchema,
} from "../src/modules/events/events.schema.js";

test("can() enforces calendar.read and calendar.write permissions", () => {
  const owner = { isActive: true, role: { key: "owner" }, permissions: [] };
  const manager = {
    isActive: true,
    role: { key: "manager" },
    permissions: ["calendar.read", "calendar.write"],
  };
  const operator = {
    isActive: true,
    role: { key: "operator" },
    permissions: ["orders.read"],
  };
  const customer = {
    isActive: true,
    role: { key: "customer" },
    permissions: ["calendar.read", "calendar.write"],
  };
  const blockedManager = {
    isActive: false,
    role: { key: "manager" },
    permissions: ["calendar.read", "calendar.write"],
  };

  assert.equal(can(owner, "calendar.read"), true);
  assert.equal(can(owner, "calendar.write"), true);
  assert.equal(can(manager, "calendar.read"), true);
  assert.equal(can(manager, "calendar.write"), true);
  assert.equal(can(operator, "calendar.read"), false);
  assert.equal(can(operator, "calendar.write"), false);
  assert.equal(can(customer, "calendar.read"), false);
  assert.equal(can(blockedManager, "calendar.write"), false);
});

test("createEventSchema accepts valid events and parses dates", () => {
  const valid = createEventSchema.safeParse({
    title: "Staff meeting",
    description: "Monthly review",
    color: "#2D9CDB",
    startAt: "2026-12-25T10:00:00.000Z",
    endAt: "2026-12-25T11:30:00.000Z",
  });

  assert.equal(valid.success, true);
  assert.ok(valid.data.startAt instanceof Date);
  assert.ok(valid.data.endAt instanceof Date);
  assert.equal(valid.data.title, "Staff meeting");
});

test("createEventSchema allows optional description, color, and endAt", () => {
  const minimal = createEventSchema.safeParse({
    title: "New menu launch",
    startAt: "2026-12-30",
  });

  assert.equal(minimal.success, true);
  assert.ok(minimal.data.startAt instanceof Date);
  assert.equal(minimal.data.endAt, undefined);
});

test("createEventSchema rejects blank title, bad color, invalid date, or endAt before startAt", () => {
  assert.equal(
    createEventSchema.safeParse({ title: "   ", startAt: "2026-12-25T10:00:00Z" }).success,
    false
  );
  assert.equal(
    createEventSchema.safeParse({
      title: "Promo",
      color: "red",
      startAt: "2026-12-25T10:00:00Z",
    }).success,
    false
  );
  assert.equal(
    createEventSchema.safeParse({ title: "Promo", startAt: "not-a-date" }).success,
    false
  );
  assert.equal(
    createEventSchema.safeParse({
      title: "Promo",
      startAt: "2026-12-25T12:00:00Z",
      endAt: "2026-12-25T10:00:00Z",
    }).success,
    false
  );
});

test("updateEventSchema rejects empty object and invalid date order", () => {
  assert.equal(updateEventSchema.safeParse({}).success, false);
  assert.equal(
    updateEventSchema.safeParse({
      startAt: "2026-12-26T12:00:00Z",
      endAt: "2026-12-26T09:00:00Z",
    }).success,
    false
  );
  assert.equal(
    updateEventSchema.safeParse({ title: "Updated title", endAt: null }).success,
    true
  );
});

test("listEventsQuerySchema validates pagination and from/to range", () => {
  const valid = listEventsQuerySchema.safeParse({
    from: "2026-12-01",
    to: "2026-12-31",
    search: "meeting",
    page: "2",
    limit: "20",
  });
  assert.equal(valid.success, true);
  assert.equal(valid.data.page, 2);
  assert.equal(valid.data.limit, 20);
  assert.ok(valid.data.from instanceof Date);
  assert.ok(valid.data.to instanceof Date);

  const inverted = listEventsQuerySchema.safeParse({
    from: "2026-12-31",
    to: "2026-12-01",
  });
  assert.equal(inverted.success, false);

  const defaults = listEventsQuerySchema.safeParse({});
  assert.equal(defaults.success, true);
  assert.equal(defaults.data.page, 1);
  assert.equal(defaults.data.limit, 50);
});

test("eventIdParamSchema coerces positive integers and rejects invalid IDs", () => {
  assert.equal(eventIdParamSchema.safeParse({ id: "42" }).success, true);
  assert.equal(eventIdParamSchema.safeParse({ id: "0" }).success, false);
  assert.equal(eventIdParamSchema.safeParse({ id: "abc" }).success, false);
});
