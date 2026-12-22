import { z } from "zod";

const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const dateSchema = z
  .string()
  .trim()
  .min(1, "Date is required")
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "Invalid date format",
  })
  .transform((value) => new Date(value));

const colorSchema = z
  .string()
  .trim()
  .regex(HEX_COLOR_REGEX, "Color must be a valid hex value (e.g. #2D9CDB)");

export const eventIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const listEventsQuerySchema = z
  .object({
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    search: z.string().trim().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .refine((data) => !data.from || !data.to || data.to >= data.from, {
    message: "to date must be greater than or equal to from date",
    path: ["to"],
  });

export const createEventSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Title is required")
      .max(200, "Title must be at most 200 characters"),
    description: z
      .string()
      .trim()
      .max(2000, "Description must be at most 2000 characters")
      .nullable()
      .optional(),
    color: colorSchema.nullable().optional(),
    startAt: dateSchema,
    endAt: dateSchema.nullable().optional(),
  })
  .refine((data) => !data.endAt || data.endAt >= data.startAt, {
    message: "endAt must be greater than or equal to startAt",
    path: ["endAt"],
  });

export const updateEventSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Title cannot be empty")
      .max(200, "Title must be at most 200 characters")
      .optional(),
    description: z
      .string()
      .trim()
      .max(2000, "Description must be at most 2000 characters")
      .nullable()
      .optional(),
    color: colorSchema.nullable().optional(),
    startAt: dateSchema.optional(),
    endAt: dateSchema.nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  })
  .refine(
    (data) => !data.startAt || !data.endAt || data.endAt >= data.startAt,
    {
      message: "endAt must be greater than or equal to startAt",
      path: ["endAt"],
    }
  );
