import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validate } from "../../middleware/validate.js";
import * as eventsController from "./events.controller.js";
import {
  createEventSchema,
  eventIdParamSchema,
  listEventsQuerySchema,
  updateEventSchema,
} from "./events.schema.js";

const router = Router();

// GET /api/events — requires calendar.read permission
router.get(
  "/",
  requireAuth,
  requirePermission("calendar.read"),
  validate({ query: listEventsQuerySchema }),
  eventsController.getEvents
);

// POST /api/events — requires calendar.write permission
router.post(
  "/",
  requireAuth,
  requirePermission("calendar.write"),
  validate({ body: createEventSchema }),
  eventsController.createEvent
);

// PATCH /api/events/:id — requires calendar.write permission
router.patch(
  "/:id",
  requireAuth,
  requirePermission("calendar.write"),
  validate({ params: eventIdParamSchema, body: updateEventSchema }),
  eventsController.updateEvent
);

// DELETE /api/events/:id — requires calendar.write permission
router.delete(
  "/:id",
  requireAuth,
  requirePermission("calendar.write"),
  validate({ params: eventIdParamSchema }),
  eventsController.deleteEvent
);

export default router;
