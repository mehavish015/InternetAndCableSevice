import type { AuthenticatedUser } from '../middlewares/auth.js';
import { AreaModel } from '../models/Area.js';
import { BillModel } from '../models/Bill.js';
import { ComplaintModel } from '../models/Complaint.js';
import { nextSequence } from '../models/Counter.js';
import { CustomerModel, type ConnectionSubdoc } from '../models/Customer.js';
import { ImportBatchModel, type ImportRowError } from '../models/ImportBatch.js';
import { PaymentModel } from '../models/Payment.js';
import { PlanModel } from '../models/Plan.js';
import { SettingsModel } from '../models/Settings.js';
import { Errors } from '../utils/errors.js';
import { formatISTDate, parseDDMMYYYY } from '../utils/istDate.js';
import { recordAnalyticsEvent, recordAudit } from './auditService.js';

export interface ImportRowInput {
  name: string;
  phone: string;
  area: string;
  address: string;
  internetPlan?: string;
  cablePlan?: string;
  openingBalance?: number;
}

const REQUIRED_HEADERS = ['name', 'phone', 'area', 'address'];

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseCsvBuffer(buffer: Buffer): ImportRowInput[] {
  if (buffer.includes(0x00)) {
    throw Errors.validation('File appears corrupt or binary; please upload a UTF-8 CSV file.');
  }
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw Errors.validation('CSV must contain a header row and at least one data row.');
  }

  const rawHeaders = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  for (const req of REQUIRED_HEADERS) {
    if (!rawHeaders.includes(req)) {
      throw Errors.validation(
        `Invalid CSV headers. Missing required column "${req}". Download the CSV template.`
      );
    }
  }

  const idx = (col: string) => rawHeaders.indexOf(col);
  const rows: ImportRowInput[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i]);
    const balRaw = idx('openingbalance') >= 0 ? cells[idx('openingbalance')] : '';
    const openingBalance = balRaw ? Number(balRaw) : 0;

    rows.push({
      name: cells[idx('name')] || '',
      phone: cells[idx('phone')] || '',
      area: cells[idx('area')] || '',
      address: cells[idx('address')] || '',
      internetPlan: idx('internetplan') >= 0 ? cells[idx('internetplan')] || undefined : undefined,
      cablePlan: idx('cableplan') >= 0 ? cells[idx('cableplan')] || undefined : undefined,
      openingBalance: Number.isFinite(openingBalance) ? openingBalance : NaN,
    });
  }

  return rows;
}

export function getCsvTemplate(): string {
  return [
    'name,phone,area,address,internetPlan,cablePlan,openingBalance',
    'Rohan Kulkarni,9823011122,Kothrud East,"Flat 101, Shanti Niwas",Fiber Home,DEB Family HD Pack,500',
  ].join('\n');
}

export async function importCustomersRows(
  rows: ImportRowInput[],
  fileName: string,
  actor: AuthenticatedUser
) {
  const [areas, plans, settings, existingCustomers] = await Promise.all([
    AreaModel.find().lean(),
    PlanModel.find().lean(),
    SettingsModel.findById('default').lean(),
    CustomerModel.find({}, { phone: 1, name: 1 }).lean(),
  ]);

  if (areas.length === 0) {
    throw Errors.conflict('Create at least one Area before importing customers.');
  }

  const billPrefix = settings?.billPrefix || 'INV-2026-';
  const today = formatISTDate(new Date());
  const todayObj = parseDDMMYYYY(today) || new Date();

  const existingKeys = new Set(
    existingCustomers.map((c) => `${c.phone}::${c.name.trim().toLowerCase()}`)
  );
  const seenPhones = new Set(existingCustomers.map((c) => c.phone));

  let imported = 0;
  let skipped = 0;
  let openingBillsCreated = 0;
  let openingBalanceTotal = 0;
  const errors: ImportRowError[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const rowNum = i + 2; // 1-indexed + header
    const r = rows[i];
    const cleanPhone = (r.phone || '').replace(/\D/g, '');
    const cleanName = (r.name || '').trim();

    if (!cleanName) {
      skipped += 1;
      errors.push({ row: rowNum, reason: 'Customer name is required', phone: r.phone });
      continue;
    }
    if (cleanPhone.length !== 10) {
      skipped += 1;
      errors.push({ row: rowNum, reason: 'Phone must be a valid 10-digit number', name: cleanName, phone: r.phone });
      continue;
    }
    if (r.openingBalance !== undefined && (Number.isNaN(r.openingBalance) || r.openingBalance < 0)) {
      skipped += 1;
      errors.push({ row: rowNum, reason: 'Opening balance must be a non-negative number', name: cleanName, phone: cleanPhone });
      continue;
    }

    const dedupKey = `${cleanPhone}::${cleanName.toLowerCase()}`;
    if (existingKeys.has(dedupKey) || seenPhones.has(cleanPhone)) {
      skipped += 1;
      errors.push({ row: rowNum, reason: 'Duplicate customer phone already exists', name: cleanName, phone: cleanPhone });
      continue;
    }

    existingKeys.add(dedupKey);
    seenPhones.add(cleanPhone);

    const area =
      areas.find((a) => a.name.toLowerCase() === (r.area || '').trim().toLowerCase()) || areas[0];
    const custSeq = await nextSequence('customer', undefined, 148);
    const custId = `CUS-${String(custSeq).padStart(6, '0')}`;
    const conns: ConnectionSubdoc[] = [];

    if (r.internetPlan) {
      const p =
        plans.find(
          (pl) => pl.type === 'internet' && pl.name.toLowerCase().includes(r.internetPlan!.toLowerCase())
        ) || plans.find((pl) => pl.type === 'internet');
      if (p) {
        conns.push({
          id: `CON-${custSeq}-A`,
          type: 'internet',
          planId: p.id,
          planName: p.speedLabel ? `${p.speedLabel} ${p.name}` : p.name,
          price: p.price,
          deviceId: `ONT: IMP-${custSeq}`,
          installedAt: today,
          serviceAddress: (r.address || '').trim() || area.name,
          status: 'Active',
          statusHistory: [{ from: null, to: 'Active', date: today, user: 'CSV Import' }],
        });
      }
    }

    if (r.cablePlan) {
      const p =
        plans.find(
          (pl) => pl.type === 'cable' && pl.name.toLowerCase().includes(r.cablePlan!.toLowerCase())
        ) || plans.find((pl) => pl.type === 'cable');
      if (p) {
        conns.push({
          id: `CON-${custSeq}-B`,
          type: 'cable',
          planId: p.id,
          planName: p.name,
          price: p.price,
          deviceId: `DEB STB: 4093${custSeq}`,
          installedAt: today,
          serviceAddress: (r.address || '').trim() || area.name,
          status: 'Active',
          selectedChannelIds: [],
          statusHistory: [{ from: null, to: 'Active', date: today, user: 'CSV Import' }],
        });
      }
    }

    await CustomerModel.create({
      id: custId,
      name: cleanName,
      phone: cleanPhone,
      areaId: area.id,
      areaName: area.name,
      address: (r.address || '').trim() || area.name,
      status: 'Active',
      creditBalance: 0,
      connections: conns,
      notes: [],
      createdAt: today,
      version: 1,
    });

    if (r.openingBalance && r.openingBalance > 0) {
      const billSeq = await nextSequence('bill', undefined, 1406);
      await BillModel.create({
        id: `${billPrefix}${billSeq}`,
        customerId: custId,
        customerName: cleanName,
        areaName: area.name,
        cycle: 'Opening Balance',
        issueDate: today,
        dueDate: today,
        dueDateObj: todayObj,
        servicesSummary: 'Opening Balance (Legacy Migration)',
        breakdown: [{ label: 'Migrated Opening Balance', amount: r.openingBalance }],
        planAmount: r.openingBalance,
        carriedForward: 0,
        paidAmount: 0,
        status: 'Issued',
        daysPastDue: 15,
      });
      openingBillsCreated += 1;
      openingBalanceTotal += r.openingBalance;
    }

    imported += 1;
  }

  const batchSeq = await nextSequence('import', undefined, 1);
  const batchId = `IMP-${String(batchSeq).padStart(4, '0')}`;
  const batch = await ImportBatchModel.create({
    id: batchId,
    fileName,
    uploadedBy: actor.name,
    totalRows: rows.length,
    imported,
    skipped,
    openingBillsCreated,
    openingBalanceTotal,
    errors,
    status: 'Completed',
  });

  await recordAudit({
    actor,
    action: 'CSV Import Completed',
    entityType: 'Import',
    entityId: batchId,
    summary: `Imported ${imported}/${rows.length} customers (${skipped} skipped, Opening Balances: Rs. ${openingBalanceTotal})`,
  });

  await recordAnalyticsEvent(
    'import_completed',
    { batchId, totalRows: rows.length, imported, skipped, openingBalanceTotal },
    { id: actor.id, role: actor.role }
  );

  return batch.toObject();
}

export async function exportFullDataBundle(actor: AuthenticatedUser) {
  const [areas, plans, customers, bills, payments, complaints, settings] = await Promise.all([
    AreaModel.find().lean(),
    PlanModel.find().lean(),
    CustomerModel.find().lean(),
    BillModel.find().lean(),
    PaymentModel.find().lean(),
    ComplaintModel.find().lean(),
    SettingsModel.findById('default').lean(),
  ]);

  await recordAudit({
    actor,
    action: 'Full Data Exported',
    entityType: 'System',
    entityId: 'FULL_EXPORT',
    summary: `Exported ${customers.length} customers, ${bills.length} bills, ${payments.length} payments, ${complaints.length} complaints`,
  });

  return {
    exportedAt: new Date().toISOString(),
    settings,
    areas,
    plans,
    customers,
    bills,
    payments,
    complaints,
  };
}
