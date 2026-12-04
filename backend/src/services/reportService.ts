import type { AuthenticatedUser } from '../middlewares/auth.js';
import { AreaModel } from '../models/Area.js';
import { BillModel } from '../models/Bill.js';
import { ComplaintModel } from '../models/Complaint.js';
import { CustomerModel } from '../models/Customer.js';
import { PaymentModel } from '../models/Payment.js';
import { SettingsModel } from '../models/Settings.js';
import { formatISTDate } from '../utils/istDate.js';
import { listAreasWithAggregates } from './areaService.js';
import { recordAnalyticsEvent } from './auditService.js';
import { getAgingBucket } from './duesService.js';

export async function getDashboardData(actor: AuthenticatedUser) {
  const [areaAggregates, areas, customers, bills, payments, complaints, settings] =
    await Promise.all([
      listAreasWithAggregates(actor),
      AreaModel.find().lean(),
      CustomerModel.find({ status: { $ne: 'Archived' } }).lean(),
      BillModel.find().lean(),
      PaymentModel.find({ reversed: false }).lean(),
      ComplaintModel.find({ status: { $nin: ['Resolved', 'Closed'] } }).lean(),
      SettingsModel.findById('default').lean(),
    ]);

  const activeCustomers = areaAggregates.reduce((s, a) => s + a.customers, 0);
  const totalBilled = areaAggregates.reduce((s, a) => s + a.billed, 0);
  const totalCollected = areaAggregates.reduce((s, a) => s + a.collected, 0);
  const totalPending = areaAggregates.reduce((s, a) => s + a.pending, 0);
  const collectionEfficiency =
    totalBilled > 0 ? Number(((totalCollected / totalBilled) * 100).toFixed(1)) : 0;

  const baselineInternet = areas.reduce((s, a) => s + a.baselineInternetLines, 0);
  const baselineCable = areas.reduce((s, a) => s + a.baselineCableLines, 0);
  let liveInternet = 0;
  let liveCable = 0;
  for (const c of customers) {
    for (const conn of c.connections) {
      if (conn.status === 'Active') {
        if (conn.type === 'internet') liveInternet += 1;
        else liveCable += 1;
      }
    }
  }

  const todayStr = formatISTDate(new Date());
  const todayPayments = payments.filter((p) => p.paymentDate === todayStr);
  const todayCash = todayPayments
    .filter((p) => p.mode === 'Cash')
    .reduce((s, p) => s + p.amount, 0);
  const todayUpi = todayPayments
    .filter((p) => p.mode !== 'Cash')
    .reduce((s, p) => s + p.amount, 0);

  const openBillsByCust = new Map<string, number>();
  let live30Plus = 0;
  for (const b of bills) {
    if (b.status === 'Issued' || b.status === 'Partially Paid') {
      const rem = Math.max(0, b.planAmount - b.paidAmount);
      if (rem > 0) {
        openBillsByCust.set(b.customerId, (openBillsByCust.get(b.customerId) || 0) + rem);
      }
      if (b.daysPastDue > 30) {
        live30Plus += rem;
      }
    }
  }

  const liveDueCustomersCount = customers.filter(
    (c) => (openBillsByCust.get(c.id) || 0) > 0
  ).length;

  await recordAnalyticsEvent(
    'dashboard_viewed',
    { cycle: settings?.currentCycle || 'Dec 2026' },
    { id: actor.id, role: actor.role }
  );

  return {
    dashboardMetrics: {
      activeCustomers,
      internetLines: baselineInternet + liveInternet,
      cableLines: baselineCable + liveCable,
      openComplaints: complaints.length,
      slaOverdueComplaints: complaints.filter((c) => c.slaOverdue).length,
      totalBilled,
      totalCollected,
      totalPending,
      collectionEfficiency,
      todayCash,
      todayUpi,
      todayTotal: todayCash + todayUpi,
      customersWithDuesCount: liveDueCustomersCount,
      overdue30PlusAmount: live30Plus,
    },
    areaAggregates,
  };
}

export async function getMonthlyReport(cycle?: string) {
  const settings = await SettingsModel.findById('default').lean();
  const targetCycle = cycle?.trim() || settings?.currentCycle || 'Dec 2026';

  const [areas, bills, payments] = await Promise.all([
    AreaModel.find().sort({ id: 1 }).lean(),
    BillModel.find({ cycle: targetCycle, status: { $ne: 'Void' } }).lean(),
    PaymentModel.find({ reversed: false }).lean(),
  ]);

  const monthSuffix = targetCycle.startsWith('Nov')
    ? '/11/2026'
    : targetCycle.startsWith('Oct')
      ? '/10/2026'
      : '/12/2026';
  const monthPayments = payments.filter((p) => p.paymentDate.endsWith(monthSuffix));

  const byArea = areas.map((area) => {
    const areaBilled = bills
      .filter((b) => b.areaName === area.name)
      .reduce((s, b) => s + b.planAmount, 0);
    const areaCollected = monthPayments
      .filter((p) => p.areaName === area.name)
      .reduce((s, p) => s + p.amount, 0);
    const totalBilled = (targetCycle === 'Dec 2026' ? area.baselineBilled : 0) + areaBilled;
    const totalCollected = (targetCycle === 'Dec 2026' ? area.baselineCollected : 0) + areaCollected;
    const efficiency =
      totalBilled > 0 ? Math.min(100, Number(((totalCollected / totalBilled) * 100).toFixed(1))) : 0;

    return {
      areaName: area.name,
      billed: totalBilled,
      collected: totalCollected,
      pending: Math.max(0, totalBilled - totalCollected),
      efficiency,
    };
  });

  const byMode: Record<string, number> = { Cash: 0, UPI: 0, 'Bank Transfer': 0, Other: 0 };
  for (const p of monthPayments) {
    byMode[p.mode] = (byMode[p.mode] || 0) + p.amount;
  }

  return {
    cycle: targetCycle,
    totalBilled: byArea.reduce((s, a) => s + a.billed, 0),
    totalCollected: byArea.reduce((s, a) => s + a.collected, 0),
    byArea,
    byMode,
  };
}

export async function exportMonthlyReportCsv(cycle?: string): Promise<string> {
  const report = await getMonthlyReport(cycle);
  const headers = ['Cycle', 'Area', 'Billed (INR)', 'Collected (INR)', 'Pending (INR)', 'Efficiency (%)'];
  const lines = [
    headers.join(','),
    ...report.byArea.map((a) =>
      [report.cycle, a.areaName, a.billed, a.collected, a.pending, a.efficiency].join(',')
    ),
  ];
  return lines.join('\n');
}

export async function getTrendsAndAnalytics() {
  const [bills, payments, complaints, customers] = await Promise.all([
    BillModel.find({ status: { $ne: 'Void' } }).lean(),
    PaymentModel.find({ reversed: false }).lean(),
    ComplaintModel.find().lean(),
    CustomerModel.find().lean(),
  ]);

  const cycleRevenue = new Map<string, { cycle: string; billed: number; collected: number }>();
  for (const b of bills) {
    const entry = cycleRevenue.get(b.cycle) || { cycle: b.cycle, billed: 0, collected: 0 };
    entry.billed += b.planAmount;
    entry.collected += b.paidAmount;
    cycleRevenue.set(b.cycle, entry);
  }

  const agingBuckets: Record<string, number> = { '0-10': 0, '11-30': 0, '31-60': 0, '60+': 0 };
  for (const b of bills) {
    if (b.status === 'Issued' || b.status === 'Partially Paid') {
      const rem = Math.max(0, b.planAmount - b.paidAmount);
      if (rem > 0) {
        const bucket = getAgingBucket(b.daysPastDue || 0);
        agingBuckets[bucket] += rem;
      }
    }
  }

  const complaintsByCategory: Record<string, number> = {};
  for (const c of complaints) {
    complaintsByCategory[c.category] = (complaintsByCategory[c.category] || 0) + 1;
  }

  const churnReasons: Record<string, number> = {};
  for (const cust of customers) {
    for (const conn of cust.connections) {
      for (const h of conn.statusHistory) {
        if (h.to === 'Disconnected') {
          const reason = h.reason || 'Unspecified';
          churnReasons[reason] = (churnReasons[reason] || 0) + 1;
        }
      }
    }
  }

  return {
    revenueTrend: Array.from(cycleRevenue.values()),
    agingBuckets,
    complaintsByCategory,
    churnReasons,
    totalPaymentsCount: payments.length,
  };
}
