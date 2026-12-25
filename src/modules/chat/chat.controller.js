import * as chatService from "./chat.service.js";

export async function getConversations(req, res) {
  const query = req.validated?.query || {};
  const result = await chatService.listConversations(query);
  res.json(result);
}

export async function getMessages(req, res) {
  const { id } = req.validated.params;
  const query = req.validated?.query || {};
  const result = await chatService.listMessages(id, req.user, query);
  res.json(result);
}

export async function sendMessage(req, res) {
  const { id } = req.validated.params;
  const message = await chatService.sendMessage(id, req.user, req.body);
  res.status(201).json(message);
}
