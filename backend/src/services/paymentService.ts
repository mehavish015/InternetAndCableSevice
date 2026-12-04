import mongoose from 'mongoose';
import type { PaymentMode } from '../constants/enums.js';
import type { AuthenticatedUser } from '../middlewares/auth.js';
import { BillModel } from '../models/Bill.js';
import { CashHandoverModel } from '../models/CashHandover.js';
import { nextSequence } from '../models/Counter.js';
import { CustomerModel } from '../models/Customer.js';
import { PaymentModel, type PaymentAllocation, type PaymentDoc } from '../models/Payment.js';
import { SettingsModel } from '../models/Settings.js';
import { Errors } from '../utils/errors.js';
import {
  formatISTDate,
  formatISTTimestamp,
  isFutureISTDate,
  parseDDMMYYYY,
} from '../utils/istDate.js';
import { recordAnalyticsEvent, recordAudit } from './auditService.js';

export async function listPayments(
  filters: {
    date?: string;
    mode?: string;
    collectedBy?: string;
    customerId?: string;
    includeReversed?: string;
    page: number;
    limit: number;
  },
  actor: AuthenticatedUser
) {
  const query: Record<string, unknown> = {};

  if (actor.role === 'customer') {
    query.customerId = actor.customerId || '__none__';
  } else if (actor.role === 'collector') {
    query.$or = [{ collectedByUserId: actor.id }, { collectedBy: actor.name }];
  }

  if (filters.date) query.paymentDate = filters.date;
  if (filters.mode && filters.mode !== 'all') query.mode = filters.mode;
  if (filters.collectedBy && actor.role === 'admin') query.collectedBy = filters.collectedBy;
  if (filters.customerId && actor.role !== 'customer') query.customerId = filters.customerId;
  if (filters.includeReversed === 'false') query.reversed = false;

  const skip = (filters.page - 1) * filters.limit;
  const [items, total] = await Promise.all([
    PaymentModel.find(query).sort({ createdAtMs: -1 }).skip(skip).limit(filters.limit).lean(),
    PaymentModel.countDocuments(query),
  ]);

  return { items, total, page: filters.page, limit: filters.limit };
}

export async function getPaymentById(paymentId: string, actor: AuthenticatedUser) {
  const payment = await PaymentModel.findOne({
    $or: [{ id: paymentId }, { receiptNo: paymentId }],
  }).lean();
  if (!payment) throw Errors.notFound('Payment not found.');

  if (actor.role === 'customer' && payment.customerId !== actor.customerId) {
    throw Errors.notFound('Payment not found.');
  }
  if (
    actor.role === 'collector' &&
    payment.collectedByUserId !== actor.id &&
    payment.collectedBy !== actor.name
  ) {
    throw Errors.forbidden('You can only view receipts you collected.');
  }

  return payment;
}

export async function recordPayment(
  input: {
    customerId: string;
    amount: number;
    mode: PaymentMode;
    reference: string;
    collectedBy?: string;
    paymentDate?: string;
    note?: string;
    confirmDuplicate?: boolean;
    idempotencyKey?: string;
  },
  actor: AuthenticatedUser
) {
  if (input.idempotencyKey) {
    const existingIdem = await PaymentModel.findOne({ idempotencyKey: input.idempotencyKey }).lean();
    if (existingIdem) {
      return { payment: existingIdem, idempotentReplay: true };
    }
  }

  const payDate = input.paymentDate?.trim() || formatISTDate(new Date());
  if (!parseDDMMYYYY(payDate)) {
    throw Errors.validation('paymentDate must be in DD/MM/YYYY format.');
  }
  if (isFutureISTDate(payDate)) {
    throw Errors.validation('Payment date cannot be in the future.');
  }

  const customer = await CustomerModel.findOne({ id: input.customerId }).lean();
  if (!customer) throw Errors.notFound('Customer not found.');
  if (customer.status === 'Archived') {
    throw Errors.conflict(
      'Cannot record payment against an archived customer. Restore the customer first.'
    );
  }

  if (
    actor.role === 'collector' &&
    actor.assignedAreas.length > 0 &&
    !actor.assignedAreas.includes(customer.areaName)
  ) {
    throw Errors.forbidden('Customer is outside your assigned collection areas.');
  }

  const collectedBy = actor.role === 'collector' ? actor.name : input.collectedBy?.trim() || actor.name;

  // 2-minute accidental duplicate payment guard (FR-PAY-04)
  if (!input.confirmDuplicate) {
    const twoMinsAgo = Date.now() - 2 * 60 * 1000;
    const recentDup = await PaymentModel.findOne({
      reversed: false,
      customerId: input.customerId,
      amount: input.amount,
      mode: input.mode,
      createdAtMs: { $gte: twoMinsAgo },
    }).lean();

    if (recentDup) {
      throw Errors.duplicateWarning(
        `A ${input.mode} payment of Rs. ${input.amount.toLocaleString('en-IN')} for ${customer.name} was just recorded (${recentDup.receiptNo}). Confirm to record another.`,
        { existingReceiptNo: recentDup.receiptNo }
      );
    }
  }

  const settings = await SettingsModel.findById('default').lean();
  const receiptPrefix = settings?.receiptPrefix || 'RCP-2026-';

  let createdPayment: PaymentDoc | null = null;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const custDoc = await CustomerModel.findOne({ id: input.customerId }).session(session);
      if (!custDoc) throw Errors.notFound('Customer not found.');

      const eligibleBills = await BillModel.find({
        customerId: input.customerId,
        status: { $in: ['Issued', 'Partially Paid'] },
      })
        .sort({ daysPastDue: -1, id: 1 })
        .session(session);

      let remaining = input.amount;
      const allocations: PaymentAllocation[] = [];

      for (const bill of eligibleBills) {
        if (remaining <= 0) break;
        const unpaid = Math.max(0, bill.planAmount - bill.paidAmount);
        if (unpaid <= 0) continue;
        const alloc = Math.min(remaining, unpaid);
        bill.paidAmount += alloc;
        bill.status = bill.paidAmount >= bill.planAmount ? 'Paid' : 'Partially Paid';
        await bill.save({ session });
        remaining -= alloc;
        allocations.push({ billId: bill.id, cycle: bill.cycle, allocatedAmount: alloc });
      }

      if (remaining > 0) {
        custDoc.creditBalance = (custDoc.creditBalance || 0) + remaining;
        await custDoc.save({ session });
      }

      const seq = await nextSequence('receipt', session, 842);
      const padded = String(seq).padStart(6, '0');
      const receiptNo = `${receiptPrefix}${padded}`;
      const payId = `PAY-${padded}`;

      const paymentDoc: PaymentDoc = {
        id: payId,
        receiptNo,
        customerId: custDoc.id,
        customerName: custDoc.name,
        areaName: custDoc.areaName,
        amount: input.amount,
        mode: input.mode,
        reference: input.reference.trim(),
        collectedBy,
        collectedByUserId: actor.role === 'collector' ? actor.id : undefined,
        paymentDate: payDate,
        createdAtMs: Date.now(),
        note: input.note?.trim(),
        allocations,
        creditAdded: remaining,
        reversed: false,
        idempotencyKey: input.idempotencyKey || undefined,
      };

      await PaymentModel.create([paymentDoc], { session });

      await recordAudit({
        actor,
        action: 'Payment Recorded',
        entityType: 'Payment',
        entityId: receiptNo,
        summary: `${receiptNo} • Rs. ${input.amount.toLocaleString('en-IN')} ${input.mode} (${custDoc.name})`,
        session,
      });

      createdPayment = paymentDoc;
    });
  } finally {
    await session.endSession();
  }

  if (createdPayment) {
    const p = createdPayment as PaymentDoc;
    await recordAnalyticsEvent(
      'payment_recorded',
      {
        paymentId: p.id,
        receiptNo: p.receiptNo,
        amount: p.amount,
        mode: p.mode,
        collectedBy: p.collectedBy,
        sameDay: p.paymentDate === formatISTDate(new Date()),
      },
      { id: actor.id, role: actor.role }
    );
  }

  return { payment: createdPayment, idempotentReplay: false };
}

export async function reversePayment(
  paymentId: string,
  reason: string,
  actor: AuthenticatedUser
) {
  let updatedPayment: PaymentDoc | null = null;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const target = await PaymentModel.findOne({
        $or: [{ id: paymentId }, { receiptNo: paymentId }],
      }).session(session);
      if (!target) throw Errors.notFound('Payment not found.');
      if (target.reversed) throw Errors.conflict('Payment has already been reversed.');

      for (const alloc of target.allocations) {
        const bill = await BillModel.findOne({ id: alloc.billId }).session(session);
        if (bill) {
          const nextPaid = Math.max(0, bill.paidAmount - alloc.allocatedAmount);
          bill.paidAmount = nextPaid;
          if (bill.status !== 'Void') {
            bill.status = nextPaid === 0 ? 'Issued' : 'Partially Paid';
          }
          await bill.save({ session });
        }
      }

      if (target.creditAdded > 0) {
        const cust = await CustomerModel.findOne({ id: target.customerId }).session(session);
        if (cust) {
          cust.creditBalance = Math.max(0, cust.creditBalance - target.creditAdded);
          await cust.save({ session });
        }
      }

      target.reversed = true;
      target.reversalReason = reason.trim();
      target.reversedAt = formatISTTimestamp(new Date());
      target.reversedBy = actor.name;
      await target.save({ session });

      await recordAudit({
        actor,
        action: 'Payment Reversed',
        entityType: 'Payment',
        entityId: target.receiptNo,
        summary: `Reversed ${target.receiptNo} (Rs. ${target.amount.toLocaleString('en-IN')})`,
        reason: reason.trim(),
        session,
      });

      updatedPayment = target.toObject();
    });
  } finally {
    await session.endSession();
  }

  await recordAnalyticsEvent(
    'payment_reversed',
    { paymentId, reason: reason.trim() },
    { id: actor.id, role: actor.role }
  );

  return updatedPayment;
}

export async function getDailyCollectionSummary(dateStr: string | undefined, actor: AuthenticatedUser) {
  const targetDate = dateStr?.trim() || formatISTDate(new Date());
  const query: Record<string, unknown> = { paymentDate: targetDate, reversed: false };
  if (actor.role === 'collector') {
    query.$or = [{ collectedByUserId: actor.id }, { collectedBy: actor.name }];
  }

  const payments = await PaymentModel.find(query).sort({ createdAtMs: -1 }).lean();

  const byMode: Record<string, { count: number; total: number }> = {
    Cash: { count: 0, total: 0 },
    UPI: { count: 0, total: 0 },
    'Bank Transfer': { count: 0, total: 0 },
    Other: { count: 0, total: 0 },
  };
  const byCollectorMap = new Map<string, { collector: string; count: number; total: number; cash: number; digital: number }>();

  let grandTotal = 0;
  for (const p of payments) {
    grandTotal += p.amount;
    if (!byMode[p.mode]) byMode[p.mode] = { count: 0, total: 0 };
    byMode[p.mode].count += 1;
    byMode[p.mode].total += p.amount;

    const existing = byCollectorMap.get(p.collectedBy) || {
      collector: p.collectedBy,
      count: 0,
      total: 0,
      cash: 0,
      digital: 0,
    };
    existing.count += 1;
    existing.total += p.amount;
    if (p.mode === 'Cash') existing.cash += p.amount;
    else existing.digital += p.amount;
    byCollectorMap.set(p.collectedBy, existing);
  }

  return {
    date: targetDate,
    grandTotal,
    paymentCount: payments.length,
    byMode,
    byCollector: Array.from(byCollectorMap.values()),
    payments,
  };
}

export async function listHandovers(actor: AuthenticatedUser) {
  const query: Record<string, unknown> = {};
  if (actor.role === 'collector') {
    query.collectorId = actor.id;
  }
  return CashHandoverModel.find(query).sort({ createdAt: -1 }).lean();
}

export async function submitCashHandover(
  input: { date: string; handedOverCash: number; note?: string },
  actor: AuthenticatedUser
) {
  const cashPayments = await PaymentModel.find({
    paymentDate: input.date,
    mode: 'Cash',
    reversed: false,
    $or: [{ collectedByUserId: actor.id }, { collectedBy: actor.name }],
  }).lean();

  const recordedCash = cashPayments.reduce((s, p) => s + p.amount, 0);
  const variance = recordedCash - input.handedOverCash;
  const seq = await nextSequence('handover', undefined, 1);
  const id = `HND-${String(seq).padStart(5, '0')}`;

  const handover = await CashHandoverModel.create({
    id,
    collectorId: actor.id,
    collectorName: actor.name,
    date: input.date,
    recordedCash,
    handedOverCash: input.handedOverCash,
    variance,
    note: input.note?.trim(),
    status: 'Submitted',
  });

  await recordAudit({
    actor,
    action: 'Cash Handover Submitted',
    entityType: 'Handover',
    entityId: id,
    summary: `${actor.name} submitted handover Rs. ${input.handedOverCash} (recorded Rs. ${recordedCash}, variance Rs. ${variance})`,
  });

  return handover.toObject();
}

export async function confirmCashHandover(
  handoverId: string,
  varianceReason: string | undefined,
  actor: AuthenticatedUser
) {
  const handover = await CashHandoverModel.findOne({ id: handoverId });
  if (!handover) throw Errors.notFound('Handover not found.');
  if (handover.status === 'Confirmed') {
    throw Errors.conflict('Confirmed handovers are locked.');
  }
  if (handover.variance !== 0 && !varianceReason?.trim()) {
    throw Errors.validation('Variance reason is required when recorded cash differs from handed-over cash.', [
      { field: 'varianceReason', message: 'Variance reason is required' },
    ]);
  }

  handover.status = 'Confirmed';
  handover.varianceReason = varianceReason?.trim();
  handover.confirmedBy = actor.name;
  handover.confirmedAt = formatISTTimestamp(new Date());
  await handover.save();

  await recordAudit({
    actor,
    action: 'Cash Handover Confirmed',
    entityType: 'Handover',
    entityId: handoverId,
    summary: `Confirmed handover ${handoverId} (variance Rs. ${handover.variance})`,
    reason: varianceReason?.trim(),
  });

  return handover.toObject();
}
