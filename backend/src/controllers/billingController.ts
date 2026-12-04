import type { NextFunction, Request, Response } from 'express';
import { SettingsModel } from '../models/Settings.js';
import * as billingService from '../services/billingService.js';
import { generateBillPdf } from '../services/pdfService.js';
import { Errors } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export async function listBills(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const result = await billingService.listBills(
      req.query as unknown as Parameters<typeof billingService.listBills>[0],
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

export async function getBill(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const bill = await billingService.getBillById(String(req.params.id), req.user);
    sendSuccess(res, bill);
  } catch (err) {
    next(err);
  }
}

export async function downloadBillPdf(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const bill = await billingService.getBillById(String(req.params.id), req.user);
    const settings = await SettingsModel.findById('default').lean();
    const buffer = await generateBillPdf(bill, settings);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${bill.id}.pdf"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function generateBills(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    if (req.body.async) {
      const job = await billingService.enqueueBillGenerationJob(req.body, req.user);
      sendSuccess(res, { jobId: job.id, status: job.status }, 202);
      return;
    }
    const result = await billingService.generateDraftBills(req.body, req.user);
    sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
}

export async function adjustBill(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const updated = await billingService.adjustDraftBill(
      String(req.params.id),
      req.body.deltaAmount,
      req.body.reason,
      req.user
    );
    sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
}

export async function issueAll(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const result = await billingService.issueAllDrafts(req.body.cycle, req.user);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function voidBill(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const updated = await billingService.voidIssuedBill(
      String(req.params.id),
      req.body.reason,
      req.user
    );
    sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
}

export async function extendDueDate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const updated = await billingService.extendBillDueDate(
      String(req.params.id),
      req.body.newDueDate,
      req.body.reason,
      req.user
    );
    sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
}
