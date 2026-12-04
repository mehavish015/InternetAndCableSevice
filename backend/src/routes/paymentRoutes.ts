import { Router } from 'express';
import * as paymentController from '../controllers/paymentController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  confirmHandoverSchema,
  dailySummaryQuerySchema,
  duesQuerySchema,
  paymentListQuerySchema,
  recordPaymentSchema,
  reversePaymentSchema,
  submitHandoverSchema,
} from '../validators/paymentValidators.js';

export const paymentRouter = Router();

paymentRouter.use(authenticate());

paymentRouter.get(
  '/',
  requireRole('admin', 'collector', 'customer'),
  validate({ query: paymentListQuerySchema }),
  paymentController.listPayments
);
paymentRouter.get(
  '/daily-summary',
  requireRole('admin', 'collector'),
  validate({ query: dailySummaryQuerySchema }),
  paymentController.getDailySummary
);
paymentRouter.get(
  '/handovers',
  requireRole('admin', 'collector'),
  paymentController.listHandovers
);
paymentRouter.post(
  '/handovers',
  requireRole('admin', 'collector'),
  validate({ body: submitHandoverSchema }),
  paymentController.submitHandover
);
paymentRouter.post(
  '/handovers/:id/confirm',
  requireRole('admin'),
  validate({ body: confirmHandoverSchema }),
  paymentController.confirmHandover
);
paymentRouter.get(
  '/:id',
  requireRole('admin', 'collector', 'customer'),
  paymentController.getPayment
);
paymentRouter.get(
  '/:id/receipt-pdf',
  requireRole('admin', 'collector', 'customer'),
  paymentController.downloadReceiptPdf
);
paymentRouter.post(
  '/',
  requireRole('admin', 'collector'),
  validate({ body: recordPaymentSchema }),
  paymentController.recordPayment
);
paymentRouter.post(
  '/:id/reverse',
  requireRole('admin'),
  validate({ body: reversePaymentSchema }),
  paymentController.reversePayment
);

export const duesRouter = Router();
duesRouter.use(authenticate(), requireRole('admin', 'collector'));
duesRouter.get('/', validate({ query: duesQuerySchema }), paymentController.listDues);
duesRouter.get('/export', validate({ query: duesQuerySchema }), paymentController.exportDues);
