import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validate } from "../../middleware/validate.js";
import * as ordersController from "./orders.controller.js";
import {
  createOrderSchema,
  listMyOrdersQuerySchema,
  listOrdersQuerySchema,
  orderIdParamSchema,
  updateOrderStatusSchema,
} from "./orders.schema.js";

const router = Router();

// POST /api/orders — authenticated user places an order (server computes totals)
router.post(
  "/",
  requireAuth,
  validate({ body: createOrderSchema }),
  ordersController.createOrder
);

// GET /api/orders/my — authenticated user's own orders
router.get(
  "/my",
  requireAuth,
  validate({ query: listMyOrdersQuerySchema }),
  ordersController.getMyOrders
);

// GET /api/orders?status=&search=&page= — staff with orders.read
router.get(
  "/",
  requireAuth,
  requirePermission("orders.read"),
  validate({ query: listOrdersQuerySchema }),
  ordersController.getOrders
);

// GET /api/orders/:id — owner of order or staff with orders.read
router.get(
  "/:id",
  requireAuth,
  validate({ params: orderIdParamSchema }),
  ordersController.getOrderById
);

// PATCH /api/orders/:id/status — transition status according to permissions/ownership
router.patch(
  "/:id/status",
  requireAuth,
  validate({ params: orderIdParamSchema, body: updateOrderStatusSchema }),
  ordersController.updateOrderStatus
);

export default router;
