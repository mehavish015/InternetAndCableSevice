import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { sanitizeUser } from '../middlewares/auth.js';
import { RefreshSessionModel } from '../models/RefreshSession.js';
import { UserModel, type UserDoc } from '../models/User.js';
import { Errors } from '../utils/errors.js';
import { recordAnalyticsEvent, recordAudit } from './auditService.js';

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function signAccessToken(user: UserDoc, sessionId: string): string {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      tv: user.tokenVersion,
      sid: sessionId,
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_TTL as jwt.SignOptions['expiresIn'] }
  );
}

async function createSessionTokens(
  user: UserDoc,
  meta?: { ip?: string; userAgent?: string }
): Promise<{ accessToken: string; refreshToken: string; expiresAt: number }> {
  const tokenId = `ses_${crypto.randomUUID()}`;
  const rawSecret = crypto.randomBytes(40).toString('hex');
  const refreshToken = `${tokenId}.${rawSecret}`;
  const inactivityMs = env.SESSION_INACTIVITY_HOURS * 60 * 60 * 1000;
  const expiresAtDate = new Date(Date.now() + inactivityMs);

  await RefreshSessionModel.create({
    tokenId,
    userId: user.id,
    tokenHash: hashToken(rawSecret),
    lastActivityAt: new Date(),
    expiresAt: expiresAtDate,
    revokedAt: null,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  const accessToken = signAccessToken(user, tokenId);
  return {
    accessToken,
    refreshToken,
    expiresAt: expiresAtDate.getTime(),
  };
}

export async function loginUser(
  identifier: string,
  password: string,
  meta?: { ip?: string; userAgent?: string }
) {
  const clean = identifier.trim().toLowerCase();
  const digits = clean.replace(/\D/g, '');

  const user = await UserModel.findOne({
    $or: [
      { email: clean },
      { phone: clean },
      ...(digits.length === 10 ? [{ phone: digits }] : []),
    ],
  });

  if (!user || !user.active || !user.hasLogin) {
    throw Errors.unauthorized('Invalid login details');
  }

  if (user.lockedUntil && Date.now() < user.lockedUntil) {
    const minsLeft = Math.ceil((user.lockedUntil - Date.now()) / 60000);
    throw Errors.accountLocked(
      `Account temporarily locked after 5 failed attempts. Try again in ${minsLeft} min or contact Admin.`
    );
  }

  const passwordValid = await bcrypt.compare(password, user.passwordHash);
  if (!passwordValid) {
    const attempts = user.failedAttempts + 1;
    const lockedUntil = attempts >= 5 ? Date.now() + 15 * 60 * 1000 : null;
    await UserModel.updateOne(
      { id: user.id },
      { $set: { failedAttempts: attempts, lockedUntil } }
    );

    if (lockedUntil) {
      await recordAudit({
        actor: { id: user.id, name: user.name, roleLabel: user.roleLabel },
        action: 'Account Locked',
        entityType: 'User',
        entityId: user.id,
        summary: `${user.name} locked for 15 mins after 5 failed logins (IP: ${meta?.ip || 'unknown'})`,
      });
      throw Errors.accountLocked(
        'Account locked for 15 minutes after 5 failed login attempts.'
      );
    }

    throw Errors.unauthorized('Invalid login details');
  }

  if (user.failedAttempts > 0 || user.lockedUntil !== null) {
    await UserModel.updateOne(
      { id: user.id },
      { $set: { failedAttempts: 0, lockedUntil: null } }
    );
    user.failedAttempts = 0;
    user.lockedUntil = null;
  }

  const tokens = await createSessionTokens(user, meta);

  await recordAudit({
    actor: { id: user.id, name: user.name, roleLabel: user.roleLabel },
    action: 'User Login',
    entityType: 'User',
    entityId: user.id,
    summary: `${user.name} signed in (${user.roleLabel})`,
  });

  await recordAnalyticsEvent(
    'user_login',
    { role: user.role, ip: meta?.ip },
    { id: user.id, role: user.role }
  );

  return {
    ...tokens,
    user: sanitizeUser(user),
  };
}

export async function refreshAuthSession(
  rawRefreshToken: string,
  meta?: { ip?: string; userAgent?: string }
) {
  const parts = rawRefreshToken.split('.');
  if (parts.length !== 2) {
    throw Errors.unauthorized('Invalid refresh token');
  }
  const [tokenId, secret] = parts;
  const session = await RefreshSessionModel.findOne({ tokenId });

  if (!session || session.revokedAt) {
    throw Errors.unauthorized('Session expired or revoked');
  }

  if (session.tokenHash !== hashToken(secret)) {
    await RefreshSessionModel.updateOne({ tokenId }, { $set: { revokedAt: new Date() } });
    throw Errors.unauthorized('Invalid refresh token');
  }

  const inactivityMs = env.SESSION_INACTIVITY_HOURS * 60 * 60 * 1000;
  if (Date.now() - session.lastActivityAt.getTime() > inactivityMs) {
    await RefreshSessionModel.updateOne({ tokenId }, { $set: { revokedAt: new Date() } });
    throw Errors.unauthorized('Session expired after inactivity');
  }

  const user = await UserModel.findOne({ id: session.userId });
  if (!user || !user.active || !user.hasLogin) {
    throw Errors.unauthorized('Account inactive');
  }

  // Rotate refresh secret inside same session ID
  const newSecret = crypto.randomBytes(40).toString('hex');
  const nextExpires = new Date(Date.now() + inactivityMs);
  await RefreshSessionModel.updateOne(
    { tokenId },
    {
      $set: {
        tokenHash: hashToken(newSecret),
        lastActivityAt: new Date(),
        expiresAt: nextExpires,
        ip: meta?.ip ?? session.ip,
        userAgent: meta?.userAgent ?? session.userAgent,
      },
    }
  );

  return {
    accessToken: signAccessToken(user, tokenId),
    refreshToken: `${tokenId}.${newSecret}`,
    expiresAt: nextExpires.getTime(),
    user: sanitizeUser(user),
  };
}

export async function logoutSession(sessionId?: string): Promise<void> {
  if (!sessionId) return;
  await RefreshSessionModel.updateOne({ tokenId: sessionId }, { $set: { revokedAt: new Date() } });
}

export async function changeOwnPassword(
  userId: string,
  newPassword: string,
  currentPassword?: string
) {
  const user = await UserModel.findOne({ id: userId });
  if (!user || !user.active) {
    throw Errors.unauthorized('User not found or inactive');
  }

  if (!user.mustChangePassword) {
    if (!currentPassword) {
      throw Errors.validation('Current password is required', [
        { field: 'currentPassword', message: 'Current password is required' },
      ]);
    }
    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      throw Errors.unauthorized('Current password is incorrect');
    }
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  user.passwordHash = passwordHash;
  user.mustChangePassword = false;
  await user.save();

  await recordAudit({
    actor: { id: user.id, name: user.name, roleLabel: user.roleLabel },
    action: 'Password Changed',
    entityType: 'User',
    entityId: user.id,
    summary: `${user.name} updated their password`,
  });

  return sanitizeUser(user);
}
