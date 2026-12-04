import type { AuthenticatedUser } from '../middlewares/auth.js';
import { AreaModel } from '../models/Area.js';
import { BillModel } from '../models/Bill.js';
import { ComplaintModel } from '../models/Complaint.js';
import { nextSequence } from '../models/Counter.js';
import { CustomerModel } from '../models/Customer.js';
import { PaymentModel } from '../models/Payment.js';
import { SettingsModel } from '../models/Settings.js';
import { Errors } from '../utils/errors.js';
import { recordAudit } from './auditService.js';

export async function listAreasWithAggregates(actor: AuthenticatedUser) {
  const areaQuery: Record<string, unknown> = {};
  if (actor.role === 'collector' && actor.assignedAreas.length > 0) {
    areaQuery.name = { $in: actor.assignedAreas };
  }

  const settings = await SettingsModel.findById('default').lean();
  const [areas, customers, openBills, cycleBills, decPayments, openComplaints] =
    await Promise.all([
      AreaModel.find(areaQuery).sort({ id: 1 }).lean(),
      CustomerModel.find({ status: { $ne: 'Archived' } }, { areaName: 1 }).lean(),
      BillModel.find(
        { status: { $in: ['Issued', 'Partially Paid'] } },
        { areaName: 1, planAmount: 1, paidAmount: 1 }
      ).lean(),
      BillModel.find(
        { cycle: settings?.currentCycle || 'Dec 2026', status: { $ne: 'Void' } },
        { areaName: 1, planAmount: 1 }
      ).lean(),
      PaymentModel.find(
        { reversed: false, paymentDate: { $regex: /\/12\/2026$/ } },
        { areaName: 1, amount: 1 }
      ).lean(),
      ComplaintModel.find(
        { status: { $nin: ['Resolved', 'Closed'] } },
        { areaName: 1, slaOverdue: 1 }
      ).lean(),
    ]);

  const aggregates = areas.map((area) => {
    const liveCustCount = customers.filter((c) => c.areaName === area.name).length;
    const livePending = openBills
      .filter((b) => b.areaName === area.name)
      .reduce((s, b) => s + Math.max(0, b.planAmount - b.paidAmount), 0);
    const liveBilled = cycleBills
      .filter((b) => b.areaName === area.name)
      .reduce((s, b) => s + b.planAmount, 0);
    const liveCollected = decPayments
      .filter((p) => p.areaName === area.name)
      .reduce((s, p) => s + p.amount, 0);
    const areaComplaints = openComplaints.filter((c) => c.areaName === area.name);

    const totalCustomers = area.baselineCustomers + liveCustCount;
    const billed = area.baselineBilled + liveBilled;
    const collected = area.baselineCollected + liveCollected;
    const pending = Math.max(0, area.baselinePending + livePending);
    const efficiency = billed > 0 ? Math.min(100, Number(((collected / billed) * 100).toFixed(1))) : 0;

    return {
      ...area,
      areaId: area.id,
      areaName: area.name,
      customers: totalCustomers,
      billed,
      collected,
      pending,
      openTickets: areaComplaints.length,
      slaTickets: areaComplaints.filter((c) => c.slaOverdue).length,
      efficiency,
    };
  });

  return aggregates;
}

export async function createArea(name: string, actor: AuthenticatedUser) {
  const clean = name.trim();
  const existing = await AreaModel.findOne({ nameLower: clean.toLowerCase() }).lean();
  if (existing) {
    throw Errors.conflict('This area already exists.');
  }

  const seq = await nextSequence('area', undefined, 5);
  const id = `AREA-${String(seq).padStart(2, '0')}`;

  const area = await AreaModel.create({
    id,
    name: clean,
    nameLower: clean.toLowerCase(),
    baselineCustomers: 0,
    baselineInternetLines: 0,
    baselineCableLines: 0,
    baselineBilled: 0,
    baselineCollected: 0,
    baselinePending: 0,
  });

  await recordAudit({
    actor,
    action: 'Area Added',
    entityType: 'Area',
    entityId: id,
    summary: `Added service area ${clean}`,
  });

  return area.toObject();
}

export async function renameArea(areaId: string, newName: string, actor: AuthenticatedUser) {
  const clean = newName.trim();
  const area = await AreaModel.findOne({ id: areaId });
  if (!area) {
    throw Errors.notFound('Area not found.');
  }

  const conflict = await AreaModel.findOne({
    nameLower: clean.toLowerCase(),
    id: { $ne: areaId },
  }).lean();
  if (conflict) {
    throw Errors.conflict('Another area with this name already exists.');
  }

  const oldName = area.name;
  area.name = clean;
  area.nameLower = clean.toLowerCase();
  await area.save();

  await Promise.all([
    CustomerModel.updateMany({ areaId }, { $set: { areaName: clean } }),
    BillModel.updateMany({ areaName: oldName }, { $set: { areaName: clean } }),
    PaymentModel.updateMany({ areaName: oldName }, { $set: { areaName: clean } }),
    ComplaintModel.updateMany({ areaName: oldName }, { $set: { areaName: clean } }),
  ]);

  await recordAudit({
    actor,
    action: 'Area Renamed',
    entityType: 'Area',
    entityId: areaId,
    summary: `Renamed "${oldName}" → "${clean}"`,
    changes: { name: { old: oldName, new: clean } },
  });

  return area.toObject();
}

export async function deleteArea(areaId: string, actor: AuthenticatedUser) {
  const area = await AreaModel.findOne({ id: areaId }).lean();
  if (!area) {
    throw Errors.notFound('Area not found.');
  }

  const inUseCount = await CustomerModel.countDocuments({
    $or: [{ areaId }, { areaName: area.name }],
  });
  if (inUseCount > 0) {
    throw Errors.conflict(
      `Cannot delete area "${area.name}" because ${inUseCount} customer(s) are assigned to it.`
    );
  }

  await AreaModel.deleteOne({ id: areaId });

  await recordAudit({
    actor,
    action: 'Area Deleted',
    entityType: 'Area',
    entityId: areaId,
    summary: `Deleted unused area ${area.name}`,
  });

  return { deleted: true, id: areaId };
}
