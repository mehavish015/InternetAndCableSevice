import type { NextFunction, Request, Response } from 'express';
import { CustomerModel } from '../models/Customer.js';
import * as staffService from '../services/staffService.js';
import { Errors } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export async function listStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const items = await staffService.listStaffUsers(req.query as { role?: string; active?: string });
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
}

export async function createStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const result = await staffService.createStaffUser(req.body, req.user);
    sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const result = await staffService.resetStaffPassword(String(req.params.id), req.user);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function toggleActive(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const updated = await staffService.toggleStaffActive(String(req.params.id), req.user);
    sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
}

export async function unlock(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const updated = await staffService.unlockStaffUser(String(req.params.id), req.user);
    sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
}

export async function issueCustomerPortal(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const customer = await CustomerModel.findOne({ id: String(req.params.customerId) }).lean();
    if (!customer) throw Errors.notFound('Customer not found.');
    const result = await staffService.issueCustomerPortalCredentials(
      customer.id,
      customer.name,
      customer.phone,
      customer.email,
      req.user
    );
    sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
}
