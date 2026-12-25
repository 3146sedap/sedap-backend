import { z } from "zod";

export const conversationIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const listConversationsQuerySchema = z.object({
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const listMessagesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const createMessageSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Message text cannot be empty")
    .max(2000, "Message text must be at most 2000 characters"),
});
