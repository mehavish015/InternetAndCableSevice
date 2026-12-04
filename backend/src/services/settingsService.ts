import type { AuthenticatedUser } from '../middlewares/auth.js';
import { SettingsModel, type BusinessSettingsDoc } from '../models/Settings.js';
import { queryAuditEntries, recordAudit } from './auditService.js';

export const DEFAULT_SETTINGS: BusinessSettingsDoc = {
  _id: 'default',
  businessName: 'New Amar Cable and Internet Services',
  address: 'Shop 4, Paud Road, Kothrud, Pune 411038',
  contactPhone: '+91 98230 00101',
  billPrefix: 'INV-2026-',
  receiptPrefix: 'RCP-2026-',
  ticketPrefix: 'CMP-',
  defaultDueDay: 10,
  overdueThresholdDays: 30,
  complaintSlaHours: 48,
  upiId: 'newamarcable@upi',
  currentCycle: 'Dec 2026',
  reminderTemplates: {
    beforeDue:
      'Namaste {{name}}, your New Amar Cable & Internet bill of ₹{{amount}} is due on {{dueDate}}. Pay via UPI: {{upiId}}.',
    onDue:
      'Reminder: Today is the due date ({{dueDate}}) for your New Amar Cable & Internet bill of ₹{{amount}}. UPI: {{upiId}}.',
    overdue:
      'Namaste {{name}}, your New Amar Cable & Internet outstanding balance of ₹{{amount}} is overdue. Please pay via UPI ({{upiId}}) or cash to avoid interruption.',
  },
};

export async function getSettings(): Promise<BusinessSettingsDoc> {
  const existing = await SettingsModel.findById('default').lean();
  if (existing) return existing;
  const created = await SettingsModel.create(DEFAULT_SETTINGS);
  return created.toObject();
}

export async function updateSettings(
  patch: Partial<Omit<BusinessSettingsDoc, '_id'>>,
  actor: AuthenticatedUser
): Promise<BusinessSettingsDoc> {
  const current = await getSettings();
  const changes: Record<string, { old: unknown; new: unknown }> = {};

  for (const [k, v] of Object.entries(patch)) {
    if (v !== undefined) {
      const prevVal = (current as unknown as Record<string, unknown>)[k];
      if (JSON.stringify(prevVal) !== JSON.stringify(v)) {
        changes[k] = { old: prevVal, new: v };
      }
    }
  }

  const updated = await SettingsModel.findByIdAndUpdate(
    'default',
    { $set: patch },
    { new: true, upsert: true }
  ).lean();

  await recordAudit({
    actor,
    action: 'Settings Updated',
    entityType: 'Settings',
    entityId: 'BusinessRules',
    summary: 'Updated business rules and billing configuration',
    changes,
  });

  return updated!;
}

export async function exportAuditCsv(filters: {
  user?: string;
  entityType?: string;
  search?: string;
}): Promise<string> {
  const { items } = await queryAuditEntries({ ...filters, page: 1, limit: 10000 });
  const escape = (v: unknown) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const headers = ['Timestamp (IST)', 'User', 'Role', 'Action', 'Entity Type', 'Entity ID', 'Summary', 'Reason'];
  const lines = [
    headers.join(','),
    ...items.map((a) =>
      [a.timestamp, a.user, a.userRole, a.action, a.entityType, a.entityId, a.summary, a.reason || '']
        .map(escape)
        .join(',')
    ),
  ];
  return lines.join('\n');
}
