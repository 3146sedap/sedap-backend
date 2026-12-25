import { z } from "zod";

function parseBoundaryDate(value, endOfDay = false) {
  if (value === undefined || value === "") return undefined;
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  if (!trimmed) return undefined;

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [year, month, day] = trimmed.split("-").map(Number);
    const suffix = endOfDay ? "23:59:59.999Z" : "00:00:00.000Z";
    const parsed = new Date(`${trimmed}T${suffix}`);
    // Reject calendar rollovers such as 2026-02-30
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() + 1 !== month ||
      parsed.getUTCDate() !== day
    ) {
      return null;
    }
    return parsed;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function dateBoundarySchema(endOfDay = false) {
  return z
    .string()
    .optional()
    .transform((val, ctx) => {
      const parsed = parseBoundaryDate(val, endOfDay);
      if (parsed === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Invalid date format. Use YYYY-MM-DD or ISO-8601 datetime",
        });
        return z.NEVER;
      }
      return parsed;
    });
}

function createDateRangeSchema(extraFields = {}) {
  return z
    .object({
      from: dateBoundarySchema(false),
      to: dateBoundarySchema(true),
      ...extraFields,
    })
    .refine((data) => !data.from || !data.to || data.from <= data.to, {
      message: "`from` date must be before or equal to `to` date",
      path: ["from"],
    });
}

function emptyToUndefined(value) {
  return typeof value === "string" && value.trim() === "" ? undefined : value;
}

export const analyticsRangeQuerySchema = createDateRangeSchema();

export const analyticsRevenueQuerySchema = createDateRangeSchema({
  groupBy: z.preprocess(emptyToUndefined, z.enum(["day", "month"]).default("day")),
});

export const analyticsTopFoodsQuerySchema = createDateRangeSchema({
  limit: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(50).default(5)
  ),
});
