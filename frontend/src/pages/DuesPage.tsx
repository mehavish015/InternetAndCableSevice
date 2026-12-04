import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useAms } from '../context/AmsContext';
import { downloadCSV, formatINR, formatPhoneDisplay, getTodayISTDate } from '../utils/format';

type AgingBucket = 'all' | '0-10' | '11-30' | '31-60' | '60+';
type ReminderTemplateKey = 'Before Due' | 'On Due Date' | 'Overdue Follow-up';

function bucketFromDays(days: number): Exclude<AgingBucket, 'all'> {
  if (days > 60) return '60+';
  if (days >= 31) return '31-60';
  if (days >= 11) return '11-30';
  return '0-10';
}

export const DuesPage: React.FC = () => {
  const {
    state,
    dashboardMetrics,
    duesAreaFilter,
    setDuesAreaFilter,
    getCustomerOutstanding,
    sendDuesReminders,
    navigate,
  } = useAms();

  const [selectedBucket, setSelectedBucket] = useState<AgingBucket>('all');
  const [sortBy, setSortBy] = useState<'age-desc' | 'amount-desc'>('age-desc');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [reminderTemplate, setReminderTemplate] = useState<ReminderTemplateKey>('Overdue Follow-up');

  // Reconciled aging bucket totals (baseline unpaid pool + live unpaid bills)
  const bucketTotals = useMemo(() => {
    const unpaidBills = state.bills.filter(
      (b) => b.status === 'Issued' || b.status === 'Partially Paid'
    );
    let live0to10 = 0;
    let live11to30 = 0;
    let live31to60 = 0;
    let live60plus = 0;

    unpaidBills.forEach((b) => {
      const rem = Math.max(0, b.planAmount + b.carriedForward - b.paidAmount);
      if (b.daysPastDue > 60) live60plus += rem;
      else if (b.daysPastDue >= 31) live31to60 += rem;
      else if (b.daysPastDue >= 11) live11to30 += rem;
      else live0to10 += rem;
    });

    return {
      '0-10': 21200 + live0to10,
      '11-30': 16900 + live11to30,
      '31-60': 11500 + live31to60,
      '60+': 5500 + live60plus,
    };
  }, [state.bills]);

  const duesRows = useMemo(() => {
    return state.customers
      .filter((c) => c.status !== 'Archived')
      .map((c) => {
        const amount = getCustomerOutstanding(c.id);
        const unpaidBills = state.bills.filter(
          (b) =>
            b.customerId === c.id &&
            (b.status === 'Issued' || b.status === 'Partially Paid') &&
            b.planAmount + b.carriedForward - b.paidAmount > 0
        );
        const maxDays = unpaidBills.reduce((max, b) => Math.max(max, b.daysPastDue), 0);
        const nextDueDate = unpaidBills[0]?.dueDate || `10/12/2026`;
        const bucket = bucketFromDays(maxDays);
        return {
          id: c.id,
          name: c.name,
          phone: c.phone,
          areaName: c.areaName,
          days: maxDays,
          bucket,
          amount,
          nextDueDate,
          isDisconnectionCandidate: maxDays >= state.settings.overdueThresholdDays,
        };
      })
      .filter((r) => r.amount > 0);
  }, [state.customers, state.bills, state.settings.overdueThresholdDays, getCustomerOutstanding]);

  const filteredRows = useMemo(() => {
    const list = duesRows.filter((r) => {
      const matchBucket = selectedBucket === 'all' || r.bucket === selectedBucket;
      const matchArea = duesAreaFilter === 'all' || r.areaName === duesAreaFilter;
      return matchBucket && matchArea;
    });
    return [...list].sort((a, b) =>
      sortBy === 'amount-desc' ? b.amount - a.amount : b.days - a.days
    );
  }, [duesRows, selectedBucket, duesAreaFilter, sortBy]);

  const allFilteredSelected =
    filteredRows.length > 0 && filteredRows.every((r) => selectedIds.includes(r.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredRows.map((r) => r.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const openReminderModal = () => {
    if (selectedIds.length === 0 && filteredRows.length > 0) {
      setSelectedIds(filteredRows.map((r) => r.id));
    }
    setReminderModalOpen(true);
  };

  const targetReminderRows = useMemo(() => {
    const ids = selectedIds.length > 0 ? selectedIds : filteredRows.map((r) => r.id);
    return duesRows.filter((r) => ids.includes(r.id));
  }, [selectedIds, filteredRows, duesRows]);

  const previewMessage = useMemo(() => {
    const sample = targetReminderRows[0];
    if (!sample) return '';
    const tpl =
      reminderTemplate === 'Before Due'
        ? state.settings.reminderTemplates.beforeDue
        : reminderTemplate === 'On Due Date'
          ? state.settings.reminderTemplates.onDue
          : state.settings.reminderTemplates.overdue;

    return tpl
      .replace('{{name}}', sample.name)
      .replace('{{amount}}', sample.amount.toLocaleString('en-IN'))
      .replace('{{dueDate}}', sample.nextDueDate)
      .replace('{{upiId}}', state.settings.upiId);
  }, [targetReminderRows, reminderTemplate, state.settings]);

  const handleSendReminders = async (e: React.FormEvent) => {
    e.preventDefault();
    const ids = targetReminderRows.map((r) => r.id);
    if (ids.length === 0) return;
    await sendDuesReminders(ids, reminderTemplate);
    setReminderModalOpen(false);
    setSelectedIds([]);
  };

  const handleExportCsv = () => {
    downloadCSV(
      `dues_aging_${getTodayISTDate().replace(/\//g, '_')}.csv`,
      ['Customer ID', 'Customer Name', 'Phone', 'Area', 'Days Past Due', 'Bucket', 'Outstanding (INR)'],
      filteredRows.map((r) => [
        r.id,
        r.name,
        formatPhoneDisplay(r.phone),
        r.areaName,
        r.days,
        `${r.bucket} days`,
        r.amount,
      ])
    );
  };

  const disconnectionCandidatesCount = duesRows.filter((r) => r.isDisconnectionCandidate).length;

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Dues &amp; Aging List</h1>
          <p className="font-body text-body-md text-light-on-surface-variant tabular-nums">
            Total pending {formatINR(dashboardMetrics.totalPending)} across {dashboardMetrics.customersWithDuesCount} customers • Prioritise oldest balances first.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={openReminderModal}
            disabled={filteredRows.length === 0}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">send</span>
            Send Reminders{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-sm bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
            Export CSV
          </button>
        </div>
      </div>

      {/* Aging Buckets */}
      <section aria-label="Aging buckets" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setSelectedBucket((b) => (b === '0-10' ? 'all' : '0-10'))}
          className={`text-left rounded p-4 border transition-colors ${
            selectedBucket === '0-10'
              ? 'bg-light-surface-variant border-light-primary ring-1 ring-light-primary'
              : 'bg-light-surface-container-lowest border-light-outline-variant hover:bg-light-surface-container-low'
          }`}
        >
          <span className="font-label text-label-md text-light-on-surface-variant">0–10 Days</span>
          <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-1">
            {formatINR(bucketTotals['0-10'])}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSelectedBucket((b) => (b === '11-30' ? 'all' : '11-30'))}
          className={`text-left rounded p-4 border transition-colors ${
            selectedBucket === '11-30'
              ? 'bg-warning-container border-warning ring-1 ring-warning'
              : 'bg-light-surface-container-lowest border-light-outline-variant hover:bg-light-surface-container-low'
          }`}
        >
          <span className="font-label text-label-md text-light-secondary">11–30 Days</span>
          <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-1">
            {formatINR(bucketTotals['11-30'])}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSelectedBucket((b) => (b === '31-60' ? 'all' : '31-60'))}
          className={`text-left rounded p-4 border transition-colors ${
            selectedBucket === '31-60'
              ? 'bg-light-error-container border-light-error ring-1 ring-light-error'
              : 'bg-light-surface-container-lowest border-light-outline-variant hover:bg-light-surface-container-low'
          }`}
        >
          <span className="font-label text-label-md text-light-error">31–60 Days</span>
          <p className="font-headline text-headline-md text-light-error tabular-nums mt-1">
            {formatINR(bucketTotals['31-60'])}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSelectedBucket((b) => (b === '60+' ? 'all' : '60+'))}
          className={`text-left rounded p-4 border transition-colors ${
            selectedBucket === '60+'
              ? 'bg-light-error-container border-light-error ring-1 ring-light-error'
              : 'bg-light-surface-container-lowest border-light-outline-variant hover:bg-light-surface-container-low'
          }`}
        >
          <span className="font-label text-label-md text-light-error">&gt;60 Days</span>
          <p className="font-headline text-headline-md text-light-error tabular-nums mt-1">
            {formatINR(bucketTotals['60+'])}
          </p>
        </button>
      </section>

      {/* Dues Table */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
        <div className="px-5 py-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={duesAreaFilter}
              onChange={(e) => setDuesAreaFilter(e.target.value)}
              aria-label="Filter by area"
              className="min-h-[40px] rounded-sm border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 font-label text-label-md"
            >
              <option value="all">All Areas</option>
              {state.areas.map((a) => (
                <option key={a.id} value={a.name}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'age-desc' | 'amount-desc')}
              aria-label="Sort dues"
              className="min-h-[40px] rounded-sm border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 font-label text-label-md"
            >
              <option value="age-desc">Oldest First (Age)</option>
              <option value="amount-desc">Highest Amount First</option>
            </select>

            {(selectedBucket !== 'all' || duesAreaFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSelectedBucket('all');
                  setDuesAreaFilter('all');
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-sm text-light-primary font-label text-label-md hover:bg-light-surface-container-low"
              >
                Show All Buckets
              </button>
            )}
          </div>

          {disconnectionCandidatesCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-md tabular-nums">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">warning</span>
              {disconnectionCandidatesCount} Overdue &gt;{state.settings.overdueThresholdDays}d (Disconnection Candidates)
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th scope="col" className="px-4 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all visible customers for reminder"
                    className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                  />
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">Customer</th>
                <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">Area</th>
                <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">Aging Bucket</th>
                <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant text-right">Due Amount</th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center">
                    <p className="font-headline text-title-md text-light-on-surface">No dues match this filter. Great work.</p>
                    <p className="font-body text-body-md text-light-on-surface-variant mt-1">
                      Clear the bucket or area filter to review all pending balances.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRows.map((r) => {
                  const isHighRisk = r.bucket === '60+' || r.bucket === '31-60';
                  return (
                    <tr key={r.id} className="hover:bg-light-surface-container-low">
                      <td className="px-4 py-3.5">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(r.id)}
                          onChange={() => toggleSelectOne(r.id)}
                          aria-label={`Select ${r.name}`}
                          className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                        />
                      </td>
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => navigate('customer-360', { customerId: r.id })}
                          className="font-label text-label-lg text-light-primary hover:underline text-left block"
                        >
                          {r.name}
                        </button>
                        <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          {r.id} • {formatPhoneDisplay(r.phone)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-md">{r.areaName}</td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-label text-label-md tabular-nums ${
                              isHighRisk
                                ? 'bg-light-error-container text-light-on-error-container'
                                : 'bg-warning-container text-on-warning-container'
                            }`}
                          >
                            {r.days} days
                          </span>
                          {r.isDisconnectionCandidate && (
                            <span className="px-2 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-label text-label-sm">
                              Disconnect Candidate
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-light-error tabular-nums">
                        {formatINR(r.amount)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => navigate('customer-360', { customerId: r.id })}
                            className="inline-flex items-center justify-center min-h-[36px] px-3 py-1 rounded-sm border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container"
                          >
                            360°
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate('payments', { payCustomerId: r.id })}
                            className="inline-flex items-center justify-center min-h-[36px] px-3 py-1 rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md"
                          >
                            Collect
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Reminder Log History */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
        <div className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between">
          <h2 className="font-headline text-headline-sm text-light-on-surface">Recent Reminder Log</h2>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Click-to-send audit trail ({state.reminderLogs.length})
          </span>
        </div>
        <div className="divide-y divide-light-outline-variant">
          {state.reminderLogs.slice(0, 5).map((log) => (
            <div key={log.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="min-w-0">
                <p className="font-label text-label-md text-light-on-surface">
                  {log.customerName} ({log.customerId}) • {formatINR(log.amount)} • {log.template}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant truncate">{log.messagePreview}</p>
              </div>
              <span className="font-mono text-mono-md text-light-on-surface-variant shrink-0 tabular-nums">
                {log.channel} • {log.sentAt}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Send Reminders Modal */}
      {reminderModalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-lg p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Prepare WhatsApp Reminders ({targetReminderRows.length} Customer{targetReminderRows.length === 1 ? '' : 's'})
              </h2>
              <button
                type="button"
                onClick={() => setReminderModalOpen(false)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-sm flex items-center justify-center hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <form onSubmit={handleSendReminders} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Message Template</span>
                <select
                  value={reminderTemplate}
                  onChange={(e) => setReminderTemplate(e.target.value as ReminderTemplateKey)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                >
                  <option value="Before Due">Before Due Date</option>
                  <option value="On Due Date">On Due Date</option>
                  <option value="Overdue Follow-up">Overdue Follow-up</option>
                </select>
              </label>

              <div className="p-3.5 rounded-sm bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Resolved Preview ({targetReminderRows[0]?.name})
                </span>
                <p className="font-body text-body-md text-light-on-surface">{previewMessage}</p>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setReminderModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Send &amp; Log Reminders
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
};
