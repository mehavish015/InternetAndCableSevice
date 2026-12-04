import { Router } from 'express';
import * as catalogController from '../controllers/catalogController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { createAreaSchema, renameAreaSchema } from '../validators/catalogValidators.js';

export const areaRouter = Router();

areaRouter.use(authenticate());

areaRouter.get('/', requireRole('admin', 'collector'), catalogController.listAreas);
areaRouter.post('/', requireRole('admin'), validate({ body: createAreaSchema }), catalogController.createArea);
areaRouter.patch('/:id', requireRole('admin'), validate({ body: renameAreaSchema }), catalogController.renameArea);
areaRouter.delete('/:id', requireRole('admin'), catalogController.deleteArea);
