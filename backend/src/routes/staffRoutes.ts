import { Router } from 'express';
import * as staffController from '../controllers/staffController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  createStaffSchema,
  staffIdParamSchema,
  staffQuerySchema,
} from '../validators/staffValidators.js';

export const staffRouter = Router();

staffRouter.use(authenticate(), requireRole('admin'));

staffRouter.get('/', validate({ query: staffQuerySchema }), staffController.listStaff);
staffRouter.post('/', validate({ body: createStaffSchema }), staffController.createStaff);
staffRouter.post(
  '/:id/reset-password',
  validate({ params: staffIdParamSchema }),
  staffController.resetPassword
);
staffRouter.patch(
  '/:id/toggle-active',
  validate({ params: staffIdParamSchema }),
  staffController.toggleActive
);
staffRouter.post('/:id/unlock', validate({ params: staffIdParamSchema }), staffController.unlock);
staffRouter.post('/customer-portal/:customerId', staffController.issueCustomerPortal);
