import type { ConnectionStatus, PlanType } from '../constants/enums.js';
import type { AuthenticatedUser } from '../middlewares/auth.js';
import { AreaModel } from '../models/Area.js';
import { BillModel } from '../models/Bill.js';
import { ComplaintModel } from '../models/Complaint.js';
import { nextSequence } from '../models/Counter.js';
import { CustomerModel, type ConnectionSubdoc } from '../models/Customer.js';
import { DebChannelModel } from '../models/DebChannel.js';
import { PaymentModel } from '../models/Payment.js';
import { PlanModel } from '../models/Plan.js';
import { Errors } from '../utils/errors.js';
import { formatISTDate, isFutureISTDate, parseDDMMYYYY } from '../utils/istDate.js';
import { recordAnalyticsEvent, recordAudit } from './auditService.js';

const VALID_CONNECTION_TRANSITIONS: Record<ConnectionStatus, ConnectionStatus[]> = {
  'Pending Installation': ['Active', 'Suspended', 'Disconnected'],
  Active: ['Suspended', 'Disconnected'],
  Suspended: ['Active', 'Disconnected'],
  Disconnected: ['Active'],
};

function enforceCustomerScope(customerAreaName: string, customerId: string, actor: AuthenticatedUser): void {
  if (actor.role === 'customer' && actor.customerId !== customerId) {
    throw Errors.notFound('Customer not found.');
  }
  if (
    actor.role === 'collector' &&
    actor.assignedAreas.length > 0 &&
    !actor.assignedAreas.includes(customerAreaName)
  ) {
    throw Errors.forbidden('Customer is outside your assigned collection areas.');
  }
}

export async function getCustomerOutstandingMap(customerIds?: string[]): Promise<Map<string, number>> {
  const match: Record<string, unknown> = {
    status: { $in: ['Issued', 'Partially Paid'] },
  };
  if (customerIds && customerIds.length > 0) {
    match.customerId = { $in: customerIds };
  }
  const bills = await BillModel.find(match, { customerId: 1, planAmount: 1, paidAmount: 1 }).lean();
  const map = new Map<string, number>();
  for (const b of bills) {
    const due = Math.max(0, b.planAmount - b.paidAmount);
    map.set(b.customerId, (map.get(b.customerId) || 0) + due);
  }
  return map;
}

export async function listCustomers(
  filters: {
    search?: string;
    area?: string;
    planId?: string;
    connectionStatus?: string;
    paymentStatus?: string;
    includeArchived?: string;
    page: number;
    limit: number;
  },
  actor: AuthenticatedUser
) {
  const query: Record<string, unknown> = {};

  if (filters.includeArchived !== 'true') {
    query.status = { $ne: 'Archived' };
  }

  if (actor.role === 'collector' && actor.assignedAreas.length > 0) {
    query.areaName = { $in: actor.assignedAreas };
  } else if (filters.area && filters.area !== 'all') {
    query.areaName = filters.area;
  }

  if (filters.planId && filters.planId !== 'all') {
    query['connections.planId'] = filters.planId;
  }
  if (filters.connectionStatus && filters.connectionStatus !== 'all') {
    query['connections.status'] = filters.connectionStatus;
  }

  if (filters.search) {
    const q = filters.search.trim();
    const regex = { $regex: q, $options: 'i' };
    query.$or = [{ name: regex }, { phone: regex }, { id: regex }, { address: regex }];
  }

  const allMatching = await CustomerModel.find(query).sort({ id: -1 }).lean();
  const outstandingMap = await getCustomerOutstandingMap(allMatching.map((c) => c.id));

  let filtered = allMatching.map((c) => ({
    ...c,
    outstanding: outstandingMap.get(c.id) || 0,
  }));

  if (filters.paymentStatus && filters.paymentStatus !== 'all') {
    if (filters.paymentStatus === 'paid') {
      filtered = filtered.filter((c) => c.outstanding === 0);
    } else if (filters.paymentStatus === 'due') {
      filtered = filtered.filter((c) => c.outstanding > 0);
    } else if (filters.paymentStatus === 'overdue') {
      const overdueIds = new Set(
        (
          await BillModel.find(
            { status: { $in: ['Issued', 'Partially Paid'] }, daysPastDue: { $gt: 0 } },
            { customerId: 1 }
          ).lean()
        ).map((b) => b.customerId)
      );
      filtered = filtered.filter((c) => overdueIds.has(c.id));
    }
  }

  const total = filtered.length;
  const start = (filters.page - 1) * filters.limit;
  const items = filtered.slice(start, start + filters.limit);

  return { items, total, page: filters.page, limit: filters.limit };
}

export async function getCustomer360(customerId: string, actor: AuthenticatedUser) {
  const customer = await CustomerModel.findOne({ id: customerId }).lean();
  if (!customer) {
    throw Errors.notFound('Customer not found.');
  }
  enforceCustomerScope(customer.areaName, customer.id, actor);

  const [bills, payments, complaints] = await Promise.all([
    BillModel.find({ customerId: customer.id }).sort({ id: -1 }).lean(),
    PaymentModel.find({ customerId: customer.id }).sort({ createdAtMs: -1 }).lean(),
    ComplaintModel.find({ customerId: customer.id }).sort({ loggedAtMs: -1 }).lean(),
  ]);

  const outstanding = bills
    .filter((b) => b.status === 'Issued' || b.status === 'Partially Paid')
    .reduce((s, b) => s + Math.max(0, b.planAmount - b.paidAmount), 0);

  return {
    customer,
    outstanding,
    bills,
    payments,
    complaints,
  };
}

export async function createCustomer(
  input: {
    name: string;
    phone: string;
    altPhone?: string;
    email?: string;
    areaName: string;
    address: string;
    internetPlanId?: string;
    cablePlanId?: string;
    notes?: string;
    confirmDuplicatePhone?: boolean;
  },
  actor: AuthenticatedUser
) {
  const cleanPhone = input.phone.replace(/\D/g, '');
  if (cleanPhone.length !== 10) {
    throw Errors.validation('Primary phone must be a valid 10-digit Indian mobile number.', [
      { field: 'phone', message: 'Must be a valid 10-digit Indian mobile number' },
    ]);
  }

  if (!input.confirmDuplicatePhone) {
    const existingPhone = await CustomerModel.findOne({ phone: cleanPhone }).lean();
    if (existingPhone) {
      throw Errors.duplicateWarning(
        `A customer with phone ${cleanPhone} already exists (${existingPhone.id} - ${existingPhone.name}). Pass confirmDuplicatePhone=true to confirm.`,
        { existingCustomerId: existingPhone.id, existingCustomerName: existingPhone.name }
      );
    }
  }

  const area = await AreaModel.findOne({ name: input.areaName });
  if (!area) {
    throw Errors.validation(`Area "${input.areaName}" does not exist.`, [
      { field: 'areaName', message: 'Invalid area' },
    ]);
  }

  const seq = await nextSequence('customer', undefined, 148);
  const custId = `CUS-${String(seq).padStart(6, '0')}`;
  const today = formatISTDate(new Date());
  const connections: ConnectionSubdoc[] = [];

  if (input.internetPlanId) {
    const plan = await PlanModel.findOne({ id: input.internetPlanId, type: 'internet', active: true }).lean();
    if (!plan) throw Errors.validation('Selected Internet plan is unavailable or inactive.');
    connections.push({
      id: `CON-${seq}-A`,
      type: 'internet',
      planId: plan.id,
      planName: plan.speedLabel ? `${plan.speedLabel} ${plan.name}` : plan.name,
      price: plan.price,
      deviceId: `ONT: NEW-${seq}`,
      installedAt: today,
      serviceAddress: input.address.trim(),
      status: 'Active',
      statusHistory: [{ from: null, to: 'Active', date: today, user: actor.name }],
    });
  }

  if (input.cablePlanId) {
    const plan = await PlanModel.findOne({ id: input.cablePlanId, type: 'cable', active: true }).lean();
    if (!plan) throw Errors.validation('Selected Cable plan is unavailable or inactive.');
    connections.push({
      id: `CON-${seq}-B`,
      type: 'cable',
      planId: plan.id,
      planName: plan.name,
      price: plan.price,
      deviceId: `DEB STB: 4092${seq}`,
      installedAt: today,
      serviceAddress: input.address.trim(),
      status: 'Active',
      selectedChannelIds: [],
      statusHistory: [{ from: null, to: 'Active', date: today, user: actor.name }],
    });
  }

  const notes = input.notes?.trim()
    ? [
        {
          id: `NOTE-${Date.now()}`,
          text: input.notes.trim(),
          author: actor.name,
          createdAt: today,
          createdAtMs: Date.now(),
        },
      ]
    : [];

  const created = await CustomerModel.create({
    id: custId,
    name: input.name.trim(),
    phone: cleanPhone,
    altPhone: input.altPhone?.trim() || undefined,
    email: input.email?.trim() || undefined,
    areaId: area.id,
    areaName: area.name,
    address: input.address.trim(),
    status: 'Active',
    creditBalance: 0,
    connections,
    notes,
    createdAt: today,
    version: 1,
  });

  await recordAudit({
    actor,
    action: 'Customer Created',
    entityType: 'Customer',
    entityId: custId,
    summary: `Created ${created.name} (${area.name})`,
  });

  await recordAnalyticsEvent(
    'customer_created',
    { customerId: custId, source: 'manual', area: area.name },
    { id: actor.id, role: actor.role }
  );

  return created.toObject();
}

export async function updateCustomer(
  customerId: string,
  patch: {
    name: string;
    phone: string;
    altPhone?: string;
    email?: string;
    areaName: string;
    address: string;
    version?: number;
  },
  actor: AuthenticatedUser
) {
  const existing = await CustomerModel.findOne({ id: customerId });
  if (!existing) throw Errors.notFound('Customer not found.');

  if (patch.version !== undefined && patch.version !== existing.version) {
    throw Errors.conflict('Record changed, reload before saving.');
  }

  const cleanPhone = patch.phone.replace(/\D/g, '');
  if (cleanPhone.length !== 10) {
    throw Errors.validation('Primary phone must be a valid 10-digit Indian mobile number.', [
      { field: 'phone', message: 'Must be 10 digits' },
    ]);
  }

  const area = await AreaModel.findOne({ name: patch.areaName });
  if (!area) {
    throw Errors.validation(`Area "${patch.areaName}" does not exist.`);
  }

  const changes: Record<string, { old: unknown; new: unknown }> = {};
  const track = (field: string, oldVal: unknown, newVal: unknown) => {
    if (oldVal !== newVal) changes[field] = { old: oldVal, new: newVal };
  };

  track('name', existing.name, patch.name.trim());
  track('phone', existing.phone, cleanPhone);
  track('areaName', existing.areaName, area.name);
  track('address', existing.address, patch.address.trim());
  track('email', existing.email || '', patch.email?.trim() || '');

  existing.name = patch.name.trim();
  existing.phone = cleanPhone;
  existing.altPhone = patch.altPhone?.trim() || undefined;
  existing.email = patch.email?.trim() || undefined;
  existing.areaId = area.id;
  existing.areaName = area.name;
  existing.address = patch.address.trim();
  existing.version += 1;

  await existing.save();

  await recordAudit({
    actor,
    action: 'Customer Edited',
    entityType: 'Customer',
    entityId: customerId,
    summary: `Updated profile for ${existing.name}`,
    changes,
  });

  return existing.toObject();
}

export async function archiveCustomer(
  customerId: string,
  reason: string,
  confirmWithDues: boolean | undefined,
  actor: AuthenticatedUser
) {
  const customer = await CustomerModel.findOne({ id: customerId });
  if (!customer) throw Errors.notFound('Customer not found.');

  const outstandingMap = await getCustomerOutstandingMap([customerId]);
  const outstanding = outstandingMap.get(customerId) || 0;
  if (outstanding > 0 && !confirmWithDues) {
    throw Errors.duplicateWarning(
      `Customer has Rs. ${outstanding} outstanding dues. Pass confirmWithDues=true to archive with reason.`,
      { outstanding }
    );
  }

  customer.status = 'Archived';
  customer.archivedReason = reason.trim();
  customer.version += 1;
  await customer.save();

  await recordAudit({
    actor,
    action: 'Customer Archived',
    entityType: 'Customer',
    entityId: customerId,
    summary: `Archived ${customerId} (outstanding Rs. ${outstanding})`,
    reason: reason.trim(),
  });

  return customer.toObject();
}

export async function restoreCustomer(customerId: string, actor: AuthenticatedUser) {
  const customer = await CustomerModel.findOne({ id: customerId });
  if (!customer) throw Errors.notFound('Customer not found.');

  customer.status = 'Active';
  customer.archivedReason = undefined;
  customer.version += 1;
  await customer.save();

  await recordAudit({
    actor,
    action: 'Customer Restored',
    entityType: 'Customer',
    entityId: customerId,
    summary: `Restored ${customerId} to Active`,
  });

  return customer.toObject();
}

export async function addCustomerNote(customerId: string, text: string, actor: AuthenticatedUser) {
  const customer = await CustomerModel.findOne({ id: customerId });
  if (!customer) throw Errors.notFound('Customer not found.');

  const note = {
    id: `NOTE-${Date.now()}`,
    text: text.trim(),
    author: actor.name,
    createdAt: formatISTDate(new Date()),
    createdAtMs: Date.now(),
  };

  customer.notes.unshift(note);
  await customer.save();

  await recordAudit({
    actor,
    action: 'Customer Note Added',
    entityType: 'Customer',
    entityId: customerId,
    summary: `Added note to ${customerId}`,
  });

  return note;
}

export async function addConnection(
  customerId: string,
  input: {
    type: PlanType;
    planId: string;
    deviceId?: string;
    installedAt?: string;
    serviceAddress?: string;
    status: ConnectionStatus;
  },
  actor: AuthenticatedUser
) {
  const customer = await CustomerModel.findOne({ id: customerId });
  if (!customer) throw Errors.notFound('Customer not found.');
  if (customer.status === 'Archived') {
    throw Errors.conflict('Restore archived customer before adding a connection.');
  }

  const plan = await PlanModel.findOne({ id: input.planId }).lean();
  if (!plan) throw Errors.notFound('Plan not found.');
  if (!plan.active) throw Errors.validation('Cannot assign a deactivated plan.');
  if (plan.type !== input.type) {
    throw Errors.validation(`Plan type (${plan.type}) must match connection type (${input.type}).`);
  }

  const today = formatISTDate(new Date());
  const installedAt = input.installedAt?.trim() || today;
  if (!parseDDMMYYYY(installedAt)) {
    throw Errors.validation('installedAt must be in DD/MM/YYYY format.');
  }
  if (input.status === 'Active' && isFutureISTDate(installedAt)) {
    throw Errors.validation('Installation date cannot be in the future for an Active connection.');
  }

  const seq = await nextSequence('connection', undefined, 2000);
  const newConn: ConnectionSubdoc = {
    id: `CON-${seq}`,
    type: input.type,
    planId: plan.id,
    planName: plan.type === 'internet' && plan.speedLabel ? `${plan.speedLabel} ${plan.name}` : plan.name,
    price: plan.price,
    deviceId:
      input.deviceId?.trim() || (input.type === 'internet' ? 'ONT: ZTE-F670L' : 'DEB STB: Pending'),
    installedAt,
    serviceAddress: input.serviceAddress?.trim() || customer.address,
    status: input.status,
    selectedChannelIds: input.type === 'cable' ? [] : undefined,
    statusHistory: [{ from: null, to: input.status, date: today, user: actor.name }],
  };

  customer.connections.push(newConn);
  customer.version += 1;
  await customer.save();

  await recordAudit({
    actor,
    action: 'Connection Added',
    entityType: 'Connection',
    entityId: newConn.id,
    summary: `Added ${newConn.planName} to ${customer.name} (${customer.id})`,
  });

  if (input.status === 'Active') {
    await recordAnalyticsEvent(
      'connection_activated',
      { connectionId: newConn.id, type: newConn.type, plan: newConn.planName },
      { id: actor.id, role: actor.role }
    );
  }

  return newConn;
}

export async function updateConnectionStatus(
  customerId: string,
  connectionId: string,
  nextStatus: ConnectionStatus,
  reason: string | undefined,
  actor: AuthenticatedUser
) {
  const customer = await CustomerModel.findOne({ id: customerId });
  if (!customer) throw Errors.notFound('Customer not found.');

  const conn = customer.connections.find((c) => c.id === connectionId);
  if (!conn) throw Errors.notFound('Connection not found.');

  if (actor.role === 'technician') {
    if (!(conn.status === 'Pending Installation' && nextStatus === 'Active')) {
      throw Errors.forbidden('Technicians can only mark Pending Installation connections as Active.');
    }
  }

  const allowed = VALID_CONNECTION_TRANSITIONS[conn.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw Errors.conflict(`Invalid connection status transition from ${conn.status} to ${nextStatus}.`);
  }

  if ((nextStatus === 'Suspended' || nextStatus === 'Disconnected') && !reason?.trim()) {
    throw Errors.validation(`A mandatory reason is required to mark a connection ${nextStatus}.`, [
      { field: 'reason', message: 'Reason is required' },
    ]);
  }

  const prevStatus = conn.status;
  const today = formatISTDate(new Date());
  conn.status = nextStatus;
  conn.statusHistory.push({
    from: prevStatus,
    to: nextStatus,
    date: today,
    user: actor.name,
    reason: reason?.trim(),
  });
  customer.version += 1;
  await customer.save();

  await recordAudit({
    actor,
    action: 'Connection Status Changed',
    entityType: 'Connection',
    entityId: connectionId,
    summary: `Connection ${connectionId}: ${prevStatus} → ${nextStatus}`,
    reason: reason?.trim(),
  });

  if (nextStatus === 'Active') {
    await recordAnalyticsEvent(
      'connection_activated',
      { connectionId, type: conn.type, plan: conn.planName },
      { id: actor.id, role: actor.role }
    );
  } else if (nextStatus === 'Disconnected') {
    await recordAnalyticsEvent(
      'connection_disconnected',
      { connectionId, reason: reason?.trim() },
      { id: actor.id, role: actor.role }
    );
  }

  return conn;
}

export async function changeConnectionPlan(
  customerId: string,
  connectionId: string,
  newPlanId: string,
  actor: AuthenticatedUser
) {
  const customer = await CustomerModel.findOne({ id: customerId });
  if (!customer) throw Errors.notFound('Customer not found.');

  const conn = customer.connections.find((c) => c.id === connectionId);
  if (!conn) throw Errors.notFound('Connection not found.');

  const newPlan = await PlanModel.findOne({ id: newPlanId }).lean();
  if (!newPlan || !newPlan.active) {
    throw Errors.validation('Target plan is invalid or deactivated.');
  }
  if (newPlan.type !== conn.type) {
    throw Errors.validation(`Plan type (${newPlan.type}) does not match connection type (${conn.type}).`);
  }

  const oldPlanId = conn.planId;
  const oldPlanName = conn.planName;
  const nextPlanName =
    newPlan.type === 'internet' && newPlan.speedLabel
      ? `${newPlan.speedLabel} ${newPlan.name}`
      : newPlan.name;

  conn.planHistory = conn.planHistory || [];
  conn.planHistory.push({
    oldPlanId,
    oldPlanName,
    newPlanId: newPlan.id,
    newPlanName: nextPlanName,
    date: formatISTDate(new Date()),
    user: actor.name,
  });
  conn.planId = newPlan.id;
  conn.planName = nextPlanName;
  conn.price = newPlan.price;
  customer.version += 1;
  await customer.save();

  await recordAudit({
    actor,
    action: 'Connection Plan Changed',
    entityType: 'Connection',
    entityId: connectionId,
    summary: `${customer.id} (${connectionId}): ${oldPlanName} → ${nextPlanName} (effective next cycle)`,
  });

  return conn;
}

export async function updateDebChannels(
  customerId: string,
  connectionId: string,
  channelIds: string[],
  actor: AuthenticatedUser
) {
  const customer = await CustomerModel.findOne({ id: customerId });
  if (!customer) throw Errors.notFound('Customer not found.');

  const conn = customer.connections.find((c) => c.id === connectionId);
  if (!conn) throw Errors.notFound('Connection not found.');
  if (conn.type !== 'cable') {
    throw Errors.validation('DEB add-on channels only apply to cable connections.');
  }

  const selectedChannels = await DebChannelModel.find({ id: { $in: channelIds } }).lean();
  const basePlan = await PlanModel.findOne({ id: conn.planId }).lean();
  const basePrice = basePlan ? basePlan.price : 350;
  const addonSum = selectedChannels.reduce((s, ch) => s + ch.price, 0);

  conn.selectedChannelIds = selectedChannels.map((ch) => ch.id);
  conn.price = basePrice + addonSum;
  customer.version += 1;
  await customer.save();

  await recordAudit({
    actor,
    action: 'DEB Channels Updated',
    entityType: 'Connection',
    entityId: connectionId,
    summary: `Updated ${selectedChannels.length} DEB add-on channels for ${customerId}`,
  });

  return conn;
}
