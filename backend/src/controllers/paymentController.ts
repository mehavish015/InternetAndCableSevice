import type { NextFunction, Request, Response } from 'express';
import { SettingsModel } from '../models/Settings.js';
import { getCustomerOutstandingMap } from '../services/customerService.js';
import * as duesService from '../services/duesService.js';
import * as paymentService from '../services/paymentService.js';
import { generateReceiptPdf } from '../services/pdfService.js';
import { Errors } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export async function listPayments(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const result = await paymentService.listPayments(
      req.query as unknown as Parameters<typeof paymentService.listPayments>[0],
      req.user
    );
    sendSuccess(res, result.items, 200, {
      total: result.total,
      page: result.page,
      limit: result.limit,
    });
  } catch (err) {
    next(err);
  }
}

export async function getDailySummary(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const summary = await paymentService.getDailyCollectionSummary(
      req.query.date ? String(req.query.date) : undefined,
      req.user
    );
    sendSuccess(res, summary);
  } catch (err) {
    next(err);
  }
}

export async function getPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const payment = await paymentService.getPaymentById(String(req.params.id), req.user);
    sendSuccess(res, payment);
  } catch (err) {
    next(err);
  }
}

export async function downloadReceiptPdf(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const payment = await paymentService.getPaymentById(String(req.params.id), req.user);
    const [settings, duesMap] = await Promise.all([
      SettingsModel.findById('default').lean(),
      getCustomerOutstandingMap([payment.customerId]),
    ]);
    const buffer = await generateReceiptPdf(
      payment,
      settings,
      duesMap.get(payment.customerId) || 0
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${payment.receiptNo}.pdf"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function recordPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const idempotencyKey = req.body.idempotencyKey || req.header('idempotency-key');
    const result = await paymentService.recordPayment(
      { ...req.body, idempotencyKey },
      req.user
    );
    sendSuccess(res, result.payment, result.idempotentReplay ? 200 : 201, {
      idempotentReplay: result.idempotentReplay,
    });
  } catch (err) {
    next(err);
  }
}

export async function reversePayment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const updated = await paymentService.reversePayment(
      String(req.params.id),
      req.body.reason,
      req.user
    );
    sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
}

export async function listHandovers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const items = await paymentService.listHandovers(req.user);
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
}

export async function submitHandover(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const handover = await paymentService.submitCashHandover(req.body, req.user);
    sendSuccess(res, handover, 201);
  } catch (err) {
    next(err);
  }
}

export async function confirmHandover(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const handover = await paymentService.confirmCashHandover(
      String(req.params.id),
      req.body.varianceReason,
      req.user
    );
    sendSuccess(res, handover);
  } catch (err) {
    next(err);
  }
}

export async function listDues(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const result = await duesService.listDues(
      req.query as unknown as Parameters<typeof duesService.listDues>[0],
      req.user
    );
    sendSuccess(res, result.items, 200, {
      total: result.total,
      page: result.page,
      limit: result.limit,
      summary: result.summary,
    });
  } catch (err) {
    next(err);
  }
}

export async function exportDues(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const csv = await duesService.exportDuesCsv(
      req.query as { area?: string; bucket?: string; sort?: 'amount' | 'age' },
      req.user
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ams_dues_export.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
}
