import * as customersService from "./customers.service.js";

export async function getCustomers(req, res) {
  const query = req.validated?.query || {};
  const result = await customersService.listCustomers(query);
  res.json(result);
}

export async function getCustomerById(req, res) {
  const { id } = req.validated.params;
  const query = req.validated?.query || {};
  const customer = await customersService.getCustomerById(id, query);
  res.json(customer);
}

export async function updateCustomer(req, res) {
  const { id } = req.validated.params;
  const updated = await customersService.updateCustomer(id, req.body);
  res.json(updated);
}
