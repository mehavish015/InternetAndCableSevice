import type { NextFunction, Request, Response } from 'express';
import { JobModel } from '../models/Job.js';
import { queryAuditEntries } from '../services/auditService.js';
import * as importService from '../services/importService.js';
import * as reminderService from '../services/reminderService.js';
import * as reportService from '../services/reportService.js';
import * as settingsService from '../services/settingsService.js';
import { Errors } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export async function listReminders(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const logs = await reminderService.listReminderLogs();
    sendSuccess(res, logs);
  } catch (err) {
    next(err);
  }
}

export async function sendReminders(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const result = await reminderService.sendDuesReminders(
      req.body.customerIds,
      req.body.template,
      req.body.channel,
      req.user
    );
    sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
}

export async function getDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const data = await reportService.getDashboardData(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function getMonthlyReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const cycle = req.query.month ? String(req.query.month) : undefined;
    const report = await reportService.getMonthlyReport(cycle);
    sendSuccess(res, report);
  } catch (err) {
    next(err);
  }
}

export async function exportMonthlyReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const cycle = req.query.month ? String(req.query.month) : undefined;
    const csv = await reportService.exportMonthlyReportCsv(cycle);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ams_monthly_report.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
}

export async function getTrends(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await reportService.getTrendsAndAnalytics();
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function getSettings(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const settings = await settingsService.getSettings();
    sendSuccess(res, settings);
  } catch (err) {
    next(err);
  }
}

export async function updateSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const updated = await settingsService.updateSettings(req.body, req.user);
    sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
}

export async function getAuditLog(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await queryAuditEntries({
      user: req.query.user ? String(req.query.user) : undefined,
      entityType: req.query.entityType ? String(req.query.entityType) : undefined,
      action: req.query.action ? String(req.query.action) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 50,
    });
    sendSuccess(res, result.items, 200, {
      total: result.total,
      page: result.page,
      limit: result.limit,
    });
  } catch (err) {
    next(err);
  }
}

export async function exportAudit(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const csv = await settingsService.exportAuditCsv({
      user: req.query.user ? String(req.query.user) : undefined,
      entityType: req.query.entityType ? String(req.query.entityType) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ams_audit_log.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
}

export async function downloadImportTemplate(_req: Request, res: Response): Promise<void> {
  const csv = importService.getCsvTemplate();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ams_customers_template.csv"');
  res.send(csv);
}

export async function importCustomers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    let rows: importService.ImportRowInput[];
    let fileName = 'json_import.csv';

    if (req.file) {
      fileName = req.file.originalname || 'upload.csv';
      rows = importService.parseCsvBuffer(req.file.buffer);
    } else if (Array.isArray(req.body?.rows)) {
      rows = req.body.rows;
    } else {
      throw Errors.validation('Upload a CSV file or provide a rows array.');
    }

    const batch = await importService.importCustomersRows(rows, fileName, req.user);
    sendSuccess(res, batch, 201);
  } catch (err) {
    next(err);
  }
}

export async function exportAll(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const bundle = await importService.exportFullDataBundle(req.user);
    sendSuccess(res, bundle);
  } catch (err) {
    next(err);
  }
}

export async function getJobStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const job = await JobModel.findOne({ id: String(req.params.id) }).lean();
    if (!job) throw Errors.notFound('Job not found.');
    sendSuccess(res, job);
  } catch (err) {
    next(err);
  }
}
