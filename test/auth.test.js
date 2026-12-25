import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import app from "../src/app.js";
import { env } from "../src/config/env.js";
import {
  loginSchema,
  registerSchema,
  updateMeSchema,
} from "../src/modules/auth/auth.schema.js";
import {
  formatAuthUser,
  signAccessToken,
} from "../src/modules/auth/auth.service.js";

test("registerSchema normalizes email and rejects weak passwords or short names", () => {
  const valid = registerSchema.safeParse({
    name: "  Alisher Valiyev  ",
    email: "  USER@Example.COM ",
    password: "secret123",
    phone: "+998901112233",
  });
  assert.equal(valid.success, true);
  assert.equal(valid.data.name, "Alisher Valiyev");
  assert.equal(valid.data.email, "user@example.com");

  assert.equal(
    registerSchema.safeParse({
      name: "A",
      email: "user@example.com",
      password: "secret123",
    }).success,
    false
  );
  assert.equal(
    registerSchema.safeParse({
      name: "Alisher",
      email: "not-an-email",
      password: "secret123",
    }).success,
    false
  );
  assert.equal(
    registerSchema.safeParse({
      name: "Alisher",
      email: "user@example.com",
      password: "123",
    }).success,
    false
  );
});

test("loginSchema normalizes email and requires non-empty password", () => {
  const valid = loginSchema.safeParse({
    email: " Owner@Sedap.UZ ",
    password: "sedap123",
  });
  assert.equal(valid.success, true);
  assert.equal(valid.data.email, "owner@sedap.uz");

  assert.equal(
    loginSchema.safeParse({ email: "owner@sedap.uz", password: "" }).success,
    false
  );
  assert.equal(
    loginSchema.safeParse({ email: "bad-email", password: "sedap123" }).success,
    false
  );
});

test("updateMeSchema strips role changes and requires matching password pair", () => {
  const valid = updateMeSchema.safeParse({
    name: "  New Name  ",
    roleId: 1,
    isActive: false,
  });
  assert.equal(valid.success, true);
  assert.equal(valid.data.name, "New Name");
  assert.equal("roleId" in valid.data, false);
  assert.equal("isActive" in valid.data, false);

  assert.equal(updateMeSchema.safeParse({}).success, false);
  assert.equal(
    updateMeSchema.safeParse({ newPassword: "newpassword123" }).success,
    false
  );
  assert.equal(
    updateMeSchema.safeParse({ currentPassword: "oldpassword" }).success,
    false
  );
  assert.equal(
    updateMeSchema.safeParse({
      currentPassword: "oldpassword",
      newPassword: "newpassword123",
    }).success,
    true
  );
});

test("formatAuthUser strips passwordHash and flattens role permissions", () => {
  const formatted = formatAuthUser({
    id: 5,
    name: "Xusan Manager",
    email: "manager@sedap.uz",
    phone: "+998901000002",
    avatarUrl: null,
    passwordHash: "$2a$10$secret-hash",
    isActive: true,
    roleId: 2,
    role: {
      id: 2,
      key: "manager",
      name: "Manager",
      isSystem: false,
      permissions: [
        { permission: "admin.access" },
        { permission: "orders.read" },
      ],
    },
  });

  assert.equal("passwordHash" in formatted, false);
  assert.deepEqual(formatted.permissions, ["admin.access", "orders.read"]);
  assert.equal(formatted.role.key, "manager");
});

test("signAccessToken encodes userId as sub claim", () => {
  const token = signAccessToken(42);
  const decoded = jwt.verify(token, env.jwtSecret);
  assert.equal(decoded.sub, "42");
});

test("auth HTTP routes enforce validation (400) and Bearer auth (401)", async () => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    const badLogin = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "invalid", password: "" }),
    });
    assert.equal(badLogin.status, 400);
    const badLoginJson = await badLogin.json();
    assert.equal(badLoginJson.error, "Validation failed");

    const badRegister = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "A", email: "bad", password: "123" }),
    });
    assert.equal(badRegister.status, 400);

    const meUnauth = await fetch(`${baseUrl}/auth/me`);
    assert.equal(meUnauth.status, 401);

    const patchUnauth = await fetch(`${baseUrl}/auth/me`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Test" }),
    });
    assert.equal(patchUnauth.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
