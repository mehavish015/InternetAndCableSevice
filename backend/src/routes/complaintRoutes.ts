import { Router } from 'express';
import * as complaintController from '../controllers/complaintController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  assignComplaintSchema,
  complaintListQuerySchema,
  createComplaintSchema,
  createServiceRequestSchema,
  decideServiceRequestSchema,
  updateComplaintStatusSchema,
} from '../validators/operationsValidators.js';

export const complaintRouter = Router();
complaintRouter.use(authenticate());

complaintRouter.get(
  '/',
  requireRole('admin', 'technician', 'customer'),
  validate({ query: complaintListQuerySchema }),
  complaintController.listComplaints
);
complaintRouter.get(
  '/:id',
  requireRole('admin', 'technician', 'customer'),
  complaintController.getComplaint
);
complaintRouter.post(
  '/',
  requireRole('admin', 'customer'),
  validate({ body: createComplaintSchema }),
  complaintController.createComplaint
);
complaintRouter.patch(
  '/:id/assign',
  requireRole('admin'),
  validate({ body: assignComplaintSchema }),
  complaintController.assignComplaint
);
complaintRouter.patch(
  '/:id/status',
  requireRole('admin', 'technician', 'customer'),
  validate({ body: updateComplaintStatusSchema }),
  complaintController.updateStatus
);

export const serviceRequestRouter = Router();
serviceRequestRouter.use(authenticate());

serviceRequestRouter.get(
  '/',
  requireRole('admin', 'customer'),
  complaintController.listServiceRequests
);
serviceRequestRouter.post(
  '/',
  requireRole('admin', 'customer'),
  validate({ body: createServiceRequestSchema }),
  complaintController.createServiceRequest
);
serviceRequestRouter.patch(
  '/:id',
  requireRole('admin'),
  validate({ body: decideServiceRequestSchema }),
  complaintController.decideServiceRequest
);
