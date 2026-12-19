import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { UnauthorizedError } from "../lib/errors.js";

/**
 * Verifies Bearer JWT and reloads user + role permissions from DB on every
 * request so deactivated staff tokens are invalidated immediately.
 */
export async function requireAuth(req, _res, next) {
  const authHeader = req.headers.authorization || "";
  const [scheme, token] = authHeader.split(" ");

  if (scheme !== "Bearer" || !token) {
    return next(new UnauthorizedError("Authentication token is required"));
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    return next(new UnauthorizedError("Invalid or expired token"));
  }

  const userId = Number(payload.sub);
  if (!Number.isInteger(userId) || userId <= 0) {
    return next(new UnauthorizedError("Invalid token payload"));
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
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
    },
  });

  if (!user || !user.isActive) {
    return next(new UnauthorizedError("Account is inactive or not found"));
  }

  req.user = {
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
    permissions: user.role.permissions.map((rp) => rp.permission),
  };

  return next();
}
