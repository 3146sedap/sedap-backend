import { prisma } from "../../lib/prisma.js";
import { can } from "../../lib/can.js";
import { NotFoundError } from "../../lib/errors.js";

const CUSTOMER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  avatarUrl: true,
};

const MESSAGE_INCLUDE = {
  sender: {
    select: {
      id: true,
      name: true,
      avatarUrl: true,
      role: {
        select: {
          key: true,
          name: true,
        },
      },
    },
  },
};

export function canAccessConversation(conversation, user) {
  if (!conversation || !user || !user.isActive) return false;
  return conversation.customerId === user.id || can(user, "chat.reply");
}

async function getAccessibleConversation(conversationId, user) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { id: true, customerId: true },
  });

  // Hide existence of foreign conversations from unauthorized users (Rule #6 pattern)
  if (!canAccessConversation(conversation, user)) {
    throw new NotFoundError("Conversation not found");
  }

  return conversation;
}

export async function listConversations(query = {}) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  const where = {};

  if (query.search) {
    where.OR = [
      { customer: { name: { contains: query.search } } },
      { customer: { email: { contains: query.search } } },
      { customer: { phone: { contains: query.search } } },
      { messages: { some: { text: { contains: query.search } } } },
    ];
  }

  const [conversations, total] = await Promise.all([
    prisma.conversation.findMany({
      where,
      select: {
        id: true,
        customerId: true,
        createdAt: true,
        updatedAt: true,
        customer: {
          select: CUSTOMER_SELECT,
        },
        messages: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 1,
          include: MESSAGE_INCLUDE,
        },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip,
      take: limit,
    }),
    prisma.conversation.count({ where }),
  ]);

  const unreadByConversation = new Map();
  if (conversations.length > 0) {
    const unreadGroups = await prisma.message.groupBy({
      by: ["conversationId", "senderId"],
      where: {
        conversationId: { in: conversations.map((c) => c.id) },
        readAt: null,
      },
      _count: { _all: true },
    });

    const customerByConversation = new Map(
      conversations.map((c) => [c.id, c.customerId])
    );

    for (const row of unreadGroups) {
      if (row.senderId === customerByConversation.get(row.conversationId)) {
        unreadByConversation.set(row.conversationId, row._count._all);
      }
    }
  }

  const items = conversations.map((conversation) => ({
    id: conversation.id,
    customerId: conversation.customerId,
    customer: conversation.customer,
    lastMessage: conversation.messages[0] || null,
    unreadCount: unreadByConversation.get(conversation.id) || 0,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
  }));

  return {
    items,
    total,
    page,
    limit,
  };
}

export async function listMessages(conversationId, user, query = {}) {
  await getAccessibleConversation(conversationId, user);

  const page = query.page || 1;
  const limit = query.limit || 50;
  const skip = (page - 1) * limit;
  const where = { conversationId };

  const [items, total] = await Promise.all([
    prisma.message.findMany({
      where,
      include: MESSAGE_INCLUDE,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip,
      take: limit,
    }),
    prisma.message.count({ where }),
  ]);

  return {
    items,
    total,
    page,
    limit,
  };
}

export async function sendMessage(conversationId, user, payload) {
  const conversation = await getAccessibleConversation(conversationId, user);
  const now = new Date();

  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({
      data: {
        conversationId: conversation.id,
        senderId: user.id,
        text: payload.text,
      },
      include: MESSAGE_INCLUDE,
    });

    await tx.conversation.update({
      where: { id: conversation.id },
      data: { updatedAt: now },
    });

    if (conversation.customerId !== user.id) {
      await tx.message.updateMany({
        where: {
          conversationId: conversation.id,
          senderId: conversation.customerId,
          readAt: null,
        },
        data: { readAt: now },
      });
    }

    return created;
  });

  return message;
}
