import { z } from "zod";

export const ORDER_STATUSES = [
  "NEW",
  "ACCEPTED",
  "COOKING",
  "ON_DELIVERY",
  "DELIVERED",
  "CANCELED",
];

const emptyToUndefined = (val) => (val === "" ? undefined : val);

export const listOrdersQuerySchema = z.object({
  status: z.preprocess(
    emptyToUndefined,
    z.enum([...ORDER_STATUSES, "ALL"]).optional()
  ),
  search: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  from: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "from must be YYYY-MM-DD")
      .optional()
  ),
  to: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "to must be YYYY-MM-DD")
      .optional()
  ),
  page: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).default(1)
  ),
  limit: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(50).default(10)
  ),
});

export const listMyOrdersQuerySchema = z.object({
  status: z.preprocess(
    emptyToUndefined,
    z.enum([...ORDER_STATUSES, "ALL"]).optional()
  ),
  page: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).default(1)
  ),
  limit: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(50).default(10)
  ),
});

export const orderIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        foodId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().min(1).max(100),
      })
    )
    .min(1, "Order must contain at least one item"),
  address: z
    .string()
    .trim()
    .min(3, "Address must be at least 3 characters")
    .max(500),
  phone: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(5, "Phone number is too short").max(30).optional()
  ),
  note: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(500).optional()
  ),
  paymentMethod: z.enum(["CASH", "CARD"]).default("CASH"),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(["ACCEPTED", "COOKING", "ON_DELIVERY", "DELIVERED", "CANCELED"]),
});
