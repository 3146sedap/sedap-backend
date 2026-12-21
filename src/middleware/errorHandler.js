import { NotFoundError } from "../lib/errors.js";

export function notFoundHandler(req, _res, next) {
  next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let errorMessage = err.message || "Internal server error";

  if (err.code === "P2002") {
    statusCode = 409;
    errorMessage = "Duplicate value conflict";
  } else if (err.code === "P2025") {
    statusCode = 404;
    errorMessage = "Record not found";
  } else if (err.code === "P2003") {
    statusCode = 400;
    errorMessage = "Invalid reference ID";
  }

  const payload = { error: errorMessage };
  if (err.details !== undefined) {
    payload.details = err.details;
  }

  res.status(statusCode).json(payload);
}
