const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function toISTDate(date: Date = new Date()): Date {
  return new Date(date.getTime() + IST_OFFSET_MS);
}

export function formatISTDate(date: Date = new Date()): string {
  const ist = toISTDate(date);
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  const mm = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = ist.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function formatISTTimestamp(date: Date = new Date()): string {
  const ist = toISTDate(date);
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  const mm = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = ist.getUTCFullYear();
  let hours = ist.getUTCHours();
  const minutes = String(ist.getUTCMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${dd}/${mm}/${yyyy} ${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
}

/**
 * Parses DD/MM/YYYY into a UTC midnight Date corresponding to that IST calendar day.
 */
export function parseDDMMYYYY(str: string): Date | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(str.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return dt;
}

export function isFutureISTDate(ddmmyyyy: string): boolean {
  const parsed = parseDDMMYYYY(ddmmyyyy);
  if (!parsed) return false;
  const today = parseDDMMYYYY(formatISTDate(new Date()));
  if (!today) return false;
  return parsed.getTime() > today.getTime();
}

export function isPastISTDate(ddmmyyyy: string): boolean {
  const parsed = parseDDMMYYYY(ddmmyyyy);
  if (!parsed) return false;
  const today = parseDDMMYYYY(formatISTDate(new Date()));
  if (!today) return false;
  return parsed.getTime() < today.getTime();
}

export function formatINR(amount: number): string {
  const absVal = Math.round(Math.abs(amount));
  const formatted = absVal.toLocaleString('en-IN');
  return amount < 0 ? `-Rs. ${formatted}` : `Rs. ${formatted}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parseCycleMonthYear(cycle: string): { monthIndex: number; year: number } | null {
  const match = /^([A-Za-z]{3})\s+(\d{4})$/.exec(cycle.trim());
  if (!match) return null;
  const idx = MONTHS.findIndex((m) => m.toLowerCase() === match[1].toLowerCase());
  if (idx === -1) return null;
  return { monthIndex: idx, year: Number(match[2]) };
}

export function computeDaysPastDue(dueDateStr: string, status: string): number {
  if (status === 'Draft' || status === 'Paid' || status === 'Void') return 0;
  const due = parseDDMMYYYY(dueDateStr);
  const today = parseDDMMYYYY(formatISTDate(new Date()));
  if (!due || !today) return 0;
  const diff = Math.floor((today.getTime() - due.getTime()) / (24 * 60 * 60 * 1000));
  return Math.max(0, diff);
}
