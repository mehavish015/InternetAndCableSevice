import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  API_ORIGIN,
  ApiError,
  type BackendHealthStatus,
  apiRequest,
  clearAuthSession,
  fetchAllPages,
  loadAuthSession,
  probeBackendHealth,
  saveAuthSession,
} from '../api/client';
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
import { formatINR, getCurrentISTTimestamp, getTodayISTDate } from '../utils/format';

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

export type BackendMode = 'checking' | 'live' | 'demo';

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

function buildEmptyLiveState(): AmsPersistedState {
  return {
    staff: [],
    areas: [],
    plans: [],
    debChannels: [],
    customers: [],
    bills: [],
    payments: [],
    complaints: [],
    auditLog: [],
    reminderLogs: [],
    settings: SEED_SETTINGS,
    nextCustomerSeq: 1,
    nextBillSeq: 1,
    nextReceiptSeq: 1,
    nextComplaintSeq: 1,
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

export interface DashboardMetrics {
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
}

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

interface LoginResponseData {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user: StaffUser;
}

interface AreaApiRow extends Area {
  areaId?: string;
  areaName?: string;
  customers?: number;
  billed?: number;
  collected?: number;
  pending?: number;
  openTickets?: number;
  slaTickets?: number;
  efficiency?: number;
}

interface AmsContextValue {
  state: AmsPersistedState;
  currentUser: StaffUser | null;
  route: AppRoute;
  backendMode: BackendMode;
  backendHealth: BackendHealthStatus;
  syncing: boolean;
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
  refreshData: () => Promise<void>;
  retryBackendConnection: () => Promise<BackendMode>;

  // Auth
  login: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string; user?: StaffUser }>;
  logout: () => Promise<void>;
  changeOwnPassword: (newPassword: string, currentPassword?: string) => Promise<{ ok: boolean; error?: string }>;

  // Derived metrics
  getCustomerOutstanding: (customerId: string) => number;
  areaAggregates: AreaAggregate[];
  dashboardMetrics: DashboardMetrics;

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
    confirmDuplicatePhone?: boolean;
  }) => Promise<{ ok: boolean; customer?: Customer; duplicateWarning?: boolean; error?: string }>;
  updateCustomer: (
    customerId: string,
    patch: { name: string; phone: string; areaName: string; address: string; email?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  archiveCustomer: (customerId: string, reason: string) => Promise<{ ok: boolean; error?: string }>;
  restoreCustomer: (customerId: string) => Promise<void>;
  addCustomerNote: (customerId: string, text: string) => Promise<void>;
  addConnection: (
    customerId: string,
    input: { type: PlanType; planId: string; deviceId: string; installedAt: string; status: ConnectionStatus }
  ) => Promise<void>;
  updateConnectionStatus: (
    customerId: string,
    connectionId: string,
    nextStatus: ConnectionStatus,
    reason?: string
  ) => Promise<void>;
  updateCustomerDebChannels: (customerId: string, connectionId: string, channelIds: string[]) => Promise<void>;
  importCustomersCsv: (
    rows: Array<{
      name: string;
      phone: string;
      area: string;
      address: string;
      internetPlan?: string;
      cablePlan?: string;
      openingBalance?: number;
    }>
  ) => Promise<{ imported: number; skipped: number }>;

  // Plans & Areas
  createPlan: (input: {
    type: PlanType;
    name: string;
    speedMbps?: number;
    price: number;
    info?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  togglePlanActive: (planId: string) => Promise<void>;
  updatePlanPrice: (planId: string, newPrice: number) => Promise<void>;
  addArea: (name: string) => Promise<{ ok: boolean; error?: string }>;
  renameArea: (areaId: string, newName: string) => Promise<{ ok: boolean; error?: string }>;

  // Billing
  generateDraftBills: (cycle: string) => Promise<{ generated: number; existing: number; skipped: number }>;
  adjustDraftBill: (billId: string, deltaAmount: number, reason: string) => Promise<void>;
  issueAllDrafts: (cycle: string) => Promise<number>;
  voidIssuedBill: (billId: string, reason: string) => Promise<{ ok: boolean; error?: string }>;
  extendBillDueDate: (billId: string, newDueDate: string, reason: string) => Promise<void>;

  // Payments
  recordPayment: (input: {
    customerId: string;
    amount: number;
    mode: PaymentMode;
    reference: string;
    collectedBy: string;
    note?: string;
    confirmDuplicate?: boolean;
  }) => Promise<{ ok: boolean; duplicateWarning?: boolean; payment?: Payment; error?: string }>;
  reversePayment: (paymentId: string, reason: string) => Promise<void>;

  // Complaints
  createComplaint: (input: {
    customerId: string;
    category: string;
    title: string;
    description: string;
    priority: ComplaintPriority;
    channel: 'Phone' | 'WhatsApp' | 'Walk-in' | 'Portal';
    assignedTechId: string | null;
  }) => Promise<Complaint | null>;
  assignComplaint: (complaintId: string, techId: string) => Promise<void>;
  updateComplaintStatus: (complaintId: string, nextStatus: ComplaintStatus, note?: string) => Promise<void>;

  // Dues & Reminders
  sendDuesReminders: (
    customerIds: string[],
    template: 'Before Due' | 'On Due Date' | 'Overdue Follow-up'
  ) => Promise<number>;

  // Settings & Staff
  updateSettings: (patch: Partial<BusinessSettings>) => Promise<void>;
  addStaffUser: (input: {
    name: string;
    role: 'admin' | 'technician' | 'collector';
    phone: string;
    email: string;
  }) => Promise<{ ok: boolean; tempPassword?: string; error?: string }>;
  resetStaffPassword: (userId: string) => Promise<string>;
  toggleStaffActive: (userId: string) => Promise<{ ok: boolean; error?: string }>;
  unlockStaffUser: (userId: string) => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const AmsContext = createContext<AmsContextValue | null>(null);

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export const AmsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [backendMode, setBackendMode] = useState<BackendMode>('checking');
  const [backendHealth, setBackendHealth] = useState<BackendHealthStatus>({
    reachable: false,
    dbConnected: false,
    configuredBaseUrl: API_ORIGIN,
  });
  const [syncing, setSyncing] = useState(false);

  const [state, setState] = useState<AmsPersistedState>(() => loadPersistedState());
  const [liveCurrentUser, setLiveCurrentUser] = useState<StaffUser | null>(null);
  const [liveDashboard, setLiveDashboard] = useState<{
    dashboardMetrics: DashboardMetrics;
    areaAggregates: AreaAggregate[];
  } | null>(null);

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

  const showToast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = Date.now();
    setToast({ id, message, tone });
    setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 3200);
  }, []);

  const syncAllFromBackend = useCallback(
    async (userOverride?: StaffUser | null) => {
      const actor = userOverride ?? liveCurrentUser;
      if (!actor) return;

      setSyncing(true);
      try {
        if (actor.role === 'technician') {
          const complaints = await fetchAllPages<Complaint>('/complaints', 200);
          setState((prev) => ({
            ...buildEmptyLiveState(),
            settings: prev.settings,
            complaints,
          }));
          setLiveDashboard(null);
          return;
        }

        if (actor.role === 'collector') {
          const [areasRes, plansRes, debRes, customers, bills, payments] = await Promise.all([
            apiRequest<AreaApiRow[]>('/areas'),
            apiRequest<Plan[]>('/plans?type=all&active=all'),
            apiRequest<DebChannel[]>('/plans/deb-channels'),
            fetchAllPages<Customer>('/customers', 100),
            fetchAllPages<Bill>('/bills', 200),
            fetchAllPages<Payment>('/payments?includeReversed=true', 200),
          ]);

          setState((prev) => ({
            ...buildEmptyLiveState(),
            settings: prev.settings,
            areas: areasRes.data,
            plans: plansRes.data,
            debChannels: debRes.data,
            customers,
            bills,
            payments,
          }));
          setLiveDashboard(null);
          return;
        }

        // Admin role: sync full operational state
        const [
          staffRes,
          areasRes,
          plansRes,
          debRes,
          customers,
          bills,
          payments,
          complaints,
          settingsRes,
          auditRes,
          remindersRes,
          dashboardRes,
        ] = await Promise.all([
          apiRequest<StaffUser[]>('/staff?active=all'),
          apiRequest<AreaApiRow[]>('/areas'),
          apiRequest<Plan[]>('/plans?type=all&active=all'),
          apiRequest<DebChannel[]>('/plans/deb-channels'),
          fetchAllPages<Customer>('/customers?includeArchived=true', 100),
          fetchAllPages<Bill>('/bills', 200),
          fetchAllPages<Payment>('/payments?includeReversed=true', 200),
          fetchAllPages<Complaint>('/complaints', 200),
          apiRequest<BusinessSettings>('/settings'),
          apiRequest<AuditEntry[]>('/audit?page=1&limit=100'),
          apiRequest<ReminderLogEntry[]>('/reminders'),
          apiRequest<{ dashboardMetrics: DashboardMetrics; areaAggregates: AreaAggregate[] }>('/reports/dashboard'),
        ]);

        setState({
          staff: staffRes.data,
          areas: areasRes.data,
          plans: plansRes.data,
          debChannels: debRes.data,
          customers,
          bills,
          payments,
          complaints,
          auditLog: auditRes.data,
          reminderLogs: remindersRes.data,
          settings: settingsRes.data,
          nextCustomerSeq: customers.length + 1,
          nextBillSeq: bills.length + 1,
          nextReceiptSeq: payments.length + 1,
          nextComplaintSeq: complaints.length + 1,
        });
        setLiveDashboard(dashboardRes.data);

        if (customers.length > 0 && !customers.some((c) => c.id === selectedCustomerId)) {
          setSelectedCustomerId(customers[0].id);
        }
      } catch (err) {
        showToast(getErrorMessage(err, 'Failed to synchronize data from backend'), 'error');
      } finally {
        setSyncing(false);
      }
    },
    [liveCurrentUser, selectedCustomerId, showToast]
  );

  const initializeConnection = useCallback(async (): Promise<BackendMode> => {
    setBackendMode('checking');
    const health = await probeBackendHealth();
    setBackendHealth(health);

    const shouldUseLive = health.reachable || API_ORIGIN.length > 0;
    if (!shouldUseLive) {
      setBackendMode('demo');
      setState(loadPersistedState());
      setLiveCurrentUser(null);
      setLiveDashboard(null);
      return 'demo';
    }

    setBackendMode('live');
    const authSession = loadAuthSession<StaffUser>();
    if (authSession?.accessToken && health.dbConnected) {
      try {
        const meRes = await apiRequest<{ user: StaffUser }>('/auth/me');
        const user = meRes.data.user;
        setLiveCurrentUser(user);
        saveAuthSession({ ...authSession, user });
        setRoute((prev) => (prev === 'login' ? (user.role === 'technician' ? 'technician' : 'dashboard') : prev));
        await syncAllFromBackend(user);
      } catch {
        clearAuthSession();
        setLiveCurrentUser(null);
        setRoute('login');
      }
    } else {
      setLiveCurrentUser(null);
      setRoute('login');
    }
    return 'live';
  }, [syncAllFromBackend]);

  useEffect(() => {
    void initializeConnection();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Only persist to demo localStorage when running in demo mode
  useEffect(() => {
    if (backendMode !== 'demo') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state, backendMode]);

  const currentUser = useMemo(() => {
    if (backendMode === 'live') {
      return liveCurrentUser && liveCurrentUser.active ? liveCurrentUser : null;
    }
    return state.staff.find((s) => s.id === currentUserId && s.active) || null;
  }, [backendMode, liveCurrentUser, state.staff, currentUserId]);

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
      user: actor?.name || 'System',
      userRole: actor?.roleLabel || 'Staff',
      ...entry,
    };
    return [nextEntry, ...prev.auditLog];
  };

  // --- Auth ---
  const login = useCallback(
    async (identifier: string, password: string) => {
      if (backendMode === 'live') {
        if (backendHealth.reachable && !backendHealth.dbConnected) {
          return {
            ok: false,
            error: 'Backend server is running, but MongoDB is disconnected. Check MONGODB_URI on the server.',
          };
        }
        try {
          const res = await apiRequest<LoginResponseData>('/auth/login', {
            method: 'POST',
            skipAuth: true,
            body: JSON.stringify({ identifier, password }),
          });
          const { accessToken, refreshToken, expiresAt, user } = res.data;
          saveAuthSession({ accessToken, refreshToken, expiresAt, user });
          setLiveCurrentUser(user);
          await syncAllFromBackend(user);
          setRoute(user.role === 'technician' ? 'technician' : 'dashboard');
          return { ok: true, user };
        } catch (err) {
          return {
            ok: false,
            error: getErrorMessage(err, 'Invalid login details. Please check your phone/email and password.'),
          };
        }
      }

      // Demo mode fallback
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
    [backendMode, backendHealth, state.staff, syncAllFromBackend]
  );

  const logout = useCallback(async () => {
    if (backendMode === 'live') {
      try {
        await apiRequest('/auth/logout', { method: 'POST' });
      } catch {
        // ignore network errors on logout
      }
      clearAuthSession();
      setLiveCurrentUser(null);
      setLiveDashboard(null);
      setState(buildEmptyLiveState());
      setRoute('login');
      return;
    }

    setCurrentUserId(null);
    localStorage.removeItem(SESSION_KEY);
    setRoute('login');
  }, [backendMode]);

  const changeOwnPassword = useCallback(
    async (newPassword: string, currentPassword?: string) => {
      if (!currentUser) return { ok: false, error: 'Not signed in.' };

      if (backendMode === 'live') {
        try {
          const res = await apiRequest<{ user: StaffUser }>('/auth/change-password', {
            method: 'POST',
            body: JSON.stringify({
              newPassword,
              ...(currentPassword ? { currentPassword } : {}),
            }),
          });
          const updatedUser = res.data.user;
          setLiveCurrentUser(updatedUser);
          const session = loadAuthSession<StaffUser>();
          if (session) saveAuthSession({ ...session, user: updatedUser });
          showToast('Password updated successfully');
          return { ok: true };
        } catch (err) {
          const msg = getErrorMessage(err, 'Could not update password.');
          showToast(msg, 'error');
          return { ok: false, error: msg };
        }
      }

      if (!currentUser.mustChangePassword && currentPassword && currentUser.password !== currentPassword) {
        const msg = 'Current password is incorrect.';
        showToast(msg, 'error');
        return { ok: false, error: msg };
      }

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
      return { ok: true };
    },
    [backendMode, currentUser, showToast]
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

  const computedAreaAggregates: AreaAggregate[] = useMemo(() => {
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

  const areaAggregates = useMemo(() => {
    if (backendMode === 'live' && liveDashboard?.areaAggregates) {
      return liveDashboard.areaAggregates;
    }
    return computedAreaAggregates;
  }, [backendMode, liveDashboard, computedAreaAggregates]);

  const computedDashboardMetrics: DashboardMetrics = useMemo(() => {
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
    const todayLiveCash = todayPayments.filter((p) => p.mode === 'Cash').reduce((s, p) => s + p.amount, 0);
    const todayLiveUpi = todayPayments.filter((p) => p.mode !== 'Cash').reduce((s, p) => s + p.amount, 0);
    const todayCash = 7900 + todayLiveCash;
    const todayUpi = 4750 + todayLiveUpi;

    const liveDueCustomers = state.customers.filter((c) => c.status !== 'Archived' && getCustomerOutstanding(c.id) > 0).length;
    const customersWithDuesCount = 74 + liveDueCustomers;

    const live30Plus = state.bills
      .filter((b) => (b.status === 'Issued' || b.status === 'Partially Paid') && b.daysPastDue > 30)
      .reduce((s, b) => s + Math.max(0, b.planAmount - b.paidAmount), 0);
    const overdue30PlusAmount = 17000 + live30Plus;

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

  const dashboardMetrics = useMemo(() => {
    if (backendMode === 'live' && liveDashboard?.dashboardMetrics) {
      return liveDashboard.dashboardMetrics;
    }
    return computedDashboardMetrics;
  }, [backendMode, liveDashboard, computedDashboardMetrics]);

  // --- Customers & Connections ---
  const addCustomer = useCallback(
    async (input: {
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
    }) => {
      if (backendMode === 'live') {
        try {
          const res = await apiRequest<Customer>('/customers', {
            method: 'POST',
            body: JSON.stringify({
              name: input.name,
              phone: input.phone,
              altPhone: input.altPhone || undefined,
              email: input.email || undefined,
              areaName: input.areaName,
              address: input.address,
              internetPlanId: input.internetPlanId || undefined,
              cablePlanId: input.cablePlanId || undefined,
              notes: input.notes || undefined,
              ...(input.confirmDuplicatePhone ? { confirmDuplicatePhone: true } : {}),
            }),
          });
          await syncAllFromBackend();
          showToast(`Created ${res.data.id}`);
          return { ok: true, customer: res.data };
        } catch (err) {
          if (err instanceof ApiError && err.code === 'DUPLICATE_WARNING') {
            return { ok: false, duplicateWarning: true, error: err.message };
          }
          return { ok: false, error: getErrorMessage(err, 'Could not create customer.') };
        }
      }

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
    [backendMode, state.areas, state.nextCustomerSeq, state.plans, currentUser, showToast, syncAllFromBackend]
  );

  const updateCustomer = useCallback(
    async (customerId: string, patch: { name: string; phone: string; areaName: string; address: string; email?: string }) => {
      if (backendMode === 'live') {
        try {
          const existing = state.customers.find((c) => c.id === customerId);
          await apiRequest(`/customers/${customerId}`, {
            method: 'PATCH',
            body: JSON.stringify({
              name: patch.name,
              phone: patch.phone,
              areaName: patch.areaName,
              address: patch.address,
              ...(patch.email ? { email: patch.email } : {}),
              ...(existing?.version ? { version: existing.version } : {}),
            }),
          });
          await syncAllFromBackend();
          showToast(`Updated ${customerId}`);
          return { ok: true };
        } catch (err) {
          const msg = getErrorMessage(err, 'Could not update customer.');
          showToast(msg, 'error');
          return { ok: false, error: msg };
        }
      }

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
      return { ok: true };
    },
    [backendMode, state.areas, state.customers, showToast, syncAllFromBackend]
  );

  const archiveCustomer = useCallback(
    async (customerId: string, reason: string) => {
      if (!reason.trim()) {
        return { ok: false, error: 'A mandatory reason is required to archive a customer.' };
      }

      if (backendMode === 'live') {
        try {
          await apiRequest(`/customers/${customerId}/archive`, {
            method: 'POST',
            body: JSON.stringify({ reason: reason.trim(), confirmWithDues: true }),
          });
          await syncAllFromBackend();
          showToast(`Archived ${customerId}`);
          return { ok: true };
        } catch (err) {
          const msg = getErrorMessage(err, 'Could not archive customer.');
          showToast(msg, 'error');
          return { ok: false, error: msg };
        }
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
    [backendMode, showToast, syncAllFromBackend]
  );

  const restoreCustomer = useCallback(
    async (customerId: string) => {
      if (backendMode === 'live') {
        try {
          await apiRequest(`/customers/${customerId}/restore`, { method: 'POST' });
          await syncAllFromBackend();
          showToast(`Restored ${customerId}`);
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not restore customer.'), 'error');
        }
        return;
      }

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
    [backendMode, showToast, syncAllFromBackend]
  );

  const addCustomerNote = useCallback(
    async (customerId: string, text: string) => {
      if (!text.trim()) return;

      if (backendMode === 'live') {
        try {
          await apiRequest(`/customers/${customerId}/notes`, {
            method: 'POST',
            body: JSON.stringify({ text: text.trim() }),
          });
          await syncAllFromBackend();
          showToast('Added customer note');
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not add note.'), 'error');
        }
        return;
      }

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
    [backendMode, currentUser, showToast, syncAllFromBackend]
  );

  const addConnection = useCallback(
    async (
      customerId: string,
      input: { type: PlanType; planId: string; deviceId: string; installedAt: string; status: ConnectionStatus }
    ) => {
      if (backendMode === 'live') {
        try {
          await apiRequest(`/customers/${customerId}/connections`, {
            method: 'POST',
            body: JSON.stringify({
              type: input.type,
              planId: input.planId,
              deviceId: input.deviceId,
              installedAt: input.installedAt,
              status: input.status,
            }),
          });
          await syncAllFromBackend();
          showToast('Added new connection');
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not add connection.'), 'error');
        }
        return;
      }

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
    [backendMode, state.plans, state.customers, currentUser, showToast, syncAllFromBackend]
  );

  const updateConnectionStatus = useCallback(
    async (customerId: string, connectionId: string, nextStatus: ConnectionStatus, reason?: string) => {
      if (backendMode === 'live') {
        try {
          await apiRequest(`/customers/${customerId}/connections/${connectionId}/status`, {
            method: 'PATCH',
            body: JSON.stringify({
              status: nextStatus,
              ...(reason ? { reason } : {}),
            }),
          });
          await syncAllFromBackend();
          showToast(`Connection status updated to ${nextStatus}`);
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not update connection status.'), 'error');
        }
        return;
      }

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
    [backendMode, currentUser, showToast, syncAllFromBackend]
  );

  const updateCustomerDebChannels = useCallback(
    async (customerId: string, connectionId: string, channelIds: string[]) => {
      if (backendMode === 'live') {
        try {
          await apiRequest(`/customers/${customerId}/connections/${connectionId}/deb-channels`, {
            method: 'PATCH',
            body: JSON.stringify({ channelIds }),
          });
          await syncAllFromBackend();
          showToast('Updated DEB Cable channels for next cycle');
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not update DEB channels.'), 'error');
        }
        return;
      }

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
    [backendMode, showToast, syncAllFromBackend]
  );

  const importCustomersCsv = useCallback(
    async (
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
      if (backendMode === 'live') {
        try {
          const res = await apiRequest<{ imported: number; skipped: number }>('/imports/customers', {
            method: 'POST',
            body: JSON.stringify({ rows }),
          });
          await syncAllFromBackend();
          showToast(
            `Imported ${res.data.imported} customer records${res.data.skipped > 0 ? ` (${res.data.skipped} skipped)` : ''}`
          );
          return { imported: res.data.imported, skipped: res.data.skipped };
        } catch (err) {
          showToast(getErrorMessage(err, 'CSV import failed.'), 'error');
          return { imported: 0, skipped: rows.length };
        }
      }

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
            const p =
              prev.plans.find((pl) => pl.type === 'internet' && pl.name.toLowerCase().includes(r.internetPlan!.toLowerCase())) ||
              prev.plans[0];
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
            const p =
              prev.plans.find((pl) => pl.type === 'cable' && pl.name.toLowerCase().includes(r.cablePlan!.toLowerCase())) ||
              prev.plans[4];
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
    [backendMode, showToast, syncAllFromBackend]
  );

  // --- Plans & Areas ---
  const createPlan = useCallback(
    async (input: { type: PlanType; name: string; speedMbps?: number; price: number; info?: string }) => {
      if (backendMode === 'live') {
        try {
          const res = await apiRequest<Plan>('/plans', {
            method: 'POST',
            body: JSON.stringify({
              type: input.type,
              name: input.name,
              ...(input.type === 'internet' ? { speedMbps: input.speedMbps || 100 } : {}),
              price: input.price,
              ...(input.info ? { info: input.info } : {}),
            }),
          });
          await syncAllFromBackend();
          showToast(`Created ${res.data.name}`);
          return { ok: true };
        } catch (err) {
          return { ok: false, error: getErrorMessage(err, 'Could not create plan.') };
        }
      }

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
    [backendMode, state.plans, showToast, syncAllFromBackend]
  );

  const togglePlanActive = useCallback(
    async (planId: string) => {
      if (backendMode === 'live') {
        try {
          await apiRequest(`/plans/${planId}/toggle-active`, { method: 'PATCH' });
          await syncAllFromBackend();
          showToast('Updated plan status');
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not update plan status.'), 'error');
        }
        return;
      }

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
    [backendMode, showToast, syncAllFromBackend]
  );

  const updatePlanPrice = useCallback(
    async (planId: string, newPrice: number) => {
      if (newPrice <= 0) return;

      if (backendMode === 'live') {
        try {
          await apiRequest(`/plans/${planId}/price`, {
            method: 'PATCH',
            body: JSON.stringify({ price: newPrice }),
          });
          await syncAllFromBackend();
          showToast('Updated plan price for future billing cycles');
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not update plan price.'), 'error');
        }
        return;
      }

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
    [backendMode, currentUser, showToast, syncAllFromBackend]
  );

  const addArea = useCallback(
    async (name: string) => {
      const clean = name.trim();
      if (!clean) return { ok: false, error: 'Area name is required.' };

      if (backendMode === 'live') {
        try {
          await apiRequest('/areas', {
            method: 'POST',
            body: JSON.stringify({ name: clean }),
          });
          await syncAllFromBackend();
          showToast(`Added area ${clean}`);
          return { ok: true };
        } catch (err) {
          return { ok: false, error: getErrorMessage(err, 'Unable to add area.') };
        }
      }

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
    [backendMode, state.areas, showToast, syncAllFromBackend]
  );

  const renameArea = useCallback(
    async (areaId: string, newName: string) => {
      const clean = newName.trim();
      if (!clean) return { ok: false, error: 'Area name cannot be empty.' };

      if (backendMode === 'live') {
        try {
          await apiRequest(`/areas/${areaId}`, {
            method: 'PATCH',
            body: JSON.stringify({ name: clean }),
          });
          await syncAllFromBackend();
          showToast(`Renamed area to ${clean}`);
          return { ok: true };
        } catch (err) {
          return { ok: false, error: getErrorMessage(err, 'Unable to rename area.') };
        }
      }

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
    [backendMode, state.areas, showToast, syncAllFromBackend]
  );

  // --- Billing ---
  const generateDraftBills = useCallback(
    async (cycle: string) => {
      if (backendMode === 'live') {
        try {
          const res = await apiRequest<{ generated: number; existing: number; skipped: number }>('/bills/generate', {
            method: 'POST',
            body: JSON.stringify({ cycle }),
          });
          await syncAllFromBackend();
          const { generated, existing, skipped } = res.data;
          showToast(
            generated > 0
              ? `Generated ${generated} new draft bills (${existing} existing, ${skipped} skipped)`
              : `Cycle checked: ${existing} bills already generated, 0 duplicates`
          );
          return { generated, existing, skipped };
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not generate draft bills.'), 'error');
          return { generated: 0, existing: 0, skipped: 0 };
        }
      }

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

        const updatedCustomers =
          creditDeductions.size > 0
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
    [backendMode, showToast, syncAllFromBackend]
  );

  const adjustDraftBill = useCallback(
    async (billId: string, deltaAmount: number, reason: string) => {
      if (!reason.trim()) return;

      if (backendMode === 'live') {
        try {
          await apiRequest(`/bills/${billId}/adjust`, {
            method: 'PATCH',
            body: JSON.stringify({ deltaAmount, reason: reason.trim() }),
          });
          await syncAllFromBackend();
          showToast(`Adjusted ${billId} and logged reason`);
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not adjust draft bill.'), 'error');
        }
        return;
      }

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
    [backendMode, showToast, syncAllFromBackend]
  );

  const issueAllDrafts = useCallback(
    async (cycle: string) => {
      if (backendMode === 'live') {
        try {
          const res = await apiRequest<{ issuedCount: number }>('/bills/issue-all', {
            method: 'POST',
            body: JSON.stringify({ cycle }),
          });
          await syncAllFromBackend();
          const count = res.data.issuedCount;
          showToast(count > 0 ? `Issued ${count} draft bills` : 'All bills are already issued');
          return count;
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not issue draft bills.'), 'error');
          return 0;
        }
      }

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
    [backendMode, showToast, syncAllFromBackend]
  );

  const voidIssuedBill = useCallback(
    async (billId: string, reason: string) => {
      if (!reason.trim()) {
        return { ok: false, error: 'A mandatory audit reason is required to void a bill.' };
      }

      if (backendMode === 'live') {
        try {
          await apiRequest(`/bills/${billId}/void`, {
            method: 'POST',
            body: JSON.stringify({ reason: reason.trim() }),
          });
          await syncAllFromBackend();
          showToast(`Voided ${billId} (audited)`);
          return { ok: true };
        } catch (err) {
          return { ok: false, error: getErrorMessage(err, 'Unable to void bill.') };
        }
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
    [backendMode, state.bills, showToast, syncAllFromBackend]
  );

  const extendBillDueDate = useCallback(
    async (billId: string, newDueDate: string, reason: string) => {
      if (backendMode === 'live') {
        try {
          await apiRequest(`/bills/${billId}/extend-due`, {
            method: 'PATCH',
            body: JSON.stringify({ newDueDate: newDueDate.trim(), reason: reason.trim() }),
          });
          await syncAllFromBackend();
          showToast(`Extended due date on ${billId}`);
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not extend due date.'), 'error');
        }
        return;
      }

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
    [backendMode, showToast, syncAllFromBackend]
  );

  // --- Payments (FIFO Allocation & Reversal) ---
  const recordPayment = useCallback(
    async (input: {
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

      if (backendMode === 'live') {
        try {
          const res = await apiRequest<Payment>('/payments', {
            method: 'POST',
            body: JSON.stringify({
              customerId: input.customerId,
              amount: input.amount,
              mode: input.mode,
              reference: input.reference.trim(),
              collectedBy: input.collectedBy,
              ...(input.note?.trim() ? { note: input.note.trim() } : {}),
              ...(input.confirmDuplicate ? { confirmDuplicate: true } : {}),
            }),
          });
          await syncAllFromBackend();
          showToast(`Issued ${res.data.receiptNo} for ${formatINR(res.data.amount)}`);
          return { ok: true, payment: res.data };
        } catch (err) {
          if (err instanceof ApiError && err.code === 'DUPLICATE_WARNING') {
            return { ok: false, duplicateWarning: true, error: err.message };
          }
          return { ok: false, error: getErrorMessage(err, 'Unable to record payment.') };
        }
      }

      const customer = state.customers.find((c) => c.id === input.customerId);
      if (!customer) return { ok: false, error: 'Customer not found.' };
      if (customer.status === 'Archived') {
        return { ok: false, error: 'Cannot record payment against an archived customer. Restore the customer first.' };
      }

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
    [backendMode, state.customers, state.payments, showToast, syncAllFromBackend]
  );

  const reversePayment = useCallback(
    async (paymentId: string, reason: string) => {
      if (!reason.trim()) return;

      if (backendMode === 'live') {
        try {
          await apiRequest(`/payments/${paymentId}/reverse`, {
            method: 'POST',
            body: JSON.stringify({ reason: reason.trim() }),
          });
          await syncAllFromBackend();
          showToast('Reversed payment and restored customer dues');
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not reverse payment.'), 'error');
        }
        return;
      }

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
    [backendMode, showToast, syncAllFromBackend]
  );

  // --- Complaints ---
  const createComplaint = useCallback(
    async (input: {
      customerId: string;
      category: string;
      title: string;
      description: string;
      priority: ComplaintPriority;
      channel: 'Phone' | 'WhatsApp' | 'Walk-in' | 'Portal';
      assignedTechId: string | null;
    }) => {
      if (backendMode === 'live') {
        try {
          const res = await apiRequest<Complaint>('/complaints', {
            method: 'POST',
            body: JSON.stringify({
              customerId: input.customerId,
              category: input.category,
              title: input.title,
              description: input.description,
              priority: input.priority,
              channel: input.channel,
              assignedTechId: input.assignedTechId,
            }),
          });
          await syncAllFromBackend();
          showToast(
            `Created ${res.data.id}${res.data.assignedTechName ? ` and assigned to ${res.data.assignedTechName}` : ''}`
          );
          return res.data;
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not create complaint.'), 'error');
          return null;
        }
      }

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
    [backendMode, state.customers, state.staff, state.settings.ticketPrefix, state.nextComplaintSeq, currentUser, showToast, syncAllFromBackend]
  );

  const assignComplaint = useCallback(
    async (complaintId: string, techId: string) => {
      if (backendMode === 'live') {
        try {
          const res = await apiRequest<Complaint>(`/complaints/${complaintId}/assign`, {
            method: 'PATCH',
            body: JSON.stringify({ techId }),
          });
          await syncAllFromBackend();
          showToast(`Assigned ${complaintId} to ${res.data.assignedTechName || techId}`);
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not assign technician.'), 'error');
        }
        return;
      }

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
    [backendMode, state.staff, currentUser, showToast, syncAllFromBackend]
  );

  const updateComplaintStatus = useCallback(
    async (complaintId: string, nextStatus: ComplaintStatus, note?: string) => {
      if (backendMode === 'live') {
        try {
          await apiRequest(`/complaints/${complaintId}/status`, {
            method: 'PATCH',
            body: JSON.stringify({
              status: nextStatus,
              ...(note?.trim() ? { note: note.trim() } : {}),
            }),
          });
          await syncAllFromBackend();
          showToast(`Updated ${complaintId} to ${nextStatus}`);
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not update complaint status.'), 'error');
        }
        return;
      }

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
    [backendMode, currentUser, showToast, syncAllFromBackend]
  );

  // --- Reminders ---
  const sendDuesReminders = useCallback(
    async (customerIds: string[], template: 'Before Due' | 'On Due Date' | 'Overdue Follow-up') => {
      if (backendMode === 'live') {
        try {
          const res = await apiRequest<{ sentCount: number }>('/reminders/send', {
            method: 'POST',
            body: JSON.stringify({ customerIds, template, channel: 'WhatsApp' }),
          });
          await syncAllFromBackend();
          const sentCount = res.data.sentCount;
          showToast(`Prepared WhatsApp payment reminders for ${sentCount} customer${sentCount === 1 ? '' : 's'}`);
          return sentCount;
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not send reminders.'), 'error');
          return 0;
        }
      }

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
    [backendMode, currentUser, showToast, syncAllFromBackend]
  );

  // --- Settings & Staff ---
  const updateSettings = useCallback(
    async (patch: Partial<BusinessSettings>) => {
      if (backendMode === 'live') {
        try {
          await apiRequest('/settings', {
            method: 'PATCH',
            body: JSON.stringify(patch),
          });
          await syncAllFromBackend();
          showToast('Saved business settings (audited)');
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not save settings.'), 'error');
        }
        return;
      }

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
    [backendMode, showToast, syncAllFromBackend]
  );

  const addStaffUser = useCallback(
    async (input: { name: string; role: 'admin' | 'technician' | 'collector'; phone: string; email: string }) => {
      if (backendMode === 'live') {
        try {
          const res = await apiRequest<{ user: StaffUser; tempPassword: string }>('/staff', {
            method: 'POST',
            body: JSON.stringify({
              name: input.name,
              role: input.role,
              phone: input.phone,
              email: input.email,
            }),
          });
          await syncAllFromBackend();
          showToast(`Created staff account for ${res.data.user.name} (Temp password: ${res.data.tempPassword})`);
          return { ok: true, tempPassword: res.data.tempPassword };
        } catch (err) {
          return { ok: false, error: getErrorMessage(err, 'Could not add staff user.') };
        }
      }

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
    [backendMode, state.staff, showToast, syncAllFromBackend]
  );

  const resetStaffPassword = useCallback(
    async (userId: string) => {
      if (backendMode === 'live') {
        try {
          const res = await apiRequest<{ tempPassword: string }>(`/staff/${userId}/reset-password`, {
            method: 'POST',
          });
          await syncAllFromBackend();
          showToast(`Temporary password issued (${res.data.tempPassword}); user must change at next login`);
          return res.data.tempPassword;
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not reset password.'), 'error');
          return '';
        }
      }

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
    [backendMode, state.staff, showToast, syncAllFromBackend]
  );

  const toggleStaffActive = useCallback(
    async (userId: string) => {
      if (backendMode === 'live') {
        try {
          const res = await apiRequest<StaffUser>(`/staff/${userId}/toggle-active`, { method: 'PATCH' });
          await syncAllFromBackend();
          showToast(`${res.data.name} ${res.data.active ? 'activated' : 'deactivated'}`);
          return { ok: true };
        } catch (err) {
          const msg = getErrorMessage(err, 'Could not toggle staff status.');
          showToast(msg, 'error');
          return { ok: false, error: msg };
        }
      }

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
    [backendMode, state.staff, state.complaints, currentUser, showToast, syncAllFromBackend]
  );

  const unlockStaffUser = useCallback(
    async (userId: string) => {
      if (backendMode === 'live') {
        try {
          const res = await apiRequest<StaffUser>(`/staff/${userId}/unlock`, { method: 'POST' });
          await syncAllFromBackend();
          showToast(`Unlocked ${res.data.name}`);
        } catch (err) {
          showToast(getErrorMessage(err, 'Could not unlock staff user.'), 'error');
        }
        return;
      }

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
    [backendMode, state.staff, showToast, syncAllFromBackend]
  );

  const resetDemoData = useCallback(async () => {
    if (backendMode === 'live') {
      await syncAllFromBackend();
      showToast('Synced latest data from live backend');
      return;
    }

    const fresh = buildInitialState();
    setState(fresh);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    showToast('Restored initial demo ledger data');
  }, [backendMode, showToast, syncAllFromBackend]);

  const refreshData = useCallback(async () => {
    if (backendMode === 'live') {
      await syncAllFromBackend();
    }
  }, [backendMode, syncAllFromBackend]);

  const value: AmsContextValue = {
    state,
    currentUser,
    route,
    backendMode,
    backendHealth,
    syncing,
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
    refreshData,
    retryBackendConnection: initializeConnection,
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
