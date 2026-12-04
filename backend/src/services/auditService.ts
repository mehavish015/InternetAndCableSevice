import type { ClientSession } from 'mongoose';
import type { AuditEntityType } from '../constants/enums.js';
import { AnalyticsEventModel } from '../models/AnalyticsEvent.js';
import { AuditEntryModel, type AuditEntryDoc } from '../models/AuditEntry.js';
import { nextSequence } from '../models/Counter.js';
import { formatISTTimestamp } from '../utils/istDate.js';

export interface AuditActor {
  id?: string;
  name: string;
  roleLabel: string;
}

export interface RecordAuditInput {
  actor: AuditActor;
  action: string;
  entityType: AuditEntityType;
  entityId: string;
  summary: string;
  reason?: string;
  changes?: Record<string, { old: unknown; new: unknown }>;
  session?: ClientSession;
}

export async function recordAudit(input: RecordAuditInput): Promise<AuditEntryDoc> {
  const seq = await nextSequence('audit', input.session, 1);
  const id = `AUD-${String(seq).padStart(3, '0')}`;
  const doc: AuditEntryDoc = {
    id,
    timestamp: formatISTTimestamp(new Date()),
    createdAtMs: Date.now(),
    user: input.actor.name,
    userId: input.actor.id,
    userRole: input.actor.roleLabel,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    summary: input.summary,
    reason: input.reason,
    changes: input.changes,
  };

  await AuditEntryModel.create([doc], input.session ? { session: input.session } : undefined);
  return doc;
}

export async function recordAnalyticsEvent(
  eventName: string,
  properties: Record<string, unknown>,
  actor?: { id?: string; role?: string }
): Promise<void> {
  try {
    await AnalyticsEventModel.create({
      eventName,
      userId: actor?.id,
      role: actor?.role,
      properties,
      occurredAt: new Date(),
    });
  } catch {
    // Non-blocking instrumentation
  }
}

export interface AuditQueryFilters {
  user?: string;
  entityType?: string;
  action?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export async function queryAuditEntries(filters: AuditQueryFilters) {
  const query: Record<string, unknown> = {};
  if (filters.user && filters.user !== 'all') {
    query.user = filters.user;
  }
  if (filters.entityType && filters.entityType !== 'all') {
    query.entityType = filters.entityType;
  }
  if (filters.action) {
    query.action = { $regex: filters.action, $options: 'i' };
  }
  if (filters.search) {
    const regex = { $regex: filters.search.trim(), $options: 'i' };
    query.$or = [
      { action: regex },
      { entityId: regex },
      { summary: regex },
      { reason: regex },
      { user: regex },
    ];
  }

  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(200, Math.max(1, filters.limit ?? 50));
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    AuditEntryModel.find(query).sort({ createdAtMs: -1 }).skip(skip).limit(limit).lean(),
    AuditEntryModel.countDocuments(query),
  ]);

  return { items, total, page, limit };
}
