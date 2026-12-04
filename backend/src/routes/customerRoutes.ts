import { Router } from 'express';
import * as customerController from '../controllers/customerController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  addConnectionSchema,
  addCustomerNoteSchema,
  archiveCustomerSchema,
  changeConnectionPlanSchema,
  createCustomerSchema,
  customerListQuerySchema,
  updateConnectionStatusSchema,
  updateCustomerSchema,
  updateDebChannelsSchema,
} from '../validators/customerValidators.js';

export const customerRouter = Router();

customerRouter.use(authenticate());

customerRouter.get(
  '/',
  requireRole('admin', 'collector'),
  validate({ query: customerListQuerySchema }),
  customerController.listCustomers
);
customerRouter.get('/:id', requireRole('admin', 'collector', 'customer'), customerController.getCustomer360);
customerRouter.post(
  '/',
  requireRole('admin'),
  validate({ body: createCustomerSchema }),
  customerController.createCustomer
);
customerRouter.patch(
  '/:id',
  requireRole('admin'),
  validate({ body: updateCustomerSchema }),
  customerController.updateCustomer
);
customerRouter.post(
  '/:id/archive',
  requireRole('admin'),
  validate({ body: archiveCustomerSchema }),
  customerController.archiveCustomer
);
customerRouter.post('/:id/restore', requireRole('admin'), customerController.restoreCustomer);
customerRouter.post(
  '/:id/notes',
  requireRole('admin'),
  validate({ body: addCustomerNoteSchema }),
  customerController.addNote
);
customerRouter.post(
  '/:id/connections',
  requireRole('admin'),
  validate({ body: addConnectionSchema }),
  customerController.addConnection
);
customerRouter.patch(
  '/:id/connections/:connId/status',
  requireRole('admin', 'technician'),
  validate({ body: updateConnectionStatusSchema }),
  customerController.updateConnectionStatus
);
customerRouter.patch(
  '/:id/connections/:connId/plan',
  requireRole('admin'),
  validate({ body: changeConnectionPlanSchema }),
  customerController.changeConnectionPlan
);
customerRouter.patch(
  '/:id/connections/:connId/deb-channels',
  requireRole('admin'),
  validate({ body: updateDebChannelsSchema }),
  customerController.updateDebChannels
);
