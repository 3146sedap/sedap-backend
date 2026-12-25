import * as ordersService from "./orders.service.js";

export async function createOrder(req, res) {
  const order = await ordersService.createOrder(req.user, req.body);
  res.status(201).json(order);
}

export async function getOrders(req, res) {
  const query = req.validated?.query || {};
  const result = await ordersService.listOrders(query, req.user);
  res.json(result);
}

export async function getMyOrders(req, res) {
  const query = req.validated?.query || {};
  const result = await ordersService.listMyOrders(req.user, query);
  res.json(result);
}

export async function getOrderById(req, res) {
  const { id } = req.validated.params;
  const order = await ordersService.getOrderById(id, req.user);
  res.json(order);
}

export async function updateOrderStatus(req, res) {
  const { id } = req.validated.params;
  const updated = await ordersService.updateOrderStatus(
    id,
    req.body.status,
    req.user
  );
  res.json(updated);
}
