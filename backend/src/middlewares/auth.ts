import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { UserRole } from '../constants/enums.js';
import { RefreshSessionModel } from '../models/RefreshSession.js';
import { UserModel, type UserDoc } from '../models/User.js';
import { recordAnalyticsEvent, recordAudit } from '../services/auditService.js';
import { Errors } from '../utils/errors.js';

export interface AuthenticatedUser {
  id: string;
  name: string;
  role: UserRole;
  roleLabel: string;
  phone: string;
  email: string;
  active: boolean;
  mustChangePassword: boolean;
  assignedAreas: string[];
  customerId?: string;
  sessionId?: string;
}

interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  tv: number;
  sid?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function sanitizeUser(user: UserDoc): Omit<UserDoc, 'passwordHash' | 'tokenVersion'> {
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    roleLabel: user.roleLabel,
    phone: user.phone,
    email: user.email,
    active: user.active,
    mustChangePassword: user.mustChangePassword,
    failedAttempts: user.failedAttempts,
    lockedUntil: user.lockedUntil,
    assignedAreas: user.assignedAreas || [],
    customerId: user.customerId,
    hasLogin: user.hasLogin,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function authenticate(opts: { allowMustChangePassword?: boolean } = {}) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const authHeader = req.header('authorization');
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        next(Errors.unauthorized('Authentication token missing.'));
        return;
      }

      const token = authHeader.slice(7).trim();
      let payload: AccessTokenPayload;
      try {
        payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
      } catch {
        next(Errors.unauthorized('Session expired or invalid. Please sign in again.'));
        return;
      }

      const user = await UserModel.findOne({ id: payload.sub }).lean();
      if (!user || !user.active || !user.hasLogin) {
        next(Errors.unauthorized('Account is inactive or unavailable.'));
        return;
      }

      if (payload.tv !== user.tokenVersion) {
        next(Errors.unauthorized('Session invalidated. Please sign in again.'));
        return;
      }

      if (payload.sid) {
        const session = await RefreshSessionModel.findOne({ tokenId: payload.sid }).lean();
        if (!session || session.revokedAt) {
          next(Errors.unauthorized('Session has been signed out or revoked.'));
          return;
        }
        const inactivityMs = env.SESSION_INACTIVITY_HOURS * 60 * 60 * 1000;
        if (Date.now() - new Date(session.lastActivityAt).getTime() > inactivityMs) {
          next(Errors.unauthorized('Session expired after inactivity.'));
          return;
        }
        // Slide inactivity window
        await RefreshSessionModel.updateOne(
          { tokenId: payload.sid },
          { $set: { lastActivityAt: new Date(), expiresAt: new Date(Date.now() + inactivityMs) } }
        );
      }

      if (user.mustChangePassword && !opts.allowMustChangePassword) {
        next(Errors.passwordChangeRequired('You must change your temporary password first.'));
        return;
      }

      req.user = {
        id: user.id,
        name: user.name,
        role: user.role,
        roleLabel: user.roleLabel,
        phone: user.phone,
        email: user.email,
        active: user.active,
        mustChangePassword: user.mustChangePassword,
        assignedAreas: user.assignedAreas || [],
        customerId: user.customerId,
        sessionId: payload.sid,
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireRole(...allowedRoles: UserRole[]) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      next(Errors.unauthorized());
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      await recordAudit({
        actor: req.user,
        action: 'Access Denied',
        entityType: 'System',
        entityId: req.originalUrl,
        summary: `${req.user.name} (${req.user.role}) denied ${req.method} ${req.originalUrl}`,
      });
      await recordAnalyticsEvent(
        'access_denied',
        { route: req.originalUrl, method: req.method },
        { id: req.user.id, role: req.user.role }
      );
      next(Errors.forbidden('You do not have access to this resource.'));
      return;
    }

    next();
  };
}
