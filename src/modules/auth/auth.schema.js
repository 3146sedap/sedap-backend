import { z } from "zod";

export const registerSchema = z.object({
  name: z
    .string({ required_error: "Name is required" })
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name must be at most 100 characters"),
  email: z
    .string({ required_error: "Email is required" })
    .trim()
    .toLowerCase()
    .email("Invalid email format"),
  password: z
    .string({ required_error: "Password is required" })
    .min(6, "Password must be at least 6 characters")
    .max(128, "Password must be at most 128 characters"),
  phone: z
    .string()
    .trim()
    .min(7, "Phone number is too short")
    .max(30, "Phone number is too long")
    .optional()
    .nullable(),
  avatarUrl: z
    .string()
    .trim()
    .max(500, "Avatar URL is too long")
    .optional()
    .nullable(),
});

export const loginSchema = z.object({
  email: z
    .string({ required_error: "Email is required" })
    .trim()
    .toLowerCase()
    .email("Invalid email format"),
  password: z
    .string({ required_error: "Password is required" })
    .min(1, "Password is required"),
});

export const updateMeSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(100, "Name must be at most 100 characters")
      .optional(),
    phone: z
      .string()
      .trim()
      .min(7, "Phone number is too short")
      .max(30, "Phone number is too long")
      .nullable()
      .optional(),
    avatarUrl: z
      .string()
      .trim()
      .max(500, "Avatar URL is too long")
      .nullable()
      .optional(),
    currentPassword: z.string().min(1, "Current password is required").optional(),
    newPassword: z
      .string()
      .min(6, "New password must be at least 6 characters")
      .max(128, "New password must be at most 128 characters")
      .optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.phone !== undefined ||
      data.avatarUrl !== undefined ||
      data.newPassword !== undefined,
    {
      message: "At least one field must be provided for update",
    }
  )
  .refine(
    (data) => Boolean(data.newPassword) === Boolean(data.currentPassword),
    {
      message: "Both currentPassword and newPassword are required to change password",
      path: ["newPassword"],
    }
  );
