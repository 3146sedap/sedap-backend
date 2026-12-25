import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import { requirePermission } from "../../middleware/requirePermission.js";
import { validate } from "../../middleware/validate.js";
import * as customersController from "./customers.controller.js";
import {
  customerIdParamSchema,
  getCustomerQuerySchema,
  listCustomersQuerySchema,
  updateCustomerSchema,
} from "./customers.schema.js";

const router = Router();

// GET /api/customers — requires customers.read permission
router.get(
  "/",
  requireAuth,
  requirePermission("customers.read"),
  validate({ query: listCustomersQuerySchema }),
  customersController.getCustomers
);

// GET /api/customers/:id — requires customers.read permission
router.get(
  "/:id",
  requireAuth,
  requirePermission("customers.read"),
  validate({ params: customerIdParamSchema, query: getCustomerQuerySchema }),
  customersController.getCustomerById
);

// PATCH /api/customers/:id — requires customers.write permission
router.patch(
  "/:id",
  requireAuth,
  requirePermission("customers.write"),
  validate({ params: customerIdParamSchema, body: updateCustomerSchema }),
  customersController.updateCustomer
);

export default router;
