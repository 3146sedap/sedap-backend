/**
 * Checks whether the authenticated user has the requested permission.
 * `owner` always has all permissions; `customer` has none.
 */
export function can(user, permission) {
  if (!user || !user.isActive) return false;
  if (user.role?.key === "owner") return true;
  if (user.role?.key === "customer") return false;
  return Array.isArray(user.permissions) && user.permissions.includes(permission);
}
