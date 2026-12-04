import type { NextFunction, Request, Response } from 'express';
import * as customerService from '../services/customerService.js';
import { Errors } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export async function listCustomers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const result = await customerService.listCustomers(
      req.query as unknown as Parameters<typeof customerService.listCustomers>[0],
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

export async function getCustomer360(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const data = await customerService.getCustomer360(String(req.params.id), req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function createCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const created = await customerService.createCustomer(req.body, req.user);
    sendSuccess(res, created, 201);
  } catch (err) {
    next(err);
  }
}

export async function updateCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const updated = await customerService.updateCustomer(String(req.params.id), req.body, req.user);
    sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
}

export async function archiveCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const archived = await customerService.archiveCustomer(
      String(req.params.id),
      req.body.reason,
      req.body.confirmWithDues,
      req.user
    );
    sendSuccess(res, archived);
  } catch (err) {
    next(err);
  }
}

export async function restoreCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const restored = await customerService.restoreCustomer(String(req.params.id), req.user);
    sendSuccess(res, restored);
  } catch (err) {
    next(err);
  }
}

export async function addNote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const note = await customerService.addCustomerNote(String(req.params.id), req.body.text, req.user);
    sendSuccess(res, note, 201);
  } catch (err) {
    next(err);
  }
}

export async function addConnection(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const conn = await customerService.addConnection(String(req.params.id), req.body, req.user);
    sendSuccess(res, conn, 201);
  } catch (err) {
    next(err);
  }
}

export async function updateConnectionStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const conn = await customerService.updateConnectionStatus(
      String(req.params.id),
      String(req.params.connId),
      req.body.status,
      req.body.reason,
      req.user
    );
    sendSuccess(res, conn);
  } catch (err) {
    next(err);
  }
}

export async function changeConnectionPlan(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const conn = await customerService.changeConnectionPlan(
      String(req.params.id),
      String(req.params.connId),
      req.body.planId,
      req.user
    );
    sendSuccess(res, conn);
  } catch (err) {
    next(err);
  }
}

export async function updateDebChannels(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const conn = await customerService.updateDebChannels(
      String(req.params.id),
      String(req.params.connId),
      req.body.channelIds,
      req.user
    );
    sendSuccess(res, conn);
  } catch (err) {
    next(err);
  }
}
