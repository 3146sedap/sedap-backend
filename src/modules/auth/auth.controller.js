import * as authService from "./auth.service.js";

export async function register(req, res) {
  const result = await authService.register(req.body);
  res.status(201).json(result);
}

export async function login(req, res) {
  const result = await authService.login(req.body);
  res.json(result);
}

export async function getMe(req, res) {
  const user = authService.getMe(req.user);
  res.json(user);
}

export async function updateMe(req, res) {
  const updated = await authService.updateMe(req.user.id, req.body);
  res.json(updated);
}
