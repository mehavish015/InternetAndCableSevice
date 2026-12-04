import { Router } from 'express';
import multer from 'multer';
import * as opsController from '../controllers/operationsController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { sendRemindersSchema, updateSettingsSchema } from '../validators/operationsValidators.js';

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

export const reminderRouter = Router();
reminderRouter.use(authenticate(), requireRole('admin'));
reminderRouter.get('/', opsController.listReminders);
reminderRouter.post('/send', validate({ body: sendRemindersSchema }), opsController.sendReminders);

export const reportRouter = Router();
reportRouter.use(authenticate(), requireRole('admin'));
reportRouter.get('/dashboard', opsController.getDashboard);
reportRouter.get('/monthly', opsController.getMonthlyReport);
reportRouter.get('/monthly/export', opsController.exportMonthlyReport);
reportRouter.get('/trends', opsController.getTrends);

export const settingsRouter = Router();
settingsRouter.use(authenticate(), requireRole('admin'));
settingsRouter.get('/', opsController.getSettings);
settingsRouter.patch('/', validate({ body: updateSettingsSchema }), opsController.updateSettings);

export const auditRouter = Router();
auditRouter.use(authenticate(), requireRole('admin'));
auditRouter.get('/', opsController.getAuditLog);
auditRouter.get('/export', opsController.exportAudit);

export const importRouter = Router();
importRouter.use(authenticate(), requireRole('admin'));
importRouter.get('/template', opsController.downloadImportTemplate);
importRouter.post('/customers', csvUpload.single('file'), opsController.importCustomers);
importRouter.get('/export-all', opsController.exportAll);

export const jobRouter = Router();
jobRouter.use(authenticate(), requireRole('admin'));
jobRouter.get('/:id', opsController.getJobStatus);
