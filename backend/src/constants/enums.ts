export const USER_ROLES = ['admin', 'technician', 'collector', 'customer'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const PLAN_TYPES = ['internet', 'cable'] as const;
export type PlanType = (typeof PLAN_TYPES)[number];

export const CONNECTION_STATUSES = [
  'Pending Installation',
  'Active',
  'Suspended',
  'Disconnected',
] as const;
export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];

export const CUSTOMER_STATUSES = ['Active', 'Suspended', 'Archived'] as const;
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

export const BILL_STATUSES = ['Draft', 'Issued', 'Partially Paid', 'Paid', 'Void'] as const;
export type BillStatus = (typeof BILL_STATUSES)[number];

export const PAYMENT_MODES = ['Cash', 'UPI', 'Bank Transfer', 'Other'] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const COMPLAINT_STATUSES = [
  'Open',
  'Assigned',
  'In Progress',
  'Resolved',
  'Closed',
] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const COMPLAINT_PRIORITIES = ['Normal', 'Urgent'] as const;
export type ComplaintPriority = (typeof COMPLAINT_PRIORITIES)[number];

export const COMPLAINT_CATEGORIES = [
  'No Signal / No Internet',
  'No Signal/No Internet',
  'Slow Speed',
  'Billing',
  'Equipment Fault',
  'Other',
] as const;

export const COMPLAINT_CHANNELS = ['Phone', 'WhatsApp', 'Walk-in', 'Portal'] as const;
export type ComplaintChannel = (typeof COMPLAINT_CHANNELS)[number];

export const AUDIT_ENTITY_TYPES = [
  'User',
  'Customer',
  'Connection',
  'Plan',
  'Area',
  'Bill',
  'Payment',
  'Handover',
  'Complaint',
  'ServiceRequest',
  'Reminder',
  'Settings',
  'Import',
  'System',
] as const;
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

export const SERVICE_REQUEST_TYPES = [
  'new_connection',
  'plan_change',
  'disconnection',
  'shifting',
] as const;
export type ServiceRequestType = (typeof SERVICE_REQUEST_TYPES)[number];

export const SERVICE_REQUEST_STATUSES = [
  'New',
  'In Review',
  'Approved',
  'Rejected',
  'Completed',
] as const;
export type ServiceRequestStatus = (typeof SERVICE_REQUEST_STATUSES)[number];

export const REMINDER_TEMPLATES = ['Before Due', 'On Due Date', 'Overdue Follow-up'] as const;
export type ReminderTemplateName = (typeof REMINDER_TEMPLATES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Owner / Admin',
  technician: 'Field Technician',
  collector: 'Collection Agent',
  customer: 'Customer',
};
