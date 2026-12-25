import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "../../lib/errors.js";

const AUTH_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  avatarUrl: true,
  isActive: true,
  roleId: true,
  role: {
    select: {
      id: true,
      key: true,
      name: true,
      isSystem: true,
      permissions: {
        select: { permission: true },
      },
    },
  },
};

export function formatAuthUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    isActive: user.isActive,
    roleId: user.roleId,
    role: {
      id: user.role.id,
      key: user.role.key,
      name: user.role.name,
      isSystem: user.role.isSystem,
    },
    permissions: (user.role.permissions || []).map((rp) => rp.permission),
  };
}

export function signAccessToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

export async function register(payload) {
  const existing = await prisma.user.findUnique({
    where: { email: payload.email },
    select: { id: true },
  });

  if (existing) {
    throw new ConflictError("Email is already registered");
  }

  const customerRole = await prisma.role.findUnique({
    where: { key: "customer" },
    select: { id: true },
  });

  if (!customerRole) {
    throw new AppError("Customer role is not configured", 500);
  }

  const passwordHash = await bcrypt.hash(payload.password, 10);

  const created = await prisma.user.create({
    data: {
      name: payload.name,
      email: payload.email,
      phone: payload.phone ?? null,
      avatarUrl: payload.avatarUrl ?? null,
      passwordHash,
      roleId: customerRole.id,
      isActive: true,
    },
    select: AUTH_USER_SELECT,
  });

  return {
    token: signAccessToken(created.id),
    user: formatAuthUser(created),
  };
}

export async function login(payload) {
  const user = await prisma.user.findUnique({
    where: { email: payload.email },
    select: {
      ...AUTH_USER_SELECT,
      passwordHash: true,
    },
  });

  if (!user) {
    throw new UnauthorizedError("Invalid email or password");
  }

  const passwordMatches = await bcrypt.compare(payload.password, user.passwordHash);
  if (!passwordMatches) {
    throw new UnauthorizedError("Invalid email or password");
  }

  if (!user.isActive) {
    throw new ForbiddenError("Account is inactive");
  }

  return {
    token: signAccessToken(user.id),
    user: formatAuthUser(user),
  };
}

export function getMe(user) {
  return user;
}

export async function updateMe(userId, payload) {
  const data = {};

  if (payload.name !== undefined) {
    data.name = payload.name;
  }
  if (payload.phone !== undefined) {
    data.phone = payload.phone;
  }
  if (payload.avatarUrl !== undefined) {
    data.avatarUrl = payload.avatarUrl;
  }

  if (payload.newPassword) {
    const existing = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });

    if (!existing) {
      throw new NotFoundError("User not found");
    }

    const matches = await bcrypt.compare(
      payload.currentPassword,
      existing.passwordHash
    );
    if (!matches) {
      throw new UnauthorizedError("Current password is incorrect");
    }

    data.passwordHash = await bcrypt.hash(payload.newPassword, 10);
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data,
    select: AUTH_USER_SELECT,
  });

  return formatAuthUser(updated);
}
