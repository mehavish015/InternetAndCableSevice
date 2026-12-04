import { Router } from 'express';
import * as billingController from '../controllers/billingController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  adjustBillSchema,
  billListQuerySchema,
  extendDueDateSchema,
  generateBillsSchema,
  issueAllBillsSchema,
  voidBillSchema,
} from '../validators/billingValidators.js';

export const billingRouter = Router();

billingRouter.use(authenticate());

billingRouter.get(
  '/',
  requireRole('admin', 'collector', 'customer'),
  validate({ query: billListQuerySchema }),
  billingController.listBills
);
billingRouter.get(
  '/:id',
  requireRole('admin', 'collector', 'customer'),
  billingController.getBill
);
billingRouter.get(
  '/:id/pdf',
  requireRole('admin', 'collector', 'customer'),
  billingController.downloadBillPdf
);
billingRouter.post(
  '/generate',
  requireRole('admin'),
  validate({ body: generateBillsSchema }),
  billingController.generateBills
);
billingRouter.patch(
  '/:id/adjust',
  requireRole('admin'),
  validate({ body: adjustBillSchema }),
  billingController.adjustBill
);
billingRouter.post(
  '/issue-all',
  requireRole('admin'),
  validate({ body: issueAllBillsSchema }),
  billingController.issueAll
);
billingRouter.post(
  '/:id/void',
  requireRole('admin'),
  validate({ body: voidBillSchema }),
  billingController.voidBill
);
billingRouter.patch(
  '/:id/extend-due',
  requireRole('admin'),
  validate({ body: extendDueDateSchema }),
  billingController.extendDueDate
);
