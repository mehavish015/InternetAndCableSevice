import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  SEED_AREAS,
  SEED_AUDIT_LOG,
  SEED_BILLS,
  SEED_COMPLAINTS,
  SEED_CUSTOMERS,
  SEED_DEB_CHANNELS,
  SEED_PAYMENTS,
  SEED_PLANS,
  SEED_REMINDER_LOGS,
  SEED_SETTINGS,
  SEED_STAFF,
} from '../data/seedData';
import type {
  Area,
  AuditEntry,
  Bill,
  BillLineItem,
  BusinessSettings,
  Complaint,
  ComplaintPriority,
  ComplaintStatus,
  ConnectionStatus,
  Customer,
  DebChannel,
  Payment,
  PaymentAllocation,
  PaymentMode,
  Plan,
  PlanType,
  ReminderLogEntry,
  StaffUser,
} from '../types/ams';
import { getCurrentISTTimestamp, getTodayISTDate } from '../utils/format';

export type AppRoute =
  | 'login'
  | 'dashboard'
  | 'customers'
  | 'customer-360'
  | 'billing'
  | 'payments'
  | 'dues'
  | 'complaints'
  | 'plans'
  | 'reports'
  | 'settings'
  | 'technician';

interface AmsPersistedState {
  staff: StaffUser[];
  areas: Area[];
  plans: Plan[];
  debChannels: DebChannel[];
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
  complaints: Complaint[];
  auditLog: AuditEntry[];
  reminderLogs: ReminderLogEntry[];
  settings: BusinessSettings;
  nextCustomerSeq: number;
  nextBillSeq: number;
  nextReceiptSeq: number;
  nextComplaintSeq: number;
}

const STORAGE_KEY = 'new_amar_ams_state_v1';
const SESSION_KEY = 'new_amar_ams_session_v1';

function buildInitialState(): AmsPersistedState {
  return {
    staff: SEED_STAFF,
    areas: SEED_AREAS,
    plans: SEED_PLANS,
    debChannels: SEED_DEB_CHANNELS,
    customers: SEED_CUSTOMERS,
    bills: SEED_BILLS,
    payments: SEED_PAYMENTS,
    complaints: SEED_COMPLAINTS,
    auditLog: SEED_AUDIT_LOG,
    reminderLogs: SEED_REMINDER_LOGS,
    settings: SEED_SETTINGS,
    nextCustomerSeq: 148,
    nextBillSeq: 1406,
    nextReceiptSeq: 842,
    nextComplaintSeq: 121,
  };
}

function loadPersistedState(): AmsPersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildInitialState();
    const parsed = JSON.parse(raw) as Partial<AmsPersistedState>;
    const initial = buildInitialState();
    return {
      ...initial,
      ...parsed,
    };
  } catch {
    return buildInitialState();
  }
}

export interface AreaAggregate {
  areaId: string;
  areaName: string;
  customers: number;
  billed: number;
  collected: number;
  pending: number;
  openTickets: number;
  slaTickets: number;
  efficiency: number;
}

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

interface AmsContextValue {
  state: AmsPersistedState;
  currentUser: StaffUser | null;
  route: AppRoute;
  selectedCustomerId: string;
  preselectedPaymentCustomerId: string | null;
  duesAreaFilter: string;
  globalSearchQuery: string;
  toast: ToastState | null;
  showToast: (message: string, tone?: 'success' | 'error') => void;
  navigate: (nextRoute: AppRoute, opts?: { customerId?: string; areaFilter?: string; payCustomerId?: string }) => void;
  setGlobalSearchQuery: (q: string) => void;
  setDuesAreaFilter: (area: string) => void;
  setPreselectedPaymentCustomerId: (id: string | null) => void;

  // Auth
  login: (identifier: string, password: string) => { ok: boolean; error?: string; user?: StaffUser };
  logout: () => void;
  changeOwnPassword: (newPassword: string) => void;

  // Derived metrics
  getCustomerOutstanding: (customerId: string) => number;
  areaAggregates: AreaAggregate[];
  dashboardMetrics: {
    activeCustomers: number;
    internetLines: number;
    cableLines: number;
    openComplaints: number;
    slaOverdueComplaints: number;
    totalBilled: number;
    totalCollected: number;
    totalPending: number;
    collectionEfficiency: number;
    todayCash: number;
    todayUpi: number;
    todayTotal: number;
    customersWithDuesCount: number;
    overdue30PlusAmount: number;
  };

  // Customers & Connections
  addCustomer: (input: {
    name: string;
    phone: string;
    altPhone?: string;
    email?: string;
    areaName: string;
    address: string;
    internetPlanId?: string;
    cablePlanId?: string;
    notes?: string;
  }) => { ok: boolean; customer?: Customer; error?: string };
  updateCustomer: (customerId: string, patch: { name: string; phone: string; areaName: string; address: string; email?: string }) => void;
  archiveCustomer: (customerId: string, reason: string) => { ok: boolean; error?: string };
  restoreCustomer: (customerId: string) => void;
  addCustomerNote: (customerId: string, text: string) => void;
  addConnection: (customerId: string, input: { type: PlanType; planId: string; deviceId: string; installedAt: string; status: ConnectionStatus }) => void;
  updateConnectionStatus: (customerId: string, connectionId: string, nextStatus: ConnectionStatus, reason?: string) => void;
  updateCustomerDebChannels: (customerId: string, connectionId: string, channelIds: string[]) => void;
  importCustomersCsv: (rows: Array<{ name: string; phone: string; area: string; address: string; internetPlan?: string; cablePlan?: string; openingBalance?: number }>) => { imported: number; skipped: number };

  // Plans & Areas
  createPlan: (input: { type: PlanType; name: string; speedMbps?: number; price: number; info?: string }) => { ok: boolean; error?: string };
  togglePlanActive: (planId: string) => void;
  updatePlanPrice: (planId: string, newPrice: number) => void;
  addArea: (name: string) => { ok: boolean; error?: string };
  renameArea: (areaId: string, newName: string) => { ok: boolean; error?: string };

  // Billing
  generateDraftBills: (cycle: string) => { generated: number; existing: number; skipped: number };
  adjustDraftBill: (billId: string, deltaAmount: number, reason: string) => void;
  issueAllDrafts: (cycle: string) => number;
  voidIssuedBill: (billId: string, reason: string) => { ok: boolean; error?: string };
  extendBillDueDate: (billId: string, newDueDate: string, reason: string) => void;

  // Payments
  recordPayment: (input: {
    customerId: string;
    amount: number;
    mode: PaymentMode;
    reference: string;
    collectedBy: string;
    note?: string;
    confirmDuplicate?: boolean;
  }) => { ok: boolean; duplicateWarning?: boolean; payment?: Payment; error?: string };
  reversePayment: (paymentId: string, reason: string) => void;

  // Complaints
  createComplaint: (input: {
    customerId: string;
    category: string;
    title: string;
    description: string;
    priority: ComplaintPriority;
    channel: 'Phone' | 'WhatsApp' | 'Walk-in' | 'Portal';
    assignedTechId: string | null;
  }) => Complaint;
  assignComplaint: (complaintId: string, techId: string) => void;
  updateComplaintStatus: (complaintId: string, nextStatus: ComplaintStatus, note?: string) => void;

  // Dues & Reminders
  sendDuesReminders: (customerIds: string[], template: 'Before Due' | 'On Due Date' | 'Overdue Follow-up') => number;

  // Settings & Staff
  updateSettings: (patch: Partial<BusinessSettings>) => void;
  addStaffUser: (input: { name: string; role: 'admin' | 'technician' | 'collector'; phone: string; email: string }) => { ok: boolean; tempPassword?: string; error?: string };
  resetStaffPassword: (userId: string) => string;
  toggleStaffActive: (userId: string) => { ok: boolean; error?: string };
  unlockStaffUser: (userId: string) => void;
  resetDemoData: () => void;
}

const AmsContext = createContext<AmsContextValue | null>(null);

export const AmsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AmsPersistedState>(() => loadPersistedState());
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem(SESSION_KEY);
      if (!saved) return null;
      const { userId, expiresAt } = JSON.parse(saved) as { userId: string; expiresAt: number };
      if (Date.now() > expiresAt) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
      return userId;
    } catch {
      return null;
    }
  });
  const [route, setRoute] = useState<AppRoute>(() => {
    try {
      const saved = localStorage.getItem(SESSION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { userId: string; role?: string; expiresAt: number };
        if (Date.now() <= parsed.expiresAt) {
          return parsed.role === 'technician' ? 'technician' : 'dashboard';
        }
      }
    } catch {
      // ignore
    }
    return 'login';
  });
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('CUS-000142');
  const [preselectedPaymentCustomerId, setPreselectedPaymentCustomerId] = useState<string | null>(null);
  const [duesAreaFilter, setDuesAreaFilter] = useState<string>('all');
  const [globalSearchQuery, setGlobalSearchQuery] = useState<string>('');
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  const currentUser = useMemo(
    () => state.staff.find((s) => s.id === currentUserId && s.active) || null,
    [state.staff, currentUserId]
  );

  const showToast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = Date.now();
    setToast({ id, message, tone });
    setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 3200);
  }, []);

  const navigate = useCallback(
    (nextRoute: AppRoute, opts?: { customerId?: string; areaFilter?: string; payCustomerId?: string }) => {
      if (opts?.customerId) setSelectedCustomerId(opts.customerId);
      if (opts?.areaFilter !== undefined) setDuesAreaFilter(opts.areaFilter);
      if (opts?.payCustomerId !== undefined) setPreselectedPaymentCustomerId(opts.payCustomerId);

      // RBAC guard: Technicians can only access technician workspace or login
      if (currentUser?.role === 'technician' && nextRoute !== 'technician' && nextRoute !== 'login') {
        showToast('Access denied: Technicians can only view assigned jobs.', 'error');
        setRoute('technician');
        return;
      }
      setRoute(nextRoute);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [currentUser, showToast]
  );

  const appendAudit = (
    prev: AmsPersistedState,
    entry: Omit<AuditEntry, 'id' | 'timestamp' | 'user' | 'userRole'>,
    actorOverride?: StaffUser
  ): AuditEntry[] => {
    const actor = actorOverride || currentUser || prev.staff[0];
    const nextEntry: AuditEntry = {
      id: `AUD-${String(prev.auditLog.length + 1).padStart(3, '0')}`,
      timestamp: getCurrentISTTimestamp(),
      user: actor.name,
      userRole: actor.roleLabel,
      ...entry,
    };
    return [nextEntry, ...prev.auditLog];
  };

  // --- Auth ---
  const login = useCallback(
    (identifier: string, password: string) => {
      const cleanId = identifier.trim().toLowerCase();
      const user = state.staff.find(
        (u) => u.phone.toLowerCase() === cleanId || u.email.toLowerCase() === cleanId
      );

      if (!user || !user.active) {
        return { ok: false, error: 'Invalid login details. Please check your phone/email and password.' };
      }

      if (user.lockedUntil && Date.now() < user.lockedUntil) {
        const minsLeft = Math.ceil((user.lockedUntil - Date.now()) / 60000);
        return {
          ok: false,
          error: `Account temporarily locked after 5 failed attempts. Try again in ${minsLeft} min or contact Admin.`,
        };
      }

      if (user.password !== password) {
        const attempts = user.failedAttempts + 1;
        const lock = attempts >= 5 ? Date.now() + 15 * 60 * 1000 : null;
        setState((prev) => ({
          ...prev,
          staff: prev.staff.map((u) =>
            u.id === user.id ? { ...u, failedAttempts: attempts, lockedUntil: lock } : u
          ),
          auditLog: lock
            ? appendAudit(
                prev,
                {
                  action: 'Account Locked',
                  entityType: 'User',
                  entityId: user.id,
                  summary: `${user.name} locked for 15 mins after 5 failed logins`,
                },
                user
              )
            : prev.auditLog,
        }));
        if (lock) {
          return { ok: false, error: 'Account locked for 15 minutes after 5 failed login attempts.' };
        }
        return { ok: false, error: 'Invalid login details. Please check your phone/email and password.' };
      }

      setState((prev) => ({
        ...prev,
        staff: prev.staff.map((u) =>
          u.id === user.id ? { ...u, failedAttempts: 0, lockedUntil: null } : u
        ),
        auditLog: appendAudit(
          prev,
          {
            action: 'User Login',
            entityType: 'User',
            entityId: user.id,
            summary: `${user.name} signed in (${user.roleLabel})`,
          },
          user
        ),
      }));

      setCurrentUserId(user.id);
      try {
        localStorage.setItem(
          SESSION_KEY,
          JSON.stringify({ userId: user.id, role: user.role, expiresAt: Date.now() + 8 * 60 * 60 * 1000 })
        );
      } catch {
        // ignore
      }
      setRoute(user.role === 'technician' ? 'technician' : 'dashboard');
      return { ok: true, user };
    },
    [state.staff]
  );

  const logout = useCallback(() => {
    setCurrentUserId(null);
    localStorage.removeItem(SESSION_KEY);
    setRoute('login');
  }, []);

  const changeOwnPassword = useCallback(
    (newPassword: string) => {
      if (!currentUser) return;
      setState((prev) => ({
        ...prev,
        staff: prev.staff.map((u) =>
          u.id === currentUser.id ? { ...u, password: newPassword, mustChangePassword: false } : u
        ),
        auditLog: appendAudit(prev, {
          action: 'Password Changed',
          entityType: 'User',
          entityId: currentUser.id,
          summary: `${currentUser.name} updated their password`,
        }),
      }));
      showToast('Password updated successfully');
    },
    [currentUser, showToast]
  );

  // --- Derived Financial & Operational Reconciliation ---
  const getCustomerOutstanding = useCallback(
    (customerId: string): number => {
      return state.bills
        .filter((b) => b.customerId === customerId && (b.status === 'Issued' || b.status === 'Partially Paid'))
        .reduce((sum, b) => sum + Math.max(0, b.planAmount - b.paidAmount), 0);
    },
    [state.bills]
  );

  const areaAggregates: AreaAggregate[] = useMemo(() => {
    return state.areas.map((area) => {
      const liveCustomers = state.customers.filter((c) => c.areaName === area.name && c.status !== 'Archived');
      const livePending = state.bills
        .filter((b) => b.areaName === area.name && (b.status === 'Issued' || b.status === 'Partially Paid'))
        .reduce((sum, b) => sum + Math.max(0, b.planAmount - b.paidAmount), 0);

      const liveDecBilled = state.bills
        .filter((b) => b.areaName === area.name && b.cycle === state.settings.currentCycle && b.status !== 'Void')
        .reduce((sum, b) => sum + b.planAmount, 0);

      const liveDecCollected = state.payments
        .filter((p) => p.areaName === area.name && !p.reversed && p.paymentDate.endsWith('/12/2026'))
        .reduce((sum, p) => sum + p.amount, 0);

      const openAreaComplaints = state.complaints.filter(
        (c) => c.areaName === area.name && c.status !== 'Resolved' && c.status !== 'Closed'
      );
      const slaCount = openAreaComplaints.filter((c) => c.slaOverdue).length;

      const customers = area.baselineCustomers + liveCustomers.length;
      const billed = area.baselineBilled + liveDecBilled;
      const collected = area.baselineCollected + liveDecCollected;
      const pending = Math.max(0, area.baselinePending + livePending);
      const efficiency = billed > 0 ? Math.min(100, Number(((collected / billed) * 100).toFixed(1))) : 0;

      return {
        areaId: area.id,
        areaName: area.name,
        customers,
        billed,
        collected,
        pending,
        openTickets: openAreaComplaints.length,
        slaTickets: slaCount,
        efficiency,
      };
    });
  }, [state.areas, state.customers, state.bills, state.payments, state.complaints, state.settings.currentCycle]);

  const dashboardMetrics = useMemo(() => {
    const activeCustomers = areaAggregates.reduce((s, a) => s + a.customers, 0);
    const totalBilled = areaAggregates.reduce((s, a) => s + a.billed, 0);
    const totalCollected = areaAggregates.reduce((s, a) => s + a.collected, 0);
    const totalPending = areaAggregates.reduce((s, a) => s + a.pending, 0);
    const collectionEfficiency = totalBilled > 0 ? Number(((totalCollected / totalBilled) * 100).toFixed(1)) : 0;

    const baselineInternet = state.areas.reduce((s, a) => s + a.baselineInternetLines, 0);
    const baselineCable = state.areas.reduce((s, a) => s + a.baselineCableLines, 0);
    let liveInternet = 0;
    let liveCable = 0;
    state.customers.forEach((c) => {
      if (c.status === 'Archived') return;
      c.connections.forEach((conn) => {
        if (conn.status === 'Active') {
          if (conn.type === 'internet') liveInternet += 1;
          else liveCable += 1;
        }
      });
    });

    const openComplaintsList = state.complaints.filter((c) => c.status !== 'Resolved' && c.status !== 'Closed');
    const slaOverdueComplaints = openComplaintsList.filter((c) => c.slaOverdue).length;

    const todayStr = getTodayISTDate();
    const todayPayments = state.payments.filter((p) => !p.reversed && p.paymentDate === todayStr);
    // Baseline today collections prior to the two seeded 02/12 receipts (7,900 Cash + 4,750 UPI)
    const todayLiveCash = todayPayments.filter((p) => p.mode === 'Cash').reduce((s, p) => s + p.amount, 0);
    const todayLiveUpi = todayPayments.filter((p) => p.mode !== 'Cash').reduce((s, p) => s + p.amount, 0);
    const todayCash = 7900 + todayLiveCash;
    const todayUpi = 4750 + todayLiveUpi;

    const liveDueCustomers = state.customers.filter((c) => c.status !== 'Archived' && getCustomerOutstanding(c.id) > 0).length;
    const customersWithDuesCount = 74 + liveDueCustomers; // 74 baseline + 4 live = 78

    const live30Plus = state.bills
      .filter((b) => (b.status === 'Issued' || b.status === 'Partially Paid') && b.daysPastDue > 30)
      .reduce((s, b) => s + Math.max(0, b.planAmount - b.paidAmount), 0);
    const overdue30PlusAmount = 17000 + live30Plus; // 17,000 + 600 + 850 = 18,450

    return {
      activeCustomers,
      internetLines: baselineInternet + liveInternet,
      cableLines: baselineCable + liveCable,
      openComplaints: openComplaintsList.length,
      slaOverdueComplaints,
      totalBilled,
      totalCollected,
      totalPending,
      collectionEfficiency,
      todayCash,
      todayUpi,
      todayTotal: todayCash + todayUpi,
      customersWithDuesCount,
      overdue30PlusAmount,
    };
  }, [areaAggregates, state.areas, state.customers, state.complaints, state.payments, state.bills, getCustomerOutstanding]);

  // --- Customers & Connections ---
  const addCustomer = useCallback(
    (input: {
      name: string;
      phone: string;
      altPhone?: string;
      email?: string;
      areaName: string;
      address: string;
      internetPlanId?: string;
      cablePlanId?: string;
      notes?: string;
    }) => {
      const cleanPhone = input.phone.replace(/\D/g, '');
      if (cleanPhone.length !== 10) {
        return { ok: false, error: 'Primary phone must be a valid 10-digit Indian mobile number.' };
      }
      const area = state.areas.find((a) => a.name === input.areaName) || state.areas[0];
      const custId = `CUS-${String(state.nextCustomerSeq).padStart(6, '0')}`;
      const today = getTodayISTDate();
      const connections: Customer['connections'] = [];

      if (input.internetPlanId) {
        const plan = state.plans.find((p) => p.id === input.internetPlanId);
        if (plan) {
          connections.push({
            id: `CON-${state.nextCustomerSeq}-A`,
            type: 'internet',
            planId: plan.id,
            planName: plan.speedLabel ? `${plan.speedLabel} Fiber` : plan.name,
            price: plan.price,
            deviceId: `ONT: NEW-${state.nextCustomerSeq}`,
            installedAt: today,
            serviceAddress: input.address.trim(),
            status: 'Active',
            statusHistory: [{ from: null, to: 'Active', date: today, user: currentUser?.name || 'Rajesh Patil' }],
          });
        }
      }
      if (input.cablePlanId) {
        const plan = state.plans.find((p) => p.id === input.cablePlanId);
        if (plan) {
          connections.push({
            id: `CON-${state.nextCustomerSeq}-B`,
            type: 'cable',
            planId: plan.id,
            planName: plan.name,
            price: plan.price,
            deviceId: `DEB STB: 4092${state.nextCustomerSeq}`,
            installedAt: today,
            serviceAddress: input.address.trim(),
            status: 'Active',
            selectedChannelIds: [],
            statusHistory: [{ from: null, to: 'Active', date: today, user: currentUser?.name || 'Rajesh Patil' }],
          });
        }
      }

      const newCustomer: Customer = {
        id: custId,
        name: input.name.trim(),
        phone: cleanPhone,
        altPhone: input.altPhone?.trim(),
        email: input.email?.trim(),
        areaId: area.id,
        areaName: area.name,
        address: input.address.trim(),
        status: 'Active',
        creditBalance: 0,
        createdAt: today,
        connections,
        notes: input.notes?.trim()
          ? [{ id: `NOTE-${Date.now()}`, text: input.notes.trim(), author: currentUser?.name || 'Rajesh Patil', createdAt: today }]
          : [],
      };

      setState((prev) => ({
        ...prev,
        customers: [newCustomer, ...prev.customers],
        nextCustomerSeq: prev.nextCustomerSeq + 1,
        auditLog: appendAudit(prev, {
          action: 'Customer Created',
          entityType: 'Customer',
          entityId: custId,
          summary: `Created ${newCustomer.name} (${area.name})`,
        }),
      }));
      showToast(`Created ${custId}`);
      return { ok: true, customer: newCustomer };
    },
    [state.areas, state.nextCustomerSeq, state.plans, currentUser, showToast]
  );

  const updateCustomer = useCallback(
    (customerId: string, patch: { name: string; phone: string; areaName: string; address: string; email?: string }) => {
      const area = state.areas.find((a) => a.name === patch.areaName);
      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customerId
            ? {
                ...c,
                name: patch.name.trim(),
                phone: patch.phone.replace(/\D/g, ''),
                areaId: area ? area.id : c.areaId,
                areaName: patch.areaName,
                address: patch.address.trim(),
                email: patch.email?.trim(),
              }
            : c
        ),
        auditLog: appendAudit(prev, {
          action: 'Customer Edited',
          entityType: 'Customer',
          entityId: customerId,
          summary: `Updated profile for ${patch.name.trim()}`,
        }),
      }));
      showToast(`Updated ${customerId}`);
    },
    [state.areas, showToast]
  );

  const archiveCustomer = useCallback(
    (customerId: string, reason: string) => {
      if (!reason.trim()) {
        return { ok: false, error: 'A mandatory reason is required to archive a customer.' };
      }
      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customerId ? { ...c, status: 'Archived', archivedReason: reason.trim() } : c
        ),
        auditLog: appendAudit(prev, {
          action: 'Customer Archived',
          entityType: 'Customer',
          entityId: customerId,
          summary: `Archived ${customerId}`,
          reason: reason.trim(),
        }),
      }));
      showToast(`Archived ${customerId}`);
      return { ok: true };
    },
    [showToast]
  );

  const restoreCustomer = useCallback(
    (customerId: string) => {
      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customerId ? { ...c, status: 'Active', archivedReason: undefined } : c
        ),
        auditLog: appendAudit(prev, {
          action: 'Customer Restored',
          entityType: 'Customer',
          entityId: customerId,
          summary: `Restored ${customerId} to Active`,
        }),
      }));
      showToast(`Restored ${customerId}`);
    },
    [showToast]
  );

  const addCustomerNote = useCallback(
    (customerId: string, text: string) => {
      if (!text.trim()) return;
      const today = getTodayISTDate();
      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customerId
            ? {
                ...c,
                notes: [
                  { id: `NOTE-${Date.now()}`, text: text.trim(), author: currentUser?.name || 'Rajesh Patil', createdAt: today },
                  ...c.notes,
                ],
              }
            : c
        ),
      }));
      showToast('Added customer note');
    },
    [currentUser, showToast]
  );

  const addConnection = useCallback(
    (customerId: string, input: { type: PlanType; planId: string; deviceId: string; installedAt: string; status: ConnectionStatus }) => {
      const plan = state.plans.find((p) => p.id === input.planId);
      const customer = state.customers.find((c) => c.id === customerId);
      if (!plan || !customer) return;

      const newConn: Customer['connections'][number] = {
        id: `CON-${Date.now().toString().slice(-5)}`,
        type: input.type,
        planId: plan.id,
        planName: plan.type === 'internet' && plan.speedLabel ? `${plan.speedLabel} ${plan.name}` : plan.name,
        price: plan.price,
        deviceId: input.deviceId.trim() || (input.type === 'internet' ? 'ONT: ZTE-F670L' : 'DEB STB: Pending'),
        installedAt: input.installedAt || getTodayISTDate(),
        serviceAddress: customer.address,
        status: input.status,
        selectedChannelIds: input.type === 'cable' ? [] : undefined,
        statusHistory: [{ from: null, to: input.status, date: getTodayISTDate(), user: currentUser?.name || 'Rajesh Patil' }],
      };

      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customerId ? { ...c, connections: [...c.connections, newConn] } : c
        ),
        auditLog: appendAudit(prev, {
          action: 'Connection Added',
          entityType: 'Connection',
          entityId: newConn.id,
          summary: `Added ${newConn.planName} to ${customer.name}`,
        }),
      }));
      showToast(`Added ${newConn.planName} to ${customer.name}`);
    },
    [state.plans, state.customers, currentUser, showToast]
  );

  const updateConnectionStatus = useCallback(
    (customerId: string, connectionId: string, nextStatus: ConnectionStatus, reason?: string) => {
      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) => {
          if (c.id !== customerId) return c;
          return {
            ...c,
            connections: c.connections.map((conn) => {
              if (conn.id !== connectionId) return conn;
              return {
                ...conn,
                status: nextStatus,
                statusHistory: [
                  ...conn.statusHistory,
                  {
                    from: conn.status,
                    to: nextStatus,
                    date: getTodayISTDate(),
                    user: currentUser?.name || 'Rajesh Patil',
                    reason,
                  },
                ],
              };
            }),
          };
        }),
        auditLog: appendAudit(prev, {
          action: 'Connection Status Changed',
          entityType: 'Connection',
          entityId: connectionId,
          summary: `Connection ${connectionId} → ${nextStatus}`,
          reason,
        }),
      }));
      showToast(`Connection status updated to ${nextStatus}`);
    },
    [currentUser, showToast]
  );

  const updateCustomerDebChannels = useCallback(
    (customerId: string, connectionId: string, channelIds: string[]) => {
      setState((prev) => {
        const selectedChannels = prev.debChannels.filter((ch) => channelIds.includes(ch.id));
        const addonSum = selectedChannels.reduce((s, ch) => s + ch.price, 0);
        return {
          ...prev,
          customers: prev.customers.map((c) => {
            if (c.id !== customerId) return c;
            return {
              ...c,
              connections: c.connections.map((conn) => {
                if (conn.id !== connectionId) return conn;
                const basePlan = prev.plans.find((p) => p.id === conn.planId);
                const basePrice = basePlan ? basePlan.price : 350;
                return {
                  ...conn,
                  selectedChannelIds: channelIds,
                  price: basePrice + addonSum,
                };
              }),
            };
          }),
          auditLog: appendAudit(prev, {
            action: 'DEB Channels Updated',
            entityType: 'Connection',
            entityId: connectionId,
            summary: `Updated ${selectedChannels.length} DEB add-on channels for ${customerId}`,
          }),
        };
      });
      showToast('Updated DEB Cable channels for next cycle');
    },
    [showToast]
  );

  const importCustomersCsv = useCallback(
    (
      rows: Array<{
        name: string;
        phone: string;
        area: string;
        address: string;
        internetPlan?: string;
        cablePlan?: string;
        openingBalance?: number;
      }>
    ) => {
      let imported = 0;
      let skipped = 0;
      const today = getTodayISTDate();

      setState((prev) => {
        let seq = prev.nextCustomerSeq;
        let billSeq = prev.nextBillSeq;
        const existingPhones = new Set(prev.customers.map((c) => c.phone));
        const addedCustomers: Customer[] = [];
        const addedOpeningBills: Bill[] = [];

        rows.forEach((r) => {
          const cleanPhone = r.phone.replace(/\D/g, '');
          if (!r.name.trim() || cleanPhone.length !== 10 || existingPhones.has(cleanPhone)) {
            skipped += 1;
            return;
          }
          existingPhones.add(cleanPhone);
          const area = prev.areas.find((a) => a.name.toLowerCase() === r.area.trim().toLowerCase()) || prev.areas[0];
          const custId = `CUS-${String(seq).padStart(6, '0')}`;
          const conns: Customer['connections'] = [];
          if (r.internetPlan) {
            const p = prev.plans.find((pl) => pl.type === 'internet' && pl.name.toLowerCase().includes(r.internetPlan!.toLowerCase())) || prev.plans[0];
            conns.push({
              id: `CON-${seq}-A`,
              type: 'internet',
              planId: p.id,
              planName: p.speedLabel ? `${p.speedLabel} ${p.name}` : p.name,
              price: p.price,
              deviceId: `ONT: IMP-${seq}`,
              installedAt: today,
              serviceAddress: r.address.trim() || area.name,
              status: 'Active',
              statusHistory: [{ from: null, to: 'Active', date: today, user: 'CSV Import' }],
            });
          }
          if (r.cablePlan) {
            const p = prev.plans.find((pl) => pl.type === 'cable' && pl.name.toLowerCase().includes(r.cablePlan!.toLowerCase())) || prev.plans[4];
            conns.push({
              id: `CON-${seq}-B`,
              type: 'cable',
              planId: p.id,
              planName: p.name,
              price: p.price,
              deviceId: `DEB STB: 4093${seq}`,
              installedAt: today,
              serviceAddress: r.address.trim() || area.name,
              status: 'Active',
              statusHistory: [{ from: null, to: 'Active', date: today, user: 'CSV Import' }],
            });
          }

          addedCustomers.push({
            id: custId,
            name: r.name.trim(),
            phone: cleanPhone,
            areaId: area.id,
            areaName: area.name,
            address: r.address.trim() || area.name,
            status: 'Active',
            creditBalance: 0,
            createdAt: today,
            connections: conns,
            notes: [],
          });

          if (r.openingBalance && r.openingBalance > 0) {
            addedOpeningBills.push({
              id: `${prev.settings.billPrefix}${billSeq}`,
              customerId: custId,
              customerName: r.name.trim(),
              areaName: area.name,
              cycle: 'Opening Balance',
              issueDate: today,
              dueDate: today,
              servicesSummary: 'Opening Balance (Legacy Migration)',
              breakdown: [{ label: 'Migrated Opening Balance', amount: r.openingBalance }],
              planAmount: r.openingBalance,
              carriedForward: 0,
              paidAmount: 0,
              status: 'Issued',
              daysPastDue: 15,
            });
            billSeq += 1;
          }

          seq += 1;
          imported += 1;
        });

        return {
          ...prev,
          customers: [...addedCustomers, ...prev.customers],
          bills: [...addedOpeningBills, ...prev.bills],
          nextCustomerSeq: seq,
          nextBillSeq: billSeq,
          auditLog: appendAudit(prev, {
            action: 'CSV Import Completed',
            entityType: 'Import',
            entityId: `IMP-${Date.now().toString().slice(-4)}`,
            summary: `Imported ${imported} customers (${skipped} skipped/duplicate)`,
          }),
        };
      });

      showToast(`Imported ${imported} customer records${skipped > 0 ? ` (${skipped} skipped)` : ''}`);
      return { imported, skipped };
    },
    [showToast]
  );

  // --- Plans & Areas ---
  const createPlan = useCallback(
    (input: { type: PlanType; name: string; speedMbps?: number; price: number; info?: string }) => {
      if (!input.name.trim() || input.price <= 0) {
        return { ok: false, error: 'Plan name and positive monthly price are required.' };
      }
      const duplicate = state.plans.some(
        (p) => p.type === input.type && p.name.toLowerCase() === input.name.trim().toLowerCase()
      );
      if (duplicate) {
        return { ok: false, error: 'A plan with this name already exists for this service type.' };
      }
      const newPlan: Plan = {
        id: `PLN-${input.type === 'internet' ? 'INT' : 'CAB'}-${Date.now().toString().slice(-4)}`,
        name: input.name.trim(),
        type: input.type,
        speedMbps: input.type === 'internet' ? input.speedMbps || 100 : undefined,
        speedLabel: input.type === 'internet' ? `${input.speedMbps || 100} Mbps` : undefined,
        info: input.type === 'cable' ? input.info || 'Custom DEB Cable Pack' : undefined,
        price: input.price,
        active: true,
        priceHistory: [],
      };
      setState((prev) => ({
        ...prev,
        plans: [...prev.plans, newPlan],
        auditLog: appendAudit(prev, {
          action: 'Plan Created',
          entityType: 'Plan',
          entityId: newPlan.id,
          summary: `Created ${newPlan.name} (₹${newPlan.price}/mo)`,
        }),
      }));
      showToast(`Created ${newPlan.name}`);
      return { ok: true };
    },
    [state.plans, showToast]
  );

  const togglePlanActive = useCallback(
    (planId: string) => {
      setState((prev) => {
        const target = prev.plans.find((p) => p.id === planId);
        if (!target) return prev;
        return {
          ...prev,
          plans: prev.plans.map((p) => (p.id === planId ? { ...p, active: !p.active } : p)),
          auditLog: appendAudit(prev, {
            action: target.active ? 'Plan Deactivated' : 'Plan Activated',
            entityType: 'Plan',
            entityId: planId,
            summary: `${target.name} marked ${target.active ? 'Inactive' : 'Active'}`,
          }),
        };
      });
      showToast('Updated plan status');
    },
    [showToast]
  );

  const updatePlanPrice = useCallback(
    (planId: string, newPrice: number) => {
      if (newPrice <= 0) return;
      setState((prev) => {
        const target = prev.plans.find((p) => p.id === planId);
        if (!target) return prev;
        return {
          ...prev,
          plans: prev.plans.map((p) =>
            p.id === planId
              ? {
                  ...p,
                  price: newPrice,
                  priceHistory: [
                    ...p.priceHistory,
                    {
                      oldPrice: p.price,
                      newPrice,
                      changedAt: getCurrentISTTimestamp(),
                      changedBy: currentUser?.name || 'Rajesh Patil',
                    },
                  ],
                }
              : p
          ),
          auditLog: appendAudit(prev, {
            action: 'Plan Price Updated',
            entityType: 'Plan',
            entityId: planId,
            summary: `${target.name}: ₹${target.price} → ₹${newPrice} (future bills only)`,
          }),
        };
      });
      showToast('Updated plan price for future billing cycles');
    },
    [currentUser, showToast]
  );

  const addArea = useCallback(
    (name: string) => {
      const clean = name.trim();
      if (!clean) return { ok: false, error: 'Area name is required.' };
      if (state.areas.some((a) => a.name.toLowerCase() === clean.toLowerCase())) {
        return { ok: false, error: 'This area already exists.' };
      }
      const newArea: Area = {
        id: `AREA-${String(state.areas.length + 1).padStart(2, '0')}`,
        name: clean,
        baselineCustomers: 0,
        baselineInternetLines: 0,
        baselineCableLines: 0,
        baselineBilled: 0,
        baselineCollected: 0,
        baselinePending: 0,
      };
      setState((prev) => ({
        ...prev,
        areas: [...prev.areas, newArea],
        auditLog: appendAudit(prev, {
          action: 'Area Added',
          entityType: 'Area',
          entityId: newArea.id,
          summary: `Added service area ${clean}`,
        }),
      }));
      showToast(`Added area ${clean}`);
      return { ok: true };
    },
    [state.areas, showToast]
  );

  const renameArea = useCallback(
    (areaId: string, newName: string) => {
      const clean = newName.trim();
      if (!clean) return { ok: false, error: 'Area name cannot be empty.' };
      const oldArea = state.areas.find((a) => a.id === areaId);
      if (!oldArea) return { ok: false, error: 'Area not found.' };

      setState((prev) => ({
        ...prev,
        areas: prev.areas.map((a) => (a.id === areaId ? { ...a, name: clean } : a)),
        customers: prev.customers.map((c) => (c.areaId === areaId ? { ...c, areaName: clean } : c)),
        bills: prev.bills.map((b) => (b.areaName === oldArea.name ? { ...b, areaName: clean } : b)),
        complaints: prev.complaints.map((cmp) => (cmp.areaName === oldArea.name ? { ...cmp, areaName: clean } : cmp)),
        auditLog: appendAudit(prev, {
          action: 'Area Renamed',
          entityType: 'Area',
          entityId: areaId,
          summary: `Renamed "${oldArea.name}" → "${clean}"`,
        }),
      }));
      showToast(`Renamed area to ${clean}`);
      return { ok: true };
    },
    [state.areas, showToast]
  );

  // --- Billing ---
  const generateDraftBills = useCallback(
    (cycle: string) => {
      let generated = 0;
      let existing = 0;
      let skipped = 0;

      setState((prev) => {
        let seq = prev.nextBillSeq;
        const newBills: Bill[] = [];
        const dueDayStr = String(prev.settings.defaultDueDay).padStart(2, '0');
        const cycleMonthPart = cycle.startsWith('Nov') ? '11' : cycle.startsWith('Oct') ? '10' : '12';
        const dueDate = `${dueDayStr}/${cycleMonthPart}/2026`;
        const issueDate = `01/${cycleMonthPart}/2026`;

        const creditDeductions = new Map<string, number>();

        prev.customers.forEach((c) => {
          if (c.status === 'Archived') {
            skipped += 1;
            return;
          }
          const activeConns = c.connections.filter((conn) => conn.status === 'Active');
          if (activeConns.length === 0) {
            skipped += 1;
            return;
          }
          const alreadyExists = prev.bills.some(
            (b) => b.customerId === c.id && b.cycle === cycle && b.status !== 'Void'
          );
          if (alreadyExists) {
            existing += 1;
            return;
          }

          const breakdown: BillLineItem[] = activeConns.map((conn) => ({
            label: conn.planName,
            amount: conn.price,
            connectionId: conn.id,
          }));
          const rawTotal = breakdown.reduce((s, item) => s + item.amount, 0);
          const creditApplied = Math.min(rawTotal, c.creditBalance);
          if (creditApplied > 0) {
            breakdown.push({ label: 'Advance Credit Applied', amount: -creditApplied, isAdjustment: true });
            creditDeductions.set(c.id, creditApplied);
          }
          const planAmount = Math.max(0, rawTotal - creditApplied);
          const carried = prev.bills
            .filter((b) => b.customerId === c.id && (b.status === 'Issued' || b.status === 'Partially Paid'))
            .reduce((s, b) => s + Math.max(0, b.planAmount - b.paidAmount), 0);

          newBills.push({
            id: `${prev.settings.billPrefix}${seq}`,
            customerId: c.id,
            customerName: c.name,
            areaName: c.areaName,
            cycle,
            issueDate,
            dueDate,
            servicesSummary: activeConns.map((conn) => conn.planName).join(' + '),
            breakdown,
            planAmount,
            carriedForward: carried,
            paidAmount: 0,
            status: planAmount === 0 ? 'Paid' : 'Draft',
            daysPastDue: 0,
          });
          seq += 1;
          generated += 1;
        });

        const updatedCustomers = creditDeductions.size > 0
          ? prev.customers.map((c) => {
              const used = creditDeductions.get(c.id);
              return used ? { ...c, creditBalance: Math.max(0, c.creditBalance - used) } : c;
            })
          : prev.customers;

        return {
          ...prev,
          customers: updatedCustomers,
          bills: [...newBills, ...prev.bills],
          nextBillSeq: seq,
          auditLog:
            generated > 0
              ? appendAudit(prev, {
                  action: 'Draft Bills Generated',
                  entityType: 'Bill',
                  entityId: cycle,
                  summary: `${cycle}: ${generated} generated, ${existing} already existed, ${skipped} skipped`,
                })
              : prev.auditLog,
        };
      });

      showToast(
        generated > 0
          ? `Generated ${generated} new draft bills (${existing} existing, ${skipped} skipped)`
          : `Cycle checked: ${existing} bills already generated, 0 duplicates`
      );
      return { generated, existing, skipped };
    },
    [showToast]
  );

  const adjustDraftBill = useCallback(
    (billId: string, deltaAmount: number, reason: string) => {
      if (!reason.trim()) return;
      setState((prev) => ({
        ...prev,
        bills: prev.bills.map((b) => {
          if (b.id !== billId || b.status !== 'Draft') return b;
          const nextPlanAmount = Math.max(0, b.planAmount + deltaAmount);
          return {
            ...b,
            planAmount: nextPlanAmount,
            breakdown: [
              ...b.breakdown,
              {
                label: `Adjustment (${reason.trim()})`,
                amount: deltaAmount,
                isAdjustment: true,
                reason: reason.trim(),
              },
            ],
          };
        }),
        auditLog: appendAudit(prev, {
          action: 'Draft Bill Adjusted',
          entityType: 'Bill',
          entityId: billId,
          summary: `Adjusted ${billId} by ₹${deltaAmount}`,
          reason: reason.trim(),
        }),
      }));
      showToast(`Adjusted ${billId} and logged reason`);
    },
    [showToast]
  );

  const issueAllDrafts = useCallback(
    (cycle: string) => {
      let count = 0;
      setState((prev) => {
        const nextBills = prev.bills.map((b) => {
          if (b.cycle === cycle && b.status === 'Draft') {
            count += 1;
            return { ...b, status: 'Issued' as const };
          }
          return b;
        });
        return {
          ...prev,
          bills: nextBills,
          auditLog:
            count > 0
              ? appendAudit(prev, {
                  action: 'Bills Issued',
                  entityType: 'Bill',
                  entityId: cycle,
                  summary: `Issued ${count} draft bills for ${cycle}`,
                })
              : prev.auditLog,
        };
      });
      showToast(count > 0 ? `Issued ${count} draft bills` : 'All bills are already issued');
      return count;
    },
    [showToast]
  );

  const voidIssuedBill = useCallback(
    (billId: string, reason: string) => {
      if (!reason.trim()) {
        return { ok: false, error: 'A mandatory audit reason is required to void a bill.' };
      }
      const bill = state.bills.find((b) => b.id === billId);
      if (!bill) return { ok: false, error: 'Bill not found.' };
      if (bill.paidAmount > 0) {
        return { ok: false, error: 'Cannot void a bill with allocated payments. Reverse those payments first.' };
      }
      setState((prev) => ({
        ...prev,
        bills: prev.bills.map((b) =>
          b.id === billId ? { ...b, status: 'Void', voidReason: reason.trim() } : b
        ),
        auditLog: appendAudit(prev, {
          action: 'Bill Voided',
          entityType: 'Bill',
          entityId: billId,
          summary: `Voided ${billId} (${bill.customerName})`,
          reason: reason.trim(),
        }),
      }));
      showToast(`Voided ${billId} (audited)`);
      return { ok: true };
    },
    [state.bills, showToast]
  );

  const extendBillDueDate = useCallback(
    (billId: string, newDueDate: string, reason: string) => {
      setState((prev) => ({
        ...prev,
        bills: prev.bills.map((b) =>
          b.id === billId ? { ...b, dueDate: newDueDate, daysPastDue: 0, dueExtensionReason: reason.trim() } : b
        ),
        auditLog: appendAudit(prev, {
          action: 'Due Date Extended',
          entityType: 'Bill',
          entityId: billId,
          summary: `Extended due date on ${billId} to ${newDueDate}`,
          reason: reason.trim(),
        }),
      }));
      showToast(`Extended due date on ${billId}`);
    },
    [showToast]
  );

  // --- Payments (FIFO Allocation & Reversal) ---
  const recordPayment = useCallback(
    (input: {
      customerId: string;
      amount: number;
      mode: PaymentMode;
      reference: string;
      collectedBy: string;
      note?: string;
      confirmDuplicate?: boolean;
    }) => {
      if (!input.amount || input.amount <= 0) {
        return { ok: false, error: 'Payment amount must be greater than ₹0.' };
      }
      if ((input.mode === 'UPI' || input.mode === 'Bank Transfer') && !input.reference.trim()) {
        return { ok: false, error: `Transaction reference (UTR) is required for ${input.mode}.` };
      }
      const customer = state.customers.find((c) => c.id === input.customerId);
      if (!customer) return { ok: false, error: 'Customer not found.' };
      if (customer.status === 'Archived') {
        return { ok: false, error: 'Cannot record payment against an archived customer. Restore the customer first.' };
      }

      // 2-minute duplicate payment guard (FR-PAY-04)
      if (!input.confirmDuplicate) {
        const twoMinsAgo = Date.now() - 2 * 60 * 1000;
        const recentDup = state.payments.find(
          (p) =>
            !p.reversed &&
            p.customerId === input.customerId &&
            p.amount === input.amount &&
            p.mode === input.mode &&
            p.createdAtMs >= twoMinsAgo
        );
        if (recentDup) {
          return {
            ok: false,
            duplicateWarning: true,
            error: `A ${input.mode} payment of ₹${input.amount.toLocaleString('en-IN')} for ${customer.name} was just recorded (${recentDup.receiptNo}). Confirm to record another.`,
          };
        }
      }

      let createdPayment: Payment | undefined;

      setState((prev) => {
        const receiptNo = `${prev.settings.receiptPrefix}${String(prev.nextReceiptSeq).padStart(6, '0')}`;
        const payId = `PAY-${String(prev.nextReceiptSeq).padStart(6, '0')}`;

        // FIFO allocation to oldest Issued / Partially Paid bills
        let remaining = input.amount;
        const allocations: PaymentAllocation[] = [];

        const eligibleBillIds = prev.bills
          .filter((b) => b.customerId === input.customerId && (b.status === 'Issued' || b.status === 'Partially Paid'))
          .sort((a, b) => b.daysPastDue - a.daysPastDue || a.id.localeCompare(b.id))
          .map((b) => b.id);

        const nextBills = prev.bills.map((b) => ({ ...b }));
        eligibleBillIds.forEach((bId) => {
          if (remaining <= 0) return;
          const target = nextBills.find((x) => x.id === bId);
          if (!target) return;
          const unpaid = Math.max(0, target.planAmount - target.paidAmount);
          if (unpaid <= 0) return;
          const alloc = Math.min(remaining, unpaid);
          target.paidAmount += alloc;
          target.status = target.paidAmount >= target.planAmount ? 'Paid' : 'Partially Paid';
          remaining -= alloc;
          allocations.push({ billId: target.id, cycle: target.cycle, allocatedAmount: alloc });
        });

        const nextCustomers = prev.customers.map((c) =>
          c.id === input.customerId ? { ...c, creditBalance: c.creditBalance + remaining } : c
        );

        createdPayment = {
          id: payId,
          receiptNo,
          customerId: customer.id,
          customerName: customer.name,
          areaName: customer.areaName,
          amount: input.amount,
          mode: input.mode,
          reference: input.reference.trim(),
          collectedBy: input.collectedBy,
          paymentDate: getTodayISTDate(),
          createdAtMs: Date.now(),
          note: input.note?.trim(),
          allocations,
          creditAdded: remaining,
          reversed: false,
        };

        return {
          ...prev,
          bills: nextBills,
          customers: nextCustomers,
          payments: [createdPayment, ...prev.payments],
          nextReceiptSeq: prev.nextReceiptSeq + 1,
          auditLog: appendAudit(prev, {
            action: 'Payment Recorded',
            entityType: 'Payment',
            entityId: receiptNo,
            summary: `${receiptNo} • ₹${input.amount.toLocaleString('en-IN')} ${input.mode} (${customer.name})`,
          }),
        };
      });

      if (createdPayment) {
        showToast(`Issued ${createdPayment.receiptNo} for ₹${input.amount.toLocaleString('en-IN')}`);
      }
      return { ok: true, payment: createdPayment };
    },
    [state.customers, state.payments, showToast]
  );

  const reversePayment = useCallback(
    (paymentId: string, reason: string) => {
      if (!reason.trim()) return;
      setState((prev) => {
        const target = prev.payments.find((p) => p.id === paymentId || p.receiptNo === paymentId);
        if (!target || target.reversed) return prev;

        const nextBills = prev.bills.map((b) => {
          const alloc = target.allocations.find((a) => a.billId === b.id);
          if (!alloc) return b;
          const nextPaid = Math.max(0, b.paidAmount - alloc.allocatedAmount);
          return {
            ...b,
            paidAmount: nextPaid,
            status: nextPaid === 0 ? ('Issued' as const) : ('Partially Paid' as const),
          };
        });

        const nextCustomers = prev.customers.map((c) =>
          c.id === target.customerId
            ? { ...c, creditBalance: Math.max(0, c.creditBalance - target.creditAdded) }
            : c
        );

        return {
          ...prev,
          bills: nextBills,
          customers: nextCustomers,
          payments: prev.payments.map((p) =>
            p.id === target.id
              ? {
                  ...p,
                  reversed: true,
                  reversalReason: reason.trim(),
                  reversedAt: getCurrentISTTimestamp(),
                }
              : p
          ),
          auditLog: appendAudit(prev, {
            action: 'Payment Reversed',
            entityType: 'Payment',
            entityId: target.receiptNo,
            summary: `Reversed ${target.receiptNo} (₹${target.amount.toLocaleString('en-IN')})`,
            reason: reason.trim(),
          }),
        };
      });
      showToast('Reversed payment and restored customer dues');
    },
    [showToast]
  );

  // --- Complaints ---
  const createComplaint = useCallback(
    (input: {
      customerId: string;
      category: string;
      title: string;
      description: string;
      priority: ComplaintPriority;
      channel: 'Phone' | 'WhatsApp' | 'Walk-in' | 'Portal';
      assignedTechId: string | null;
    }) => {
      const cust = state.customers.find((c) => c.id === input.customerId) || state.customers[0];
      const tech = input.assignedTechId ? state.staff.find((s) => s.id === input.assignedTechId) || null : null;
      const ticketId = `${state.settings.ticketPrefix}${String(state.nextComplaintSeq).padStart(6, '0')}`;
      const nowStr = getCurrentISTTimestamp();
      const status: ComplaintStatus = tech ? 'Assigned' : 'Open';

      const newTicket: Complaint = {
        id: ticketId,
        customerId: cust.id,
        customerName: cust.name,
        customerPhone: `+91${cust.phone}`,
        customerAddress: cust.address,
        areaName: cust.areaName,
        category: input.category,
        title: input.title.trim() || input.category,
        description: input.description.trim() || input.category,
        channel: input.channel,
        priority: input.priority,
        slaOverdue: false,
        assignedTechId: tech ? tech.id : null,
        assignedTechName: tech ? tech.name : null,
        status,
        loggedAt: nowStr,
        meta: `Logged ${nowStr.split(' ')[1]} ${nowStr.split(' ')[2]} • ${cust.connections[0]?.planName || 'Service Line'}`,
        reopenCount: 0,
        history: [
          { action: 'Ticket Logged', user: currentUser?.name || 'Rajesh Patil', at: nowStr },
          ...(tech ? [{ action: `Assigned to ${tech.name}`, user: currentUser?.name || 'Rajesh Patil', at: nowStr }] : []),
        ],
      };

      setState((prev) => ({
        ...prev,
        complaints: [newTicket, ...prev.complaints],
        nextComplaintSeq: prev.nextComplaintSeq + 1,
        auditLog: appendAudit(prev, {
          action: tech ? 'Complaint Logged & Assigned' : 'Complaint Logged',
          entityType: 'Complaint',
          entityId: ticketId,
          summary: `${ticketId} (${cust.name})${tech ? ` → ${tech.name}` : ''}`,
        }),
      }));
      showToast(`Created ${ticketId}${tech ? ` and assigned to ${tech.name}` : ''}`);
      return newTicket;
    },
    [state.customers, state.staff, state.settings.ticketPrefix, state.nextComplaintSeq, currentUser, showToast]
  );

  const assignComplaint = useCallback(
    (complaintId: string, techId: string) => {
      const tech = state.staff.find((s) => s.id === techId && s.active);
      if (!tech) return;
      const nowStr = getCurrentISTTimestamp();
      setState((prev) => ({
        ...prev,
        complaints: prev.complaints.map((c) =>
          c.id === complaintId
            ? {
                ...c,
                assignedTechId: tech.id,
                assignedTechName: tech.name,
                status: c.status === 'Open' ? 'Assigned' : c.status,
                history: [...c.history, { action: `Assigned to ${tech.name}`, user: currentUser?.name || 'Rajesh Patil', at: nowStr }],
              }
            : c
        ),
        auditLog: appendAudit(prev, {
          action: 'Complaint Assigned',
          entityType: 'Complaint',
          entityId: complaintId,
          summary: `${complaintId} → ${tech.name}`,
        }),
      }));
      showToast(`Assigned ${complaintId} to ${tech.name}`);
    },
    [state.staff, currentUser, showToast]
  );

  const updateComplaintStatus = useCallback(
    (complaintId: string, nextStatus: ComplaintStatus, note?: string) => {
      const nowStr = getCurrentISTTimestamp();
      setState((prev) => ({
        ...prev,
        complaints: prev.complaints.map((c) => {
          if (c.id !== complaintId) return c;
          const isReopen = (c.status === 'Resolved' || c.status === 'Closed') && nextStatus === 'Open';
          return {
            ...c,
            status: nextStatus,
            resolutionNote: nextStatus === 'Resolved' ? note?.trim() || c.resolutionNote : c.resolutionNote,
            reopenCount: isReopen ? c.reopenCount + 1 : c.reopenCount,
            history: [
              ...c.history,
              {
                action: isReopen ? 'Complaint Reopened' : `Marked ${nextStatus}`,
                user: currentUser?.name || 'Staff',
                at: nowStr,
                note: note?.trim(),
              },
            ],
          };
        }),
        auditLog: appendAudit(prev, {
          action: `Complaint ${nextStatus}`,
          entityType: 'Complaint',
          entityId: complaintId,
          summary: `${complaintId} marked ${nextStatus}`,
          reason: note?.trim(),
        }),
      }));
      showToast(`Updated ${complaintId} to ${nextStatus}`);
    },
    [currentUser, showToast]
  );

  // --- Reminders ---
  const sendDuesReminders = useCallback(
    (customerIds: string[], template: 'Before Due' | 'On Due Date' | 'Overdue Follow-up') => {
      const nowStr = getCurrentISTTimestamp();
      let sentCount = 0;

      setState((prev) => {
        const newLogs: ReminderLogEntry[] = [];
        customerIds.forEach((cid) => {
          const cust = prev.customers.find((c) => c.id === cid);
          if (!cust) return;
          const amt = prev.bills
            .filter((b) => b.customerId === cid && (b.status === 'Issued' || b.status === 'Partially Paid'))
            .reduce((s, b) => s + Math.max(0, b.planAmount - b.paidAmount), 0);
          if (amt <= 0) return;

          const tplRaw =
            template === 'Before Due'
              ? prev.settings.reminderTemplates.beforeDue
              : template === 'On Due Date'
                ? prev.settings.reminderTemplates.onDue
                : prev.settings.reminderTemplates.overdue;

          const preview = tplRaw
            .replace('{{name}}', cust.name)
            .replace('{{amount}}', amt.toLocaleString('en-IN'))
            .replace('{{dueDate}}', `10/12/2026`)
            .replace('{{upiId}}', prev.settings.upiId);

          newLogs.push({
            id: `REM-${Date.now()}-${sentCount}`,
            customerId: cust.id,
            customerName: cust.name,
            phone: cust.phone,
            amount: amt,
            template,
            channel: 'WhatsApp',
            sentBy: currentUser?.name || 'Rajesh Patil',
            sentAt: nowStr,
            messagePreview: preview,
          });
          sentCount += 1;
        });

        return {
          ...prev,
          reminderLogs: [...newLogs, ...prev.reminderLogs],
        };
      });

      showToast(`Prepared WhatsApp payment reminders for ${sentCount} customer${sentCount === 1 ? '' : 's'}`);
      return sentCount;
    },
    [currentUser, showToast]
  );

  // --- Settings & Staff ---
  const updateSettings = useCallback(
    (patch: Partial<BusinessSettings>) => {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
        auditLog: appendAudit(prev, {
          action: 'Settings Updated',
          entityType: 'Settings',
          entityId: 'BusinessRules',
          summary: 'Updated business rules and billing configuration',
        }),
      }));
      showToast('Saved business settings (audited)');
    },
    [showToast]
  );

  const addStaffUser = useCallback(
    (input: { name: string; role: 'admin' | 'technician' | 'collector'; phone: string; email: string }) => {
      const cleanPhone = input.phone.replace(/\D/g, '');
      if (cleanPhone.length !== 10) {
        return { ok: false, error: 'Staff phone must be a 10-digit mobile number.' };
      }
      if (state.staff.some((s) => s.phone === cleanPhone)) {
        return { ok: false, error: 'A staff account with this phone already exists.' };
      }
      const tempPassword = `Amar#${cleanPhone.slice(-4)}`;
      const roleLabel =
        input.role === 'admin' ? 'Owner / Admin' : input.role === 'technician' ? 'Field Technician' : 'Collection Agent';
      const newUser: StaffUser = {
        id: `USR-${String(state.staff.length + 1).padStart(3, '0')}`,
        name: input.name.trim(),
        role: input.role,
        roleLabel,
        phone: cleanPhone,
        email: input.email.trim(),
        password: tempPassword,
        active: true,
        mustChangePassword: true,
        failedAttempts: 0,
        lockedUntil: null,
      };
      setState((prev) => ({
        ...prev,
        staff: [...prev.staff, newUser],
        auditLog: appendAudit(prev, {
          action: 'Staff Account Created',
          entityType: 'User',
          entityId: newUser.id,
          summary: `Created ${newUser.name} (${roleLabel})`,
        }),
      }));
      showToast(`Created staff account for ${newUser.name} (Temp password: ${tempPassword})`);
      return { ok: true, tempPassword };
    },
    [state.staff, showToast]
  );

  const resetStaffPassword = useCallback(
    (userId: string) => {
      const target = state.staff.find((s) => s.id === userId);
      const tempPassword = `Amar#${Math.floor(1000 + Math.random() * 9000)}`;
      setState((prev) => ({
        ...prev,
        staff: prev.staff.map((u) =>
          u.id === userId
            ? { ...u, password: tempPassword, mustChangePassword: true, failedAttempts: 0, lockedUntil: null }
            : u
        ),
        auditLog: appendAudit(prev, {
          action: 'Password Reset',
          entityType: 'User',
          entityId: userId,
          summary: `Temporary password issued for ${target?.name || userId}`,
        }),
      }));
      showToast(`Temporary password issued (${tempPassword}); user must change at next login`);
      return tempPassword;
    },
    [state.staff, showToast]
  );

  const toggleStaffActive = useCallback(
    (userId: string) => {
      const target = state.staff.find((s) => s.id === userId);
      if (!target) return { ok: false, error: 'User not found.' };
      if (target.id === currentUser?.id) {
        return { ok: false, error: 'You cannot deactivate your own active session.' };
      }
      if (target.active && target.role === 'technician') {
        const openJobs = state.complaints.filter(
          (c) => c.assignedTechId === userId && c.status !== 'Resolved' && c.status !== 'Closed'
        );
        if (openJobs.length > 0) {
          return {
            ok: false,
            error: `Reassign ${openJobs.length} open complaint(s) from ${target.name} before deactivating.`,
          };
        }
      }
      setState((prev) => ({
        ...prev,
        staff: prev.staff.map((u) => (u.id === userId ? { ...u, active: !u.active } : u)),
        auditLog: appendAudit(prev, {
          action: target.active ? 'Staff Deactivated' : 'Staff Activated',
          entityType: 'User',
          entityId: userId,
          summary: `${target.name} marked ${target.active ? 'Inactive' : 'Active'}`,
        }),
      }));
      showToast(`${target.name} ${target.active ? 'deactivated' : 'activated'}`);
      return { ok: true };
    },
    [state.staff, state.complaints, currentUser, showToast]
  );

  const unlockStaffUser = useCallback(
    (userId: string) => {
      const target = state.staff.find((s) => s.id === userId);
      setState((prev) => ({
        ...prev,
        staff: prev.staff.map((u) => (u.id === userId ? { ...u, failedAttempts: 0, lockedUntil: null } : u)),
        auditLog: appendAudit(prev, {
          action: 'Account Unlocked',
          entityType: 'User',
          entityId: userId,
          summary: `Admin unlocked ${target?.name || userId}`,
        }),
      }));
      showToast(`Unlocked ${target?.name || userId}`);
    },
    [state.staff, showToast]
  );

  const resetDemoData = useCallback(() => {
    const fresh = buildInitialState();
    setState(fresh);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    showToast('Restored initial demo ledger data');
  }, [showToast]);

  const value: AmsContextValue = {
    state,
    currentUser,
    route,
    selectedCustomerId,
    preselectedPaymentCustomerId,
    duesAreaFilter,
    globalSearchQuery,
    toast,
    showToast,
    navigate,
    setGlobalSearchQuery,
    setDuesAreaFilter,
    setPreselectedPaymentCustomerId,
    login,
    logout,
    changeOwnPassword,
    getCustomerOutstanding,
    areaAggregates,
    dashboardMetrics,
    addCustomer,
    updateCustomer,
    archiveCustomer,
    restoreCustomer,
    addCustomerNote,
    addConnection,
    updateConnectionStatus,
    updateCustomerDebChannels,
    importCustomersCsv,
    createPlan,
    togglePlanActive,
    updatePlanPrice,
    addArea,
    renameArea,
    generateDraftBills,
    adjustDraftBill,
    issueAllDrafts,
    voidIssuedBill,
    extendBillDueDate,
    recordPayment,
    reversePayment,
    createComplaint,
    assignComplaint,
    updateComplaintStatus,
    sendDuesReminders,
    updateSettings,
    addStaffUser,
    resetStaffPassword,
    toggleStaffActive,
    unlockStaffUser,
    resetDemoData,
  };

  return <AmsContext.Provider value={value}>{children}</AmsContext.Provider>;
};

export function useAms(): AmsContextValue {
  const ctx = useContext(AmsContext);
  if (!ctx) throw new Error('useAms must be used inside AmsProvider');
  return ctx;
}
