import { Router } from 'express';
import * as catalogController from '../controllers/catalogController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  createPlanSchema,
  planQuerySchema,
  updatePlanPriceSchema,
} from '../validators/catalogValidators.js';

export const planRouter = Router();

planRouter.use(authenticate());

planRouter.get(
  '/',
  requireRole('admin', 'collector', 'customer'),
  validate({ query: planQuerySchema }),
  catalogController.listPlans
);
planRouter.get('/deb-channels', requireRole('admin', 'collector'), catalogController.listDebChannels);
planRouter.post('/', requireRole('admin'), validate({ body: createPlanSchema }), catalogController.createPlan);
planRouter.patch(
  '/:id/price',
  requireRole('admin'),
  validate({ body: updatePlanPriceSchema }),
  catalogController.updatePlanPrice
);
planRouter.patch('/:id/toggle-active', requireRole('admin'), catalogController.togglePlanActive);
