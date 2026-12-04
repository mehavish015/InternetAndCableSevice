import type { NextFunction, Request, Response } from 'express';
import * as complaintService from '../services/complaintService.js';
import { Errors } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export async function listComplaints(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const result = await complaintService.listComplaints(
      req.query as unknown as Parameters<typeof complaintService.listComplaints>[0],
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

export async function getComplaint(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const ticket = await complaintService.getComplaintById(String(req.params.id), req.user);
    sendSuccess(res, ticket);
  } catch (err) {
    next(err);
  }
}

export async function createComplaint(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const ticket = await complaintService.createComplaint(req.body, req.user);
    sendSuccess(res, ticket, 201);
  } catch (err) {
    next(err);
  }
}

export async function assignComplaint(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const ticket = await complaintService.assignComplaint(
      String(req.params.id),
      req.body.techId,
      req.user
    );
    sendSuccess(res, ticket);
  } catch (err) {
    next(err);
  }
}

export async function updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const ticket = await complaintService.updateComplaintStatus(
      String(req.params.id),
      req.body.status,
      req.body.note,
      req.body.rating,
      req.user
    );
    sendSuccess(res, ticket);
  } catch (err) {
    next(err);
  }
}

export async function listServiceRequests(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const items = await complaintService.listServiceRequests(req.user);
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
}

export async function createServiceRequest(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const created = await complaintService.createServiceRequest(req.body, req.user);
    sendSuccess(res, created, 201);
  } catch (err) {
    next(err);
  }
}

export async function decideServiceRequest(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const updated = await complaintService.decideServiceRequest(
      String(req.params.id),
      req.body.status,
      req.body.decisionReason,
      req.body.convertToCustomer,
      req.user
    );
    sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
}
