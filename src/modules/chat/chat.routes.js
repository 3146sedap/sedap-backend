import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validate } from "../../middleware/validate.js";
import * as chatController from "./chat.controller.js";
import {
  conversationIdParamSchema,
  createMessageSchema,
  listConversationsQuerySchema,
  listMessagesQuerySchema,
} from "./chat.schema.js";

const router = Router();

// GET /api/chat — requires chat.reply permission
router.get(
  "/",
  requireAuth,
  requirePermission("chat.reply"),
  validate({ query: listConversationsQuerySchema }),
  chatController.getConversations
);

// GET /api/chat/:id/messages — conversation owner or chat.reply
router.get(
  "/:id/messages",
  requireAuth,
  validate({
    params: conversationIdParamSchema,
    query: listMessagesQuerySchema,
  }),
  chatController.getMessages
);

// POST /api/chat/:id/messages — conversation owner or chat.reply
router.post(
  "/:id/messages",
  requireAuth,
  validate({
    params: conversationIdParamSchema,
    body: createMessageSchema,
  }),
  chatController.sendMessage
);

export default router;
