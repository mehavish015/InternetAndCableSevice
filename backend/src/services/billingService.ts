import mongoose from 'mongoose';
import type { AuthenticatedUser } from '../middlewares/auth.js';
import { BillModel, type BillDoc, type BillLineItem } from '../models/Bill.js';
import { nextSequence } from '../models/Counter.js';
import { CustomerModel } from '../models/Customer.js';
import { JobModel } from '../models/Job.js';
import { SettingsModel } from '../models/Settings.js';
import { Errors } from '../utils/errors.js';
import {
  formatISTDate,
  isPastISTDate,
  parseCycleMonthYear,
  parseDDMMYYYY,
} from '../utils/istDate.js';
import { recordAnalyticsEvent, recordAudit } from './auditService.js';

export async function listBills(
  filters: {
    cycle?: string;
    status?: string;
    customerId?: string;
    area?: string;
    page: number;
    limit: number;
  },
  actor: AuthenticatedUser
) {
  const query: Record<string, unknown> = {};

  if (actor.role === 'customer') {
    query.customerId = actor.customerId || '__none__';
  } else if (actor.role === 'collector' && actor.assignedAreas.length > 0) {
    query.areaName = { $in: actor.assignedAreas };
  }

  if (filters.cycle && filters.cycle !== 'all') query.cycle = filters.cycle;
  if (filters.status && filters.status !== 'all') query.status = filters.status;
  if (filters.customerId && actor.role !== 'customer') query.customerId = filters.customerId;
  if (filters.area && filters.area !== 'all' && actor.role === 'admin') {
    query.areaName = filters.area;
  }

  const skip = (filters.page - 1) * filters.limit;
  const [items, total] = await Promise.all([
    BillModel.find(query).sort({ id: -1 }).skip(skip).limit(filters.limit).lean(),
    BillModel.countDocuments(query),
  ]);

  const enriched = items.map((b) => ({
    ...b,
    isOverdue: (b.status === 'Issued' || b.status === 'Partially Paid') && b.daysPastDue > 0,
  }));

  return { items: enriched, total, page: filters.page, limit: filters.limit };
}

export async function getBillById(billId: string, actor: AuthenticatedUser) {
  const bill = await BillModel.findOne({ id: billId }).lean();
  if (!bill) throw Errors.notFound('Bill not found.');

  if (actor.role === 'customer' && bill.customerId !== actor.customerId) {
    throw Errors.notFound('Bill not found.');
  }
  if (
    actor.role === 'collector' &&
    actor.assignedAreas.length > 0 &&
    !actor.assignedAreas.includes(bill.areaName)
  ) {
    throw Errors.forbidden('Bill is outside your assigned collection areas.');
  }

  return {
    ...bill,
    isOverdue: (bill.status === 'Issued' || bill.status === 'Partially Paid') && bill.daysPastDue > 0,
  };
}

export async function generateDraftBills(
  input: { cycle: string; dueDay?: number; dueDate?: string },
  actor: { id?: string; name: string; role: string; roleLabel: string }
) {
  const settings = await SettingsModel.findById('default').lean();
  const billPrefix = settings?.billPrefix || 'INV-2026-';
  const dueDay = input.dueDay ?? settings?.defaultDueDay ?? 10;

  let issueDate = formatISTDate(new Date());
  let dueDate: string;

  if (input.dueDate) {
    if (!parseDDMMYYYY(input.dueDate)) {
      throw Errors.validation('dueDate must be in DD/MM/YYYY format.');
    }
    if (isPastISTDate(input.dueDate)) {
      throw Errors.validation('Due date cannot be in the past at bill generation.');
    }
    dueDate = input.dueDate;
  } else {
    const parsedCycle = parseCycleMonthYear(input.cycle);
    if (parsedCycle) {
      const mm = String(parsedCycle.monthIndex + 1).padStart(2, '0');
      const dd = String(Math.min(28, Math.max(1, dueDay))).padStart(2, '0');
      issueDate = `01/${mm}/${parsedCycle.year}`;
      dueDate = `${dd}/${mm}/${parsedCycle.year}`;
    } else {
      const today = new Date();
      const mm = String(today.getMonth() + 1).padStart(2, '0');
      const yyyy = today.getFullYear();
      dueDate = `${String(Math.min(28, Math.max(1, dueDay))).padStart(2, '0')}/${mm}/${yyyy}`;
    }
  }

  const dueDateObj = parseDDMMYYYY(dueDate) || new Date();

  const customers = await CustomerModel.find({}).lean();
  let generated = 0;
  let existing = 0;
  let skipped = 0;
  const skippedDetails: Array<{ customerId: string; reason: string }> = [];
  const failed: Array<{ customerId: string; reason: string }> = [];
  const createdBills: BillDoc[] = [];

  for (const c of customers) {
    if (c.status === 'Archived') {
      skipped += 1;
      skippedDetails.push({ customerId: c.id, reason: 'Customer archived' });
      continue;
    }

    const activeConns = c.connections.filter((conn) => conn.status === 'Active');
    if (activeConns.length === 0) {
      skipped += 1;
      skippedDetails.push({ customerId: c.id, reason: 'No Active connection' });
      continue;
    }

    const existingBill = await BillModel.findOne({
      customerId: c.id,
      cycle: input.cycle,
      status: { $ne: 'Void' },
    }).lean();

    if (existingBill) {
      existing += 1;
      continue;
    }

    try {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const freshCustomer = await CustomerModel.findOne({ id: c.id }).session(session);
          if (!freshCustomer) return;

          const breakdown: BillLineItem[] = activeConns.map((conn) => ({
            label: conn.planName,
            amount: conn.price,
            connectionId: conn.id,
          }));
          const rawTotal = breakdown.reduce((s, item) => s + item.amount, 0);
          const creditApplied = Math.min(rawTotal, freshCustomer.creditBalance || 0);
          if (creditApplied > 0) {
            breakdown.push({
              label: 'Advance Credit Applied',
              amount: -creditApplied,
              isAdjustment: true,
            });
            freshCustomer.creditBalance = Math.max(0, freshCustomer.creditBalance - creditApplied);
            await freshCustomer.save({ session });
          }

          const planAmount = Math.max(0, rawTotal - creditApplied);

          const openPriorBills = await BillModel.find({
            customerId: c.id,
            status: { $in: ['Issued', 'Partially Paid'] },
          })
            .session(session)
            .lean();
          const carriedForward = openPriorBills.reduce(
            (s, b) => s + Math.max(0, b.planAmount - b.paidAmount),
            0
          );

          const seq = await nextSequence('bill', session, 1406);
          const billDoc: BillDoc = {
            id: `${billPrefix}${seq}`,
            customerId: c.id,
            customerName: c.name,
            areaName: c.areaName,
            cycle: input.cycle,
            issueDate,
            dueDate,
            dueDateObj,
            servicesSummary: activeConns.map((conn) => conn.planName).join(' + '),
            breakdown,
            planAmount,
            carriedForward,
            paidAmount: 0,
            status: planAmount === 0 ? 'Paid' : 'Draft',
            daysPastDue: 0,
          };

          await BillModel.create([billDoc], { session });
          createdBills.push(billDoc);
        });
      } finally {
        await session.endSession();
      }
      generated += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      // Duplicate key indicates concurrent/retry run
      if (msg.includes('E11000')) {
        existing += 1;
      } else {
        failed.push({ customerId: c.id, reason: msg });
      }
    }
  }

  if (generated > 0) {
    await recordAudit({
      actor,
      action: 'Draft Bills Generated',
      entityType: 'Bill',
      entityId: input.cycle,
      summary: `${input.cycle}: ${generated} generated, ${existing} already existed, ${skipped} skipped`,
    });
    await recordAnalyticsEvent(
      'bills_generated',
      { cycle: input.cycle, generated, existing, skipped, failedCount: failed.length },
      { id: actor.id, role: actor.role }
    );
  }

  return {
    cycle: input.cycle,
    generated,
    existing,
    skipped,
    failedCount: failed.length,
    skippedDetails,
    failed,
    bills: createdBills,
  };
}

export async function enqueueBillGenerationJob(
  input: { cycle: string; dueDay?: number; dueDate?: string },
  actor: AuthenticatedUser
) {
  const seq = await nextSequence('job', undefined, 1);
  const jobId = `JOB-${String(seq).padStart(6, '0')}`;
  const job = await JobModel.create({
    id: jobId,
    type: 'BILL_GENERATION',
    payload: { ...input, actor: { id: actor.id, name: actor.name, role: actor.role, roleLabel: actor.roleLabel } },
    status: 'pending',
    attempts: 0,
    maxAttempts: 3,
    nextRunAt: new Date(),
    createdBy: actor.name,
  });
  return job.toObject();
}

export async function adjustDraftBill(
  billId: string,
  deltaAmount: number,
  reason: string,
  actor: AuthenticatedUser
) {
  const bill = await BillModel.findOne({ id: billId });
  if (!bill) throw Errors.notFound('Bill not found.');
  if (bill.status !== 'Draft') {
    throw Errors.conflict('Only Draft bills can be adjusted. Issued bills can only be voided.');
  }

  const oldAmount = bill.planAmount;
  bill.planAmount = Math.max(0, oldAmount + deltaAmount);
  bill.breakdown.push({
    label: `Adjustment (${reason.trim()})`,
    amount: deltaAmount,
    isAdjustment: true,
    reason: reason.trim(),
  });
  await bill.save();

  await recordAudit({
    actor,
    action: 'Draft Bill Adjusted',
    entityType: 'Bill',
    entityId: billId,
    summary: `Adjusted ${billId} by Rs. ${deltaAmount} (Rs. ${oldAmount} → Rs. ${bill.planAmount})`,
    reason: reason.trim(),
    changes: { planAmount: { old: oldAmount, new: bill.planAmount } },
  });

  return bill.toObject();
}

export async function issueAllDrafts(cycle: string, actor: AuthenticatedUser) {
  const drafts = await BillModel.find({ cycle, status: 'Draft' }, { id: 1, planAmount: 1 }).lean();
  if (drafts.length === 0) {
    return { cycle, issuedCount: 0, totalAmount: 0 };
  }

  const result = await BillModel.updateMany(
    { cycle, status: 'Draft' },
    { $set: { status: 'Issued' } }
  );

  const totalAmount = drafts.reduce((s, d) => s + d.planAmount, 0);

  await recordAudit({
    actor,
    action: 'Bills Issued',
    entityType: 'Bill',
    entityId: cycle,
    summary: `Issued ${result.modifiedCount} draft bills for ${cycle} (Rs. ${totalAmount})`,
  });

  await recordAnalyticsEvent(
    'bills_issued',
    { cycle, count: result.modifiedCount, totalAmount },
    { id: actor.id, role: actor.role }
  );

  return { cycle, issuedCount: result.modifiedCount, totalAmount };
}

export async function voidIssuedBill(billId: string, reason: string, actor: AuthenticatedUser) {
  const bill = await BillModel.findOne({ id: billId });
  if (!bill) throw Errors.notFound('Bill not found.');
  if (bill.status === 'Void') throw Errors.conflict('Bill is already voided.');
  if (bill.paidAmount > 0) {
    throw Errors.conflict('Cannot void a bill with allocated payments. Reverse those payments first.');
  }

  bill.status = 'Void';
  bill.voidReason = reason.trim();
  await bill.save();

  await recordAudit({
    actor,
    action: 'Bill Voided',
    entityType: 'Bill',
    entityId: billId,
    summary: `Voided ${billId} (${bill.customerName})`,
    reason: reason.trim(),
  });

  await recordAnalyticsEvent(
    'bill_voided',
    { billId, reason: reason.trim() },
    { id: actor.id, role: actor.role }
  );

  return bill.toObject();
}

export async function extendBillDueDate(
  billId: string,
  newDueDate: string,
  reason: string,
  actor: AuthenticatedUser
) {
  const bill = await BillModel.findOne({ id: billId });
  if (!bill) throw Errors.notFound('Bill not found.');
  if (bill.status === 'Void' || bill.status === 'Paid') {
    throw Errors.conflict(`Cannot extend due date on a ${bill.status} bill.`);
  }

  const dueDateObj = parseDDMMYYYY(newDueDate);
  if (!dueDateObj) throw Errors.validation('newDueDate must be DD/MM/YYYY.');

  const oldDueDate = bill.dueDate;
  bill.dueDate = newDueDate;
  bill.dueDateObj = dueDateObj;
  bill.daysPastDue = 0;
  bill.dueExtensionReason = reason.trim();
  await bill.save();

  await recordAudit({
    actor,
    action: 'Due Date Extended',
    entityType: 'Bill',
    entityId: billId,
    summary: `Extended due date on ${billId} from ${oldDueDate} to ${newDueDate}`,
    reason: reason.trim(),
  });

  return bill.toObject();
}
