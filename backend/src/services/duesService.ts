import type { AuthenticatedUser } from '../middlewares/auth.js';
import { AreaModel } from '../models/Area.js';
import { BillModel } from '../models/Bill.js';
import { CustomerModel } from '../models/Customer.js';
import { Errors } from '../utils/errors.js';

export type AgingBucket = '0-10' | '11-30' | '31-60' | '60+';

export function getAgingBucket(daysPastDue: number): AgingBucket {
  if (daysPastDue <= 10) return '0-10';
  if (daysPastDue <= 30) return '11-30';
  if (daysPastDue <= 60) return '31-60';
  return '60+';
}

export async function listDues(
  filters: {
    area?: string;
    bucket?: string;
    sort?: 'amount' | 'age';
    page: number;
    limit: number;
  },
  actor: AuthenticatedUser
) {
  const customerQuery: Record<string, unknown> = { status: { $ne: 'Archived' } };
  if (actor.role === 'collector' && actor.assignedAreas.length > 0) {
    customerQuery.areaName = { $in: actor.assignedAreas };
  } else if (filters.area && filters.area !== 'all') {
    customerQuery.areaName = filters.area;
  }

  const [customers, openBills, areas] = await Promise.all([
    CustomerModel.find(customerQuery).lean(),
    BillModel.find({ status: { $in: ['Issued', 'Partially Paid'] } }).lean(),
    AreaModel.find().lean(),
  ]);

  const billsByCustomer = new Map<string, typeof openBills>();
  for (const b of openBills) {
    const arr = billsByCustomer.get(b.customerId) || [];
    arr.push(b);
    billsByCustomer.set(b.customerId, arr);
  }

  let rows = customers
    .map((c) => {
      const cBills = billsByCustomer.get(c.id) || [];
      const outstanding = cBills.reduce((s, b) => s + Math.max(0, b.planAmount - b.paidAmount), 0);
      if (outstanding <= 0) return null;
      const maxAge = cBills.reduce((m, b) => Math.max(m, b.daysPastDue || 0), 0);
      const bucket = getAgingBucket(maxAge);
      return {
        customerId: c.id,
        customerName: c.name,
        phone: c.phone,
        areaName: c.areaName,
        address: c.address,
        outstanding,
        maxDaysPastDue: maxAge,
        bucket,
        openBillsCount: cBills.length,
        oldestDueDate: cBills[0]?.dueDate || '',
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  if (filters.bucket && filters.bucket !== 'all') {
    rows = rows.filter((r) => r.bucket === filters.bucket);
  }

  if (filters.sort === 'age') {
    rows.sort((a, b) => b.maxDaysPastDue - a.maxDaysPastDue || b.outstanding - a.outstanding);
  } else {
    rows.sort((a, b) => b.outstanding - a.outstanding || b.maxDaysPastDue - a.maxDaysPastDue);
  }

  const liveTotalPending = rows.reduce((s, r) => s + r.outstanding, 0);
  const relevantAreas =
    actor.role === 'collector' && actor.assignedAreas.length > 0
      ? areas.filter((a) => actor.assignedAreas.includes(a.name))
      : filters.area && filters.area !== 'all'
        ? areas.filter((a) => a.name === filters.area)
        : areas;
  const baselinePending = relevantAreas.reduce((s, a) => s + a.baselinePending, 0);

  const total = rows.length;
  const start = (filters.page - 1) * filters.limit;
  const items = rows.slice(start, start + filters.limit);

  return {
    items,
    total,
    page: filters.page,
    limit: filters.limit,
    summary: {
      liveTotalPending,
      baselinePending,
      reconciledTotalPending: liveTotalPending + baselinePending,
    },
  };
}

export async function exportDuesCsv(
  filters: { area?: string; bucket?: string; sort?: 'amount' | 'age' },
  actor: AuthenticatedUser
): Promise<string> {
  if (actor.role === 'technician') {
    throw Errors.forbidden();
  }
  const result = await listDues({ ...filters, page: 1, limit: 10000 }, actor);
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const headers = ['Customer ID', 'Customer Name', 'Phone', 'Area', 'Outstanding (INR)', 'Days Past Due', 'Bucket'];
  const lines = [
    headers.map(escape).join(','),
    ...result.items.map((r) =>
      [r.customerId, r.customerName, r.phone, r.areaName, r.outstanding, r.maxDaysPastDue, r.bucket]
        .map(escape)
        .join(',')
    ),
  ];
  return lines.join('\n');
}
