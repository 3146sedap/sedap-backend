import { prisma } from "../../lib/prisma.js";
import { BadRequestError, NotFoundError } from "../../lib/errors.js";

const EVENT_INCLUDE = {
  createdBy: {
    select: {
      id: true,
      name: true,
      avatarUrl: true,
    },
  },
};

export async function listEvents(query = {}) {
  const page = query.page || 1;
  const limit = query.limit || 50;
  const skip = (page - 1) * limit;

  const conditions = [];

  if (query.from) {
    conditions.push({
      OR: [
        { endAt: { gte: query.from } },
        { endAt: null, startAt: { gte: query.from } },
      ],
    });
  }

  if (query.to) {
    conditions.push({
      startAt: { lte: query.to },
    });
  }

  if (query.search) {
    conditions.push({
      OR: [
        { title: { contains: query.search } },
        { description: { contains: query.search } },
      ],
    });
  }

  const where = conditions.length > 0 ? { AND: conditions } : {};

  const [items, total] = await Promise.all([
    prisma.event.findMany({
      where,
      include: EVENT_INCLUDE,
      orderBy: [{ startAt: "asc" }, { id: "asc" }],
      skip,
      take: limit,
    }),
    prisma.event.count({ where }),
  ]);

  return {
    items,
    total,
    page,
    limit,
  };
}

export async function createEvent(userId, payload) {
  if (payload.endAt && payload.endAt < payload.startAt) {
    throw new BadRequestError("endAt must be greater than or equal to startAt");
  }

  return prisma.event.create({
    data: {
      title: payload.title,
      description: payload.description ?? null,
      color: payload.color ?? null,
      startAt: payload.startAt,
      endAt: payload.endAt ?? null,
      createdById: userId,
    },
    include: EVENT_INCLUDE,
  });
}

export async function updateEvent(eventId, payload) {
  const existing = await prisma.event.findUnique({
    where: { id: eventId },
  });

  if (!existing) {
    throw new NotFoundError("Event not found");
  }

  const nextStartAt = payload.startAt ?? existing.startAt;
  const nextEndAt =
    payload.endAt === undefined ? existing.endAt : payload.endAt;

  if (nextEndAt && nextEndAt < nextStartAt) {
    throw new BadRequestError("endAt must be greater than or equal to startAt");
  }

  const data = {};
  if (payload.title !== undefined) data.title = payload.title;
  if (payload.description !== undefined) data.description = payload.description;
  if (payload.color !== undefined) data.color = payload.color;
  if (payload.startAt !== undefined) data.startAt = payload.startAt;
  if (payload.endAt !== undefined) data.endAt = payload.endAt;

  return prisma.event.update({
    where: { id: eventId },
    data,
    include: EVENT_INCLUDE,
  });
}

export async function deleteEvent(eventId) {
  const existing = await prisma.event.findUnique({
    where: { id: eventId },
  });

  if (!existing) {
    throw new NotFoundError("Event not found");
  }

  await prisma.event.delete({
    where: { id: eventId },
  });

  return { deleted: true, id: eventId };
}
