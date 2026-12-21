import { can } from "../lib/can.js";
import { ForbiddenError, UnauthorizedError } from "../lib/errors.js";

/**
 * Ensures req.user has the required permission key.
 */
export function requirePermission(permission) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError("Authentication required"));
    }

    if (!can(req.user, permission)) {
      return next(new ForbiddenError(`Missing permission: ${permission}`));
    }

    return next();
  };
}
