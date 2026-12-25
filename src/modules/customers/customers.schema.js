import { z } from "zod";

export const customerIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const listCustomersQuerySchema = z.object({
  search: z.string().trim().optional(),
  isActive: z.enum(["true", "false"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const getCustomerQuerySchema = z.object({
  ordersLimit: z.coerce.number().int().min(1).max(50).default(10),
});

export const updateCustomerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(120, "Name must be at most 120 characters")
      .optional(),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Invalid email address")
      .max(200, "Email must be at most 200 characters")
      .optional(),
    phone: z
      .string()
      .trim()
      .min(5, "Phone must be at least 5 characters")
      .max(40, "Phone must be at most 40 characters")
      .nullable()
      .optional(),
    avatarUrl: z
      .string()
      .trim()
      .max(500, "Avatar URL must be at most 500 characters")
      .nullable()
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });
