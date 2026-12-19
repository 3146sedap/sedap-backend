import { BadRequestError } from "../lib/errors.js";

/**
 * Validates req.body, req.query, and/or req.params against Zod schemas.
 * Note: In Express 5, req.query is a getter, so validated values are stored on
 * req.validated while req.body is replaced directly.
 */
export function validate(schemas = {}) {
  return (req, _res, next) => {
    const validated = {};

    for (const part of ["params", "query", "body"]) {
      const schema = schemas[part];
      if (!schema) continue;

      const result = schema.safeParse(req[part]);
      if (!result.success) {
        const details = result.error.issues.map((issue) => ({
          path: [part, ...issue.path].join("."),
          message: issue.message,
        }));
        return next(new BadRequestError("Validation failed", details));
      }

      validated[part] = result.data;
      if (part === "body") {
        req.body = result.data;
      }
    }

    req.validated = validated;
    return next();
  };
}
