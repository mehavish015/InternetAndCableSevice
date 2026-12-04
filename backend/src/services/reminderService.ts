import type { ReminderTemplateName } from '../constants/enums.js';
import type { AuthenticatedUser } from '../middlewares/auth.js';
import { BillModel } from '../models/Bill.js';
import { nextSequence } from '../models/Counter.js';
import { CustomerModel } from '../models/Customer.js';
import { ReminderLogModel, type ReminderLogDoc } from '../models/ReminderLog.js';
import { SettingsModel } from '../models/Settings.js';
import { formatISTDate, formatISTTimestamp } from '../utils/istDate.js';
import { recordAnalyticsEvent, recordAudit } from './auditService.js';

export async function listReminderLogs(limit = 100) {
  return ReminderLogModel.find().sort({ createdAt: -1 }).limit(limit).lean();
}

export async function sendDuesReminders(
  customerIds: string[],
  template: ReminderTemplateName,
  channel: 'WhatsApp' | 'SMS' | 'Email',
  actor: AuthenticatedUser
) {
  const [settings, customers, openBills] = await Promise.all([
    SettingsModel.findById('default').lean(),
    CustomerModel.find({ id: { $in: customerIds }, status: { $ne: 'Archived' } }).lean(),
    BillModel.find({
      customerId: { $in: customerIds },
      status: { $in: ['Issued', 'Partially Paid'] },
    }).lean(),
  ]);

  const templates = settings?.reminderTemplates || {
    beforeDue:
      'Namaste {{name}}, your New Amar Cable & Internet bill of Rs. {{amount}} is due on {{dueDate}}. Pay via UPI: {{upiId}}.',
    onDue:
      'Reminder: Today is the due date ({{dueDate}}) for your New Amar Cable & Internet bill of Rs. {{amount}}. UPI: {{upiId}}.',
    overdue:
      'Namaste {{name}}, your New Amar Cable & Internet outstanding balance of Rs. {{amount}} is overdue. Please pay via UPI ({{upiId}}) or cash.',
  };

  const tplRaw =
    template === 'Before Due'
      ? templates.beforeDue
      : template === 'On Due Date'
        ? templates.onDue
        : templates.overdue;

  const upiId = settings?.upiId || '';
  const nowStr = formatISTTimestamp(new Date());
  const createdLogs: ReminderLogDoc[] = [];

  for (const cust of customers) {
    const custBills = openBills.filter((b) => b.customerId === cust.id);
    const amt = custBills.reduce((s, b) => s + Math.max(0, b.planAmount - b.paidAmount), 0);
    if (amt <= 0) continue;

    const dueDate = custBills[0]?.dueDate || formatISTDate(new Date());
    const messagePreview = tplRaw
      .replaceAll('{{name}}', cust.name)
      .replaceAll('{{amount}}', amt.toLocaleString('en-IN'))
      .replaceAll('{{dueDate}}', dueDate)
      .replaceAll('{{upiId}}', upiId);

    const seq = await nextSequence('reminder', undefined, 10);
    const logDoc: ReminderLogDoc = {
      id: `REM-${String(seq).padStart(4, '0')}`,
      customerId: cust.id,
      customerName: cust.name,
      phone: cust.phone,
      amount: amt,
      template,
      channel,
      status: 'Sent',
      sentBy: actor.name,
      sentAt: nowStr,
      messagePreview,
    };

    await ReminderLogModel.create(logDoc);
    createdLogs.push(logDoc);
  }

  if (createdLogs.length > 0) {
    await recordAudit({
      actor,
      action: 'Reminders Sent',
      entityType: 'Reminder',
      entityId: template,
      summary: `Sent ${createdLogs.length} ${channel} reminder(s) using "${template}"`,
    });
    await recordAnalyticsEvent(
      'reminder_sent',
      { template, channel, count: createdLogs.length },
      { id: actor.id, role: actor.role }
    );
  }

  return {
    sentCount: createdLogs.length,
    logs: createdLogs,
  };
}
