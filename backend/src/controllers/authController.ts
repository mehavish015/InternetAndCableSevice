import type { NextFunction, Request, Response } from 'express';
import { UserModel } from '../models/User.js';
import { sanitizeUser } from '../middlewares/auth.js';
import * as authService from '../services/authService.js';
import { Errors } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await authService.loginUser(req.body.identifier, req.body.password, {
      ip: req.ip,
      userAgent: req.header('user-agent'),
    });
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await authService.refreshAuthSession(req.body.refreshToken, {
      ip: req.ip,
      userAgent: req.header('user-agent'),
    });
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await authService.logoutSession(req.user?.sessionId);
    sendSuccess(res, { loggedOut: true });
  } catch (err) {
    next(err);
  }
}

export async function me(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw Errors.unauthorized();
    }
    const user = await UserModel.findOne({ id: req.user.id }).lean();
    if (!user) throw Errors.unauthorized();
    sendSuccess(res, { user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw Errors.unauthorized();
    const updated = await authService.changeOwnPassword(
      req.user.id,
      req.body.newPassword,
      req.body.currentPassword
    );
    sendSuccess(res, { user: updated });
  } catch (err) {
    next(err);
  }
}
