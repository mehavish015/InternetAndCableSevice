import type { NextFunction, Request, Response } from 'express';
import * as areaService from '../services/areaService.js';
import * as planService from '../services/planService.js';
import { Errors } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export async function listAreas(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const areas = await areaService.listAreasWithAggregates(req.user);
    sendSuccess(res, areas);
  } catch (err) {
    next(err);
  }
}

export async function createArea(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const area = await areaService.createArea(req.body.name, req.user);
    sendSuccess(res, area, 201);
  } catch (err) {
    next(err);
  }
}

export async function renameArea(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const area = await areaService.renameArea(String(req.params.id), req.body.name, req.user);
    sendSuccess(res, area);
  } catch (err) {
    next(err);
  }
}

export async function deleteArea(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const result = await areaService.deleteArea(String(req.params.id), req.user);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function listPlans(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const plans = await planService.listPlans(req.query as { type?: string; active?: string });
    sendSuccess(res, plans);
  } catch (err) {
    next(err);
  }
}

export async function listDebChannels(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const channels = await planService.listDebChannels();
    sendSuccess(res, channels);
  } catch (err) {
    next(err);
  }
}

export async function createPlan(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const plan = await planService.createPlan(req.body, req.user);
    sendSuccess(res, plan, 201);
  } catch (err) {
    next(err);
  }
}

export async function updatePlanPrice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const plan = await planService.updatePlanPrice(String(req.params.id), req.body.price, req.user);
    sendSuccess(res, plan);
  } catch (err) {
    next(err);
  }
}

export async function togglePlanActive(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const plan = await planService.togglePlanActive(String(req.params.id), req.user);
    sendSuccess(res, plan);
  } catch (err) {
    next(err);
  }
}
