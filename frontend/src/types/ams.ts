export type UserRole = 'admin' | 'technician' | 'collector';

export interface StaffUser {
  id: string;
  name: string;
  role: UserRole;
  roleLabel: string;
  phone: string;
  email: string;
  password?: string;
  active: boolean;
  mustChangePassword?: boolean;
  failedAttempts: number;
  lockedUntil: number | null;
  assignedAreas?: string[];
}

export interface Area {
  id: string;
  name: string;
  baselineCustomers: number;
  baselineInternetLines: number;
  baselineCableLines: number;
  baselineBilled: number;
  baselineCollected: number;
  baselinePending: number;
}

export type PlanType = 'internet' | 'cable';

export interface Plan {
  id: string;
  name: string;
  type: PlanType;
  speedMbps?: number;
  speedLabel?: string;
  info?: string;
  price: number;
  active: boolean;
  priceHistory: { oldPrice: number; newPrice: number; changedAt: string; changedBy: string }[];
}

export interface DebChannel {
  id: string;
  name: string;
  category: string;
  price: number;
}

export type ConnectionStatus = 'Pending Installation' | 'Active' | 'Suspended' | 'Disconnected';

export interface Connection {
  id: string;
  type: PlanType;
  planId: string;
  planName: string;
  price: number;
  deviceId: string;
  installedAt: string;
  serviceAddress: string;
  status: ConnectionStatus;
  selectedChannelIds?: string[];
  statusHistory: {
    from: ConnectionStatus | null;
    to: ConnectionStatus;
    date: string;
    user: string;
    reason?: string;
  }[];
}

export interface CustomerNote {
  id: string;
  text: string;
  author: string;
  createdAt: string;
}

export interface Customer {
  id: string; // e.g., CUS-000142
  name: string;
  phone: string;
  altPhone?: string;
  email?: string;
  areaId: string;
  areaName: string;
  address: string;
  status: 'Active' | 'Suspended' | 'Archived';
  archivedReason?: string;
  creditBalance: number;
  connections: Connection[];
  notes: CustomerNote[];
  createdAt: string;
  version?: number;
}

export type BillStatus = 'Draft' | 'Issued' | 'Partially Paid' | 'Paid' | 'Void';

export interface BillLineItem {
  label: string;
  amount: number;
  connectionId?: string;
  isAdjustment?: boolean;
  reason?: string;
}

export interface Bill {
  id: string; // e.g., INV-2026-1401
  customerId: string;
  customerName: string;
  areaName: string;
  cycle: string; // e.g., Dec 2026
  issueDate: string; // DD/MM/YYYY
  dueDate: string; // DD/MM/YYYY
  servicesSummary: string;
  breakdown: BillLineItem[];
  planAmount: number;
  carriedForward: number;
  paidAmount: number;
  status: BillStatus;
  daysPastDue: number;
  voidReason?: string;
  dueExtensionReason?: string;
}

export type PaymentMode = 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';

export interface PaymentAllocation {
  billId: string;
  cycle: string;
  allocatedAmount: number;
}

export interface Payment {
  id: string; // e.g., PAY-000841
  receiptNo: string; // e.g., RCP-2026-000841
  customerId: string;
  customerName: string;
  areaName: string;
  amount: number;
  mode: PaymentMode;
  reference: string;
  collectedBy: string;
  paymentDate: string; // DD/MM/YYYY
  createdAtMs: number;
  note?: string;
  allocations: PaymentAllocation[];
  creditAdded: number;
  reversed: boolean;
  reversalReason?: string;
  reversedAt?: string;
}

export type ComplaintStatus = 'Open' | 'Assigned' | 'In Progress' | 'Resolved' | 'Closed';
export type ComplaintPriority = 'Normal' | 'Urgent';

export interface Complaint {
  id: string; // e.g., CMP-000118
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  areaName: string;
  category: string;
  title: string;
  description: string;
  channel: 'Phone' | 'WhatsApp' | 'Walk-in' | 'Portal';
  priority: ComplaintPriority;
  slaOverdue: boolean;
  assignedTechId: string | null;
  assignedTechName: string | null;
  status: ComplaintStatus;
  loggedAt: string;
  meta: string;
  resolutionNote?: string;
  reopenCount: number;
  history: {
    action: string;
    user: string;
    at: string;
    note?: string;
  }[];
}

export interface ReminderLogEntry {
  id: string;
  customerId: string;
  customerName: string;
  phone: string;
  amount: number;
  template: 'Before Due' | 'On Due Date' | 'Overdue Follow-up';
  channel: 'WhatsApp' | 'SMS';
  sentBy: string;
  sentAt: string;
  messagePreview: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  user: string;
  userRole: string;
  action: string;
  entityType: 'User' | 'Customer' | 'Connection' | 'Plan' | 'Area' | 'Bill' | 'Payment' | 'Complaint' | 'Settings' | 'Import';
  entityId: string;
  summary: string;
  reason?: string;
}

export interface BusinessSettings {
  businessName: string;
  address: string;
  contactPhone: string;
  billPrefix: string;
  receiptPrefix: string;
  ticketPrefix: string;
  defaultDueDay: number;
  overdueThresholdDays: number;
  complaintSlaHours: number;
  upiId: string;
  currentCycle: string;
  reminderTemplates: {
    beforeDue: string;
    onDue: string;
    overdue: string;
  };
}
