import * as eventsService from "./events.service.js";

export async function getEvents(req, res) {
  const query = req.validated?.query || {};
  const result = await eventsService.listEvents(query);
  res.json(result);
}

export async function createEvent(req, res) {
  const event = await eventsService.createEvent(req.user.id, req.body);
  res.status(201).json(event);
}

export async function updateEvent(req, res) {
  const { id } = req.validated.params;
  const updated = await eventsService.updateEvent(id, req.body);
  res.json(updated);
}

export async function deleteEvent(req, res) {
  const { id } = req.validated.params;
  const result = await eventsService.deleteEvent(id);
  res.json(result);
}
