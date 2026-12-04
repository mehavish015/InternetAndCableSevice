import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { ROLE_LABELS, type UserRole } from '../constants/enums.js';
import { sanitizeUser, type AuthenticatedUser } from '../middlewares/auth.js';
import { ComplaintModel } from '../models/Complaint.js';
import { nextSequence } from '../models/Counter.js';
import { RefreshSessionModel } from '../models/RefreshSession.js';
import { UserModel } from '../models/User.js';
import { Errors } from '../utils/errors.js';
import { recordAudit } from './auditService.js';

function generateTempPassword(): string {
  const num = crypto.randomInt(1000, 9999);
  return `Amar#${num}`;
}

export async function listStaffUsers(filters: { role?: string; active?: string }) {
  const query: Record<string, unknown> = {};
  if (filters.role && filters.role !== 'all') {
    query.role = filters.role;
  } else {
    query.role = { $in: ['admin', 'technician', 'collector'] };
  }
  if (filters.active === 'true') query.active = true;
  if (filters.active === 'false') query.active = false;

  const users = await UserModel.find(query).sort({ id: 1 }).lean();
  return users.map(sanitizeUser);
}

export async function createStaffUser(
  input: {
    name: string;
    role: 'admin' | 'technician' | 'collector';
    phone: string;
    email?: string;
    assignedAreas?: string[];
    hasLogin?: boolean;
  },
  actor: AuthenticatedUser
) {
  const cleanPhone = input.phone.replace(/\D/g, '');
  if (cleanPhone.length !== 10) {
    throw Errors.validation('Staff phone must be a 10-digit mobile number.', [
      { field: 'phone', message: 'Must be a 10-digit mobile number' },
    ]);
  }

  const existingPhone = await UserModel.findOne({ phone: cleanPhone }).lean();
  if (existingPhone) {
    throw Errors.conflict('A staff account with this phone already exists.');
  }

  const cleanEmail = (input.email || '').trim().toLowerCase();
  if (cleanEmail) {
    const existingEmail = await UserModel.findOne({ email: cleanEmail }).lean();
    if (existingEmail) {
      throw Errors.conflict('A staff account with this email already exists.');
    }
  }

  const seq = await nextSequence('user', undefined, 5);
  const id = `USR-${String(seq).padStart(3, '0')}`;
  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, 12);
  const roleLabel = ROLE_LABELS[input.role];

  const created = await UserModel.create({
    id,
    name: input.name.trim(),
    role: input.role,
    roleLabel,
    phone: cleanPhone,
    email: cleanEmail,
    passwordHash,
    active: true,
    mustChangePassword: true,
    failedAttempts: 0,
    lockedUntil: null,
    tokenVersion: 0,
    assignedAreas: input.assignedAreas || [],
    hasLogin: input.hasLogin ?? true,
  });

  await recordAudit({
    actor,
    action: 'Staff Account Created',
    entityType: 'User',
    entityId: id,
    summary: `Created ${created.name} (${roleLabel})`,
  });

  return {
    user: sanitizeUser(created.toObject()),
    tempPassword,
  };
}

export async function resetStaffPassword(targetUserId: string, actor: AuthenticatedUser) {
  const target = await UserModel.findOne({ id: targetUserId });
  if (!target) {
    throw Errors.notFound('Staff user not found.');
  }

  const tempPassword = generateTempPassword();
  target.passwordHash = await bcrypt.hash(tempPassword, 12);
  target.mustChangePassword = true;
  target.failedAttempts = 0;
  target.lockedUntil = null;
  target.tokenVersion += 1; // Invalidates existing access tokens immediately (FR-AUTH-06)
  await target.save();

  await RefreshSessionModel.updateMany(
    { userId: target.id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  await recordAudit({
    actor,
    action: 'Password Reset',
    entityType: 'User',
    entityId: target.id,
    summary: `Temporary password issued for ${target.name}`,
  });

  return { tempPassword, user: sanitizeUser(target.toObject()) };
}

export async function toggleStaffActive(targetUserId: string, actor: AuthenticatedUser) {
  const target = await UserModel.findOne({ id: targetUserId });
  if (!target) {
    throw Errors.notFound('Staff user not found.');
  }

  if (target.id === actor.id) {
    throw Errors.conflict('You cannot deactivate your own active session.');
  }

  if (target.active && target.role === 'technician') {
    const openCount = await ComplaintModel.countDocuments({
      assignedTechId: target.id,
      status: { $in: ['Open', 'Assigned', 'In Progress'] },
    });
    if (openCount > 0) {
      throw Errors.conflict(
        `Reassign ${openCount} open complaint(s) from ${target.name} before deactivating.`
      );
    }
  }

  target.active = !target.active;
  if (!target.active) {
    target.tokenVersion += 1;
    await RefreshSessionModel.updateMany(
      { userId: target.id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }
  await target.save();

  await recordAudit({
    actor,
    action: target.active ? 'Staff Activated' : 'Staff Deactivated',
    entityType: 'User',
    entityId: target.id,
    summary: `${target.name} marked ${target.active ? 'Active' : 'Inactive'}`,
  });

  return sanitizeUser(target.toObject());
}

export async function unlockStaffUser(targetUserId: string, actor: AuthenticatedUser) {
  const target = await UserModel.findOne({ id: targetUserId });
  if (!target) {
    throw Errors.notFound('Staff user not found.');
  }

  target.failedAttempts = 0;
  target.lockedUntil = null;
  await target.save();

  await recordAudit({
    actor,
    action: 'Account Unlocked',
    entityType: 'User',
    entityId: target.id,
    summary: `Admin unlocked ${target.name}`,
  });

  return sanitizeUser(target.toObject());
}

export async function issueCustomerPortalCredentials(
  customerId: string,
  customerName: string,
  phone: string,
  email: string | undefined,
  actor: AuthenticatedUser
) {
  const existing = await UserModel.findOne({ customerId });
  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, 12);

  if (existing) {
    existing.passwordHash = passwordHash;
    existing.mustChangePassword = true;
    existing.active = true;
    existing.tokenVersion += 1;
    await existing.save();
    await recordAudit({
      actor,
      action: 'Portal Credentials Reset',
      entityType: 'User',
      entityId: existing.id,
      summary: `Reset customer portal credentials for ${customerId}`,
    });
    return { user: sanitizeUser(existing.toObject()), tempPassword };
  }

  const existingPhone = await UserModel.findOne({ phone }).lean();
  if (existingPhone) {
    throw Errors.conflict('This phone number is already attached to another login account.');
  }

  const seq = await nextSequence('user', undefined, 5);
  const id = `USR-${String(seq).padStart(3, '0')}`;
  const created = await UserModel.create({
    id,
    name: customerName,
    role: 'customer' as UserRole,
    roleLabel: ROLE_LABELS.customer,
    phone,
    email: email?.toLowerCase() || '',
    passwordHash,
    active: true,
    mustChangePassword: true,
    failedAttempts: 0,
    lockedUntil: null,
    tokenVersion: 0,
    assignedAreas: [],
    customerId,
    hasLogin: true,
  });

  await recordAudit({
    actor,
    action: 'Portal Credentials Issued',
    entityType: 'User',
    entityId: id,
    summary: `Issued customer portal login for ${customerId}`,
  });

  return { user: sanitizeUser(created.toObject()), tempPassword };
}
