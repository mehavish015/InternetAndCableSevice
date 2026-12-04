import type { ComplaintChannel, ComplaintPriority, ComplaintStatus, ServiceRequestStatus } from '../constants/enums.js';
import type { AuthenticatedUser } from '../middlewares/auth.js';
import { ComplaintModel, type ComplaintDoc } from '../models/Complaint.js';
import { nextSequence } from '../models/Counter.js';
import { CustomerModel } from '../models/Customer.js';
import { ServiceRequestModel } from '../models/ServiceRequest.js';
import { SettingsModel } from '../models/Settings.js';
import { UserModel } from '../models/User.js';
import { Errors } from '../utils/errors.js';
import { formatISTTimestamp } from '../utils/istDate.js';
import { recordAnalyticsEvent, recordAudit } from './auditService.js';
import * as customerService from './customerService.js';

const VALID_COMPLAINT_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  Open: ['Assigned', 'In Progress', 'Resolved'],
  Assigned: ['In Progress', 'Resolved', 'Open'],
  'In Progress': ['Resolved', 'Assigned'],
  Resolved: ['Closed', 'Open'],
  Closed: ['Open'],
};

function computeSlaOverdue(loggedAtMs: number, status: ComplaintStatus, slaHours: number): boolean {
  if (status === 'Resolved' || status === 'Closed') return false;
  return Date.now() - loggedAtMs > slaHours * 60 * 60 * 1000;
}

export async function listComplaints(
  filters: {
    status?: string;
    techId?: string;
    area?: string;
    category?: string;
    priority?: string;
    slaOverdue?: string;
    search?: string;
    page: number;
    limit: number;
  },
  actor: AuthenticatedUser
) {
  const query: Record<string, unknown> = {};

  if (actor.role === 'technician') {
    query.assignedTechId = actor.id;
  } else if (actor.role === 'customer') {
    query.customerId = actor.customerId || '__none__';
  } else if (filters.techId && filters.techId !== 'all') {
    query.assignedTechId = filters.techId;
  }

  if (filters.status && filters.status !== 'all') query.status = filters.status;
  if (filters.area && filters.area !== 'all' && actor.role === 'admin') query.areaName = filters.area;
  if (filters.category && filters.category !== 'all') query.category = filters.category;
  if (filters.priority && filters.priority !== 'all') query.priority = filters.priority;
  if (filters.slaOverdue === 'true') query.slaOverdue = true;
  if (filters.search) {
    const regex = { $regex: filters.search.trim(), $options: 'i' };
    query.$or = [
      { id: regex },
      { customerName: regex },
      { title: regex },
      { description: regex },
      { areaName: regex },
    ];
  }

  const all = await ComplaintModel.find(query).sort({ loggedAtMs: -1 }).lean();

  if (actor.role === 'technician') {
    all.sort((a, b) => {
      const aDone = a.status === 'Resolved' || a.status === 'Closed' ? 1 : 0;
      const bDone = b.status === 'Resolved' || b.status === 'Closed' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      const aUrgent = a.priority === 'Urgent' || a.slaOverdue ? 0 : 1;
      const bUrgent = b.priority === 'Urgent' || b.slaOverdue ? 0 : 1;
      return aUrgent - bUrgent;
    });
  }

  const total = all.length;
  const start = (filters.page - 1) * filters.limit;
  const items = all.slice(start, start + filters.limit);

  return { items, total, page: filters.page, limit: filters.limit };
}

export async function getComplaintById(complaintId: string, actor: AuthenticatedUser) {
  const ticket = await ComplaintModel.findOne({ id: complaintId }).lean();
  if (!ticket) throw Errors.notFound('Complaint not found.');

  if (actor.role === 'technician' && ticket.assignedTechId !== actor.id) {
    await recordAudit({
      actor,
      action: 'Access Denied',
      entityType: 'Complaint',
      entityId: complaintId,
      summary: `Technician ${actor.name} attempted to access unassigned complaint ${complaintId}`,
    });
    throw Errors.forbidden('Technicians can only view their own assigned complaints.');
  }
  if (actor.role === 'customer' && ticket.customerId !== actor.customerId) {
    throw Errors.notFound('Complaint not found.');
  }

  return ticket;
}

export async function createComplaint(
  input: {
    customerId?: string;
    category: string;
    title?: string;
    description: string;
    priority: ComplaintPriority;
    channel: ComplaintChannel;
    assignedTechId?: string | null;
  },
  actor: AuthenticatedUser
) {
  const targetCustomerId = actor.role === 'customer' ? actor.customerId : input.customerId;
  if (!targetCustomerId) {
    throw Errors.validation('customerId is required.', [
      { field: 'customerId', message: 'Customer ID is required' },
    ]);
  }

  const cust = await CustomerModel.findOne({ id: targetCustomerId }).lean();
  if (!cust) throw Errors.notFound('Customer not found.');

  // Customer duplicate open-complaint guard (FR-CMP-06)
  if (actor.role === 'customer') {
    const existingOpen = await ComplaintModel.findOne({
      customerId: cust.id,
      category: input.category,
      status: { $in: ['Open', 'Assigned', 'In Progress'] },
    }).lean();
    if (existingOpen) {
      throw Errors.duplicateWarning(
        `You already have an open complaint (${existingOpen.id}) for ${input.category}.`,
        { existingComplaintId: existingOpen.id }
      );
    }
  }

  let tech: { id: string; name: string } | null = null;
  if (actor.role === 'admin' && input.assignedTechId) {
    const foundTech = await UserModel.findOne({
      id: input.assignedTechId,
      role: 'technician',
      active: true,
    }).lean();
    if (!foundTech) {
      throw Errors.validation('Selected technician is inactive or not found.');
    }
    tech = { id: foundTech.id, name: foundTech.name };
  }

  // Repeat-complaint flag (FR-CMP-08): same customer + category within 30 days
  const thirtyDaysAgoMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recentSameCategory = await ComplaintModel.findOne({
    customerId: cust.id,
    category: input.category,
    loggedAtMs: { $gte: thirtyDaysAgoMs },
  }).lean();

  const hasActiveConnection = cust.connections.some((c) => c.status === 'Active');
  const settings = await SettingsModel.findById('default').lean();
  const ticketPrefix = settings?.ticketPrefix || 'CMP-';
  const seq = await nextSequence('complaint', undefined, 121);
  const ticketId = `${ticketPrefix}${String(seq).padStart(6, '0')}`;
  const nowStr = formatISTTimestamp(new Date());
  const status: ComplaintStatus = tech ? 'Assigned' : 'Open';

  const doc: ComplaintDoc = {
    id: ticketId,
    customerId: cust.id,
    customerName: cust.name,
    customerPhone: `+91${cust.phone}`,
    customerAddress: cust.address,
    areaName: cust.areaName,
    category: input.category,
    title: input.title?.trim() || input.category,
    description: input.description.trim(),
    channel: actor.role === 'customer' ? 'Portal' : input.channel,
    priority: input.priority,
    slaOverdue: false,
    assignedTechId: tech ? tech.id : null,
    assignedTechName: tech ? tech.name : null,
    status,
    loggedAt: nowStr,
    loggedAtMs: Date.now(),
    meta: `Logged ${nowStr} • ${cust.connections[0]?.planName || 'Service Line'}`,
    reopenCount: 0,
    repeatFlag: Boolean(recentSameCategory),
    disconnectedCustomerFlag: !hasActiveConnection,
    history: [
      { action: 'Ticket Logged', user: actor.name, at: nowStr },
      ...(tech ? [{ action: `Assigned to ${tech.name}`, user: actor.name, at: nowStr }] : []),
    ],
  };

  const created = await ComplaintModel.create(doc);

  await recordAudit({
    actor,
    action: tech ? 'Complaint Logged & Assigned' : 'Complaint Logged',
    entityType: 'Complaint',
    entityId: ticketId,
    summary: `${ticketId} (${cust.name})${tech ? ` → ${tech.name}` : ''}`,
  });

  await recordAnalyticsEvent(
    'complaint_created',
    { ticketId, category: doc.category, priority: doc.priority, channel: doc.channel },
    { id: actor.id, role: actor.role }
  );

  return created.toObject();
}

export async function assignComplaint(
  complaintId: string,
  techId: string,
  actor: AuthenticatedUser
) {
  const [ticket, tech] = await Promise.all([
    ComplaintModel.findOne({ id: complaintId }),
    UserModel.findOne({ id: techId, role: 'technician', active: true }).lean(),
  ]);

  if (!ticket) throw Errors.notFound('Complaint not found.');
  if (!tech) {
    throw Errors.validation('Selected technician is inactive or not found.');
  }

  const nowStr = formatISTTimestamp(new Date());
  ticket.assignedTechId = tech.id;
  ticket.assignedTechName = tech.name;
  if (ticket.status === 'Open') {
    ticket.status = 'Assigned';
  }
  ticket.history.push({ action: `Assigned to ${tech.name}`, user: actor.name, at: nowStr });
  await ticket.save();

  await recordAudit({
    actor,
    action: 'Complaint Assigned',
    entityType: 'Complaint',
    entityId: complaintId,
    summary: `${complaintId} → ${tech.name}`,
  });

  return ticket.toObject();
}

export async function updateComplaintStatus(
  complaintId: string,
  nextStatus: ComplaintStatus,
  note: string | undefined,
  rating: number | undefined,
  actor: AuthenticatedUser
) {
  const ticket = await ComplaintModel.findOne({ id: complaintId });
  if (!ticket) throw Errors.notFound('Complaint not found.');

  if (actor.role === 'technician' && ticket.assignedTechId !== actor.id) {
    throw Errors.forbidden('Technicians can only update their own assigned complaints.');
  }
  if (actor.role === 'customer') {
    if (ticket.customerId !== actor.customerId) {
      throw Errors.notFound('Complaint not found.');
    }
    if (nextStatus !== 'Closed' && nextStatus !== 'Open') {
      throw Errors.forbidden('Customers can only confirm closure or reopen a resolved complaint.');
    }
  }

  if (ticket.status === nextStatus) {
    throw Errors.conflict(`Complaint is already ${nextStatus}.`);
  }

  const allowed = VALID_COMPLAINT_TRANSITIONS[ticket.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw Errors.conflict(`Invalid complaint transition from ${ticket.status} to ${nextStatus}.`);
  }

  if (nextStatus === 'Resolved' && !note?.trim()) {
    throw Errors.validation('A resolution note is mandatory when marking a complaint Resolved.', [
      { field: 'note', message: 'Resolution note is required' },
    ]);
  }

  const isReopen = (ticket.status === 'Resolved' || ticket.status === 'Closed') && nextStatus === 'Open';
  if (isReopen && !note?.trim()) {
    throw Errors.validation('A reason is required when reopening a complaint.', [
      { field: 'note', message: 'Reopen reason is required' },
    ]);
  }

  const prevStatus = ticket.status;
  const nowStr = formatISTTimestamp(new Date());
  const settings = await SettingsModel.findById('default').lean();
  const slaHours = settings?.complaintSlaHours || 48;

  ticket.status = nextStatus;
  if (nextStatus === 'Resolved' && note?.trim()) {
    ticket.resolutionNote = note.trim();
  }
  if (isReopen) {
    ticket.reopenCount += 1;
  }
  if (nextStatus === 'Closed' && rating !== undefined) {
    ticket.rating = rating;
  }
  ticket.slaOverdue = computeSlaOverdue(ticket.loggedAtMs, nextStatus, slaHours);
  ticket.history.push({
    action: isReopen ? 'Complaint Reopened' : `Marked ${nextStatus}`,
    user: actor.name,
    at: nowStr,
    note: note?.trim(),
  });

  await ticket.save();

  await recordAudit({
    actor,
    action: isReopen ? 'Complaint Reopened' : `Complaint ${nextStatus}`,
    entityType: 'Complaint',
    entityId: complaintId,
    summary: `${complaintId}: ${prevStatus} → ${nextStatus}`,
    reason: note?.trim(),
  });

  await recordAnalyticsEvent(
    isReopen ? 'complaint_reopened' : 'complaint_status_changed',
    {
      ticketId: complaintId,
      from: prevStatus,
      to: nextStatus,
      reopenCount: ticket.reopenCount,
    },
    { id: actor.id, role: actor.role }
  );

  return ticket.toObject();
}

export async function listServiceRequests(actor: AuthenticatedUser) {
  const query: Record<string, unknown> = {};
  if (actor.role === 'customer') {
    query.customerId = actor.customerId || '__none__';
  }
  return ServiceRequestModel.find(query).sort({ createdAt: -1 }).lean();
}

export async function createServiceRequest(
  input: {
    customerId?: string;
    prospectName?: string;
    prospectPhone?: string;
    areaName?: string;
    address?: string;
    type: 'new_connection' | 'plan_change' | 'disconnection' | 'shifting';
    requestedPlanId?: string;
    details: string;
  },
  actor: AuthenticatedUser
) {
  const seq = await nextSequence('serviceRequest', undefined, 1);
  const id = `SRQ-${String(seq).padStart(5, '0')}`;
  const customerId = actor.role === 'customer' ? actor.customerId : input.customerId;

  const doc = await ServiceRequestModel.create({
    id,
    customerId,
    prospectName: input.prospectName,
    prospectPhone: input.prospectPhone,
    areaName: input.areaName,
    address: input.address,
    type: input.type,
    requestedPlanId: input.requestedPlanId,
    details: input.details.trim(),
    status: 'New',
    createdBy: actor.name,
  });

  await recordAudit({
    actor,
    action: 'Service Request Created',
    entityType: 'ServiceRequest',
    entityId: id,
    summary: `Created ${input.type} request (${id})`,
  });

  return doc.toObject();
}

export async function decideServiceRequest(
  reqId: string,
  status: ServiceRequestStatus,
  decisionReason: string | undefined,
  convertToCustomer: boolean | undefined,
  actor: AuthenticatedUser
) {
  const reqDoc = await ServiceRequestModel.findOne({ id: reqId });
  if (!reqDoc) throw Errors.notFound('Service request not found.');

  reqDoc.status = status;
  reqDoc.decisionReason = decisionReason?.trim();
  reqDoc.decidedBy = actor.name;

  if (
    status === 'Approved' &&
    convertToCustomer &&
    reqDoc.type === 'new_connection' &&
    !reqDoc.convertedCustomerId &&
    reqDoc.prospectName &&
    reqDoc.prospectPhone &&
    reqDoc.areaName &&
    reqDoc.address
  ) {
    const created = await customerService.createCustomer(
      {
        name: reqDoc.prospectName,
        phone: reqDoc.prospectPhone,
        areaName: reqDoc.areaName,
        address: reqDoc.address,
        notes: `Converted from ${reqDoc.id}: ${reqDoc.details}`,
      },
      actor
    );
    reqDoc.convertedCustomerId = created.id;
  }

  await reqDoc.save();

  await recordAudit({
    actor,
    action: `Service Request ${status}`,
    entityType: 'ServiceRequest',
    entityId: reqId,
    summary: `Service request ${reqId} marked ${status}`,
    reason: decisionReason?.trim(),
  });

  return reqDoc.toObject();
}
