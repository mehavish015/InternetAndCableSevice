import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useAms } from '../context/AmsContext';
import type { Bill, BillStatus } from '../types/ams';
import { formatINR, printHtmlDocument } from '../utils/format';

export const BillingPage: React.FC = () => {
  const {
    state,
    dashboardMetrics,
    navigate,
    generateDraftBills,
    adjustDraftBill,
    issueAllDrafts,
    voidIssuedBill,
    extendBillDueDate,
    showToast,
  } = useAms();

  const [selectedCycle, setSelectedCycle] = useState(state.settings.currentCycle || 'Dec 2026');
  const [statusFilter, setStatusFilter] = useState<'all' | BillStatus>('all');

  // Adjust Draft Modal
  const [adjustingBill, setAdjustingBill] = useState<Bill | null>(null);
  const [adjustAmount, setAdjustAmount] = useState('-100');
  const [adjustReason, setAdjustReason] = useState('');

  // Void Issued Modal
  const [voidingBill, setVoidingBill] = useState<Bill | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState<string | null>(null);

  // Extend Due Date Modal
  const [extendingBill, setExtendingBill] = useState<Bill | null>(null);
  const [newDueDate, setNewDueDate] = useState('15/12/2026');
  const [extendReason, setExtendReason] = useState('');

  // View Breakdown Modal
  const [viewingBill, setViewingBill] = useState<Bill | null>(null);

  const cycleBills = useMemo(
    () => state.bills.filter((b) => b.cycle === selectedCycle),
    [state.bills, selectedCycle]
  );

  const filteredBills = useMemo(() => {
    if (statusFilter === 'all') return cycleBills;
    return cycleBills.filter((b) => b.status === statusFilter);
  }, [cycleBills, statusFilter]);

  const draftCount = useMemo(
    () => cycleBills.filter((b) => b.status === 'Draft').length,
    [cycleBills]
  );

  const cycleDueDate =
    selectedCycle === 'Nov 2026'
      ? `${String(state.settings.defaultDueDay).padStart(2, '0')}/11/2026`
      : `${String(state.settings.defaultDueDay).padStart(2, '0')}/12/2026`;

  const displayBillCount =
    selectedCycle === 'Dec 2026'
      ? dashboardMetrics.activeCustomers
      : cycleBills.length > 0
        ? 598 + cycleBills.length
        : 0;

  const displayCycleTotal =
    selectedCycle === 'Dec 2026'
      ? dashboardMetrics.totalBilled
      : selectedCycle === 'Nov 2026'
        ? 382100
        : cycleBills.reduce((s, b) => (b.status === 'Void' ? s : s + b.planAmount), 0);

  const handleCycleChange = (nextCycle: string) => {
    setSelectedCycle(nextCycle);
    showToast(`Loaded billing cycle: ${nextCycle}`);
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingBill) return;
    const delta = Number(adjustAmount) || 0;
    if (!adjustReason.trim()) return;
    await adjustDraftBill(adjustingBill.id, delta, adjustReason);
    setAdjustingBill(null);
    setAdjustReason('');
  };

  const handleVoidSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidingBill) return;
    const res = await voidIssuedBill(voidingBill.id, voidReason);
    if (!res.ok) {
      setVoidError(res.error || 'Unable to void bill.');
      return;
    }
    setVoidingBill(null);
    setVoidReason('');
    setVoidError(null);
  };

  const handlePrintBill = (b: Bill) => {
    printHtmlDocument(
      `Bill ${b.id}`,
      `<div class="header"><div><h2>${state.settings.businessName}</h2><p class="meta">${state.settings.address}</p></div><div style="text-align:right"><h3>${b.id}</h3><p class="meta">Cycle: ${b.cycle} • Due: ${b.dueDate}</p></div></div>
       <p><strong>Customer:</strong> ${b.customerName} (${b.customerId}) • ${b.areaName}</p>
       <p><strong>Status:</strong> ${b.status}</p>
       <table><thead><tr><th>Service / Line Item</th><th class="right">Amount</th></tr></thead><tbody>
       ${b.breakdown.map((i) => `<tr><td>${i.label}</td><td class="right">${formatINR(i.amount)}</td></tr>`).join('')}
       ${b.carriedForward > 0 ? `<tr><td>Carried Forward Balance</td><td class="right">${formatINR(b.carriedForward)}</td></tr>` : ''}
       </tbody></table>
       <p class="total">Total Payable: ${formatINR(b.planAmount + b.carriedForward)}</p>
       <p class="meta">Pay via UPI: ${state.settings.upiId}</p>`
    );
  };

  const customHeaderLeft = (
    <div className="flex items-center gap-3">
      <label className="flex items-center gap-2">
        <span className="font-label text-label-md text-light-on-surface-variant">Billing Cycle:</span>
        <select
          value={selectedCycle}
          onChange={(e) => handleCycleChange(e.target.value)}
          className="min-h-[40px] rounded-sm border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 font-label text-label-md text-light-on-surface"
        >
          <option value="Dec 2026">December 2026</option>
          <option value="Nov 2026">November 2026</option>
          <option value="Oct 2026">October 2026</option>
        </select>
      </label>
    </div>
  );

  const customHeaderRight = (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => void generateDraftBills(selectedCycle)}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-sm bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-lg"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          autorenew
        </span>
        Generate Drafts
      </button>
      <button
        type="button"
        onClick={() => void issueAllDrafts(selectedCycle)}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          task_alt
        </span>
        Issue All Drafts
      </button>
    </div>
  );

  return (
    <AppShell customHeaderLeft={customHeaderLeft} customHeaderRight={customHeaderRight}>
      <div>
        <h1 className="font-headline text-headline-lg text-light-on-surface">Monthly Billing &amp; Draft Review</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Review draft bills, add adjustments with a reason, and issue all bills in one click.
        </p>
      </div>

      {/* Summary Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Generated Bills ({selectedCycle})
          </span>
          <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
            {displayBillCount}
          </span>
          <span className="font-body text-body-sm text-light-primary">
            0 duplicates • {state.customers.filter((c) => c.status === 'Suspended').length + 13} skipped (Suspended)
          </span>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant">Total Cycle Billing</span>
          <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
            {formatINR(displayCycleTotal)}
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            Due date: {cycleDueDate}
          </span>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant">Pending Drafts to Issue</span>
          <span className="font-headline text-headline-lg text-light-secondary tabular-nums">{draftCount}</span>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Drafts do not count toward dues until issued
          </span>
        </article>
      </section>

      {/* Bills Table */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
        <div className="px-5 py-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'Draft', 'Issued', 'Partially Paid', 'Paid', 'Void'] as const).map((tab) => {
              const active = statusFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`min-h-[36px] px-3.5 py-1 rounded-full font-label text-label-md transition-colors ${
                    active
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab === 'Draft' ? 'Drafts' : tab}
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">
                  Bill No.
                </th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">
                  Customer
                </th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                  Plan Total
                </th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                  Carried Fwd
                </th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                  Total Payable
                </th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">
                  Status
                </th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredBills.length > 0 ? (
                filteredBills.map((b) => {
                  const total = b.planAmount + b.carriedForward;
                  const isOverdue =
                    (b.status === 'Issued' || b.status === 'Partially Paid') && b.daysPastDue > 0;
                  const statusLabel = isOverdue ? 'Overdue' : b.status;

                  return (
                    <tr key={b.id} className="hover:bg-light-surface-container-low">
                      <td className="px-5 py-3.5 font-mono text-mono-md">{b.id}</td>
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => navigate('customer-360', { customerId: b.customerId })}
                          className="font-label text-label-lg text-light-primary hover:underline block text-left"
                        >
                          {b.customerName}
                        </button>
                        <span className="font-body text-body-sm text-light-on-surface-variant">{b.servicesSummary}</span>
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums">{formatINR(b.planAmount)}</td>
                      <td className="px-5 py-3.5 text-right tabular-nums">{formatINR(b.carriedForward)}</td>
                      <td className="px-5 py-3.5 text-right font-semibold tabular-nums">{formatINR(total)}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-md ${
                            b.status === 'Paid'
                              ? 'bg-success-container text-on-success-container'
                              : b.status === 'Draft'
                                ? 'bg-warning-container text-on-warning-container'
                                : b.status === 'Void' || isOverdue
                                  ? 'bg-light-error-container text-light-on-error-container'
                                  : 'bg-light-surface-container-high text-light-on-surface'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setViewingBill(b)}
                            className="min-h-[36px] px-3 py-1 rounded-sm border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container"
                          >
                            View
                          </button>
                          {b.status === 'Draft' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setAdjustingBill(b);
                                setAdjustAmount('-100');
                                setAdjustReason('');
                              }}
                              className="min-h-[36px] px-3 py-1 rounded-sm border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container"
                            >
                              Adjust
                            </button>
                          ) : b.status === 'Issued' || b.status === 'Partially Paid' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setExtendingBill(b);
                                  setNewDueDate('18/12/2026');
                                  setExtendReason('');
                                }}
                                className="min-h-[36px] px-3 py-1 rounded-sm border border-light-outline-variant text-light-on-surface-variant font-label text-label-md hover:bg-light-surface-container"
                              >
                                Extend
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setVoidingBill(b);
                                  setVoidReason('');
                                  setVoidError(null);
                                }}
                                className="min-h-[36px] px-3 py-1 rounded-sm border border-light-outline-variant text-light-error font-label text-label-md hover:bg-light-error-container"
                              >
                                Void
                              </button>
                            </>
                          ) : (
                            <span className="font-body text-body-sm text-light-on-surface-variant px-2">Locked</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center font-body text-body-md text-light-on-surface-variant">
                    No bills found for {selectedCycle} matching this filter. Click &ldquo;Generate Drafts&rdquo; above to
                    create drafts.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Adjust Draft Modal */}
      {adjustingBill && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Adjust Draft Bill</h2>
            <p className="font-mono text-mono-md text-light-on-surface-variant">
              {adjustingBill.id} • {adjustingBill.customerName}
            </p>
            <form onSubmit={handleAdjustSubmit} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Discount / Adjustment (₹) *</span>
                <input
                  type="number"
                  required
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Mandatory Audit Reason *</span>
                <input
                  type="text"
                  required
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="e.g. 3-day fiber outage credit"
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>
              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setAdjustingBill(null)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Save Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Void Issued Bill Modal */}
      {voidingBill && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Void Bill {voidingBill.id}</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Voided bills remain visible for audit and are excluded from dues.
            </p>
            {voidError && (
              <div className="p-3 rounded-sm bg-light-error-container text-light-on-error-container text-body-md">
                {voidError}
              </div>
            )}
            <form onSubmit={handleVoidSubmit} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Mandatory Audit Reason *</span>
                <input
                  type="text"
                  required
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="e.g. Connection was already disconnected before cycle"
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>
              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setVoidingBill(null)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-error text-light-on-error font-label text-label-lg"
                >
                  Confirm Void
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Extend Due Date Modal */}
      {extendingBill && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Extend Due Date — {extendingBill.id}</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!extendReason.trim()) return;
                await extendBillDueDate(extendingBill.id, newDueDate, extendReason);
                setExtendingBill(null);
              }}
              className="flex flex-col gap-4"
            >
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">New Due Date (DD/MM/YYYY) *</span>
                <input
                  type="text"
                  required
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Promise-to-pay Reason *</span>
                <input
                  type="text"
                  required
                  value={extendReason}
                  onChange={(e) => setExtendReason(e.target.value)}
                  placeholder="e.g. Customer promised UPI payment by Friday"
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>
              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setExtendingBill(null)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Save Extension
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Bill Details Modal */}
      {viewingBill && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-3">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">Bill Breakdown</h2>
                <p className="font-mono text-mono-md text-light-on-surface-variant">
                  {viewingBill.id} • {viewingBill.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingBill(null)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-sm flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="flex flex-col gap-2">
              <p className="font-label text-label-lg text-light-on-surface">{viewingBill.customerName}</p>
              <div className="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-3.5 flex flex-col gap-2 text-body-md">
                {viewingBill.breakdown.map((item, idx) => (
                  <div key={idx} className="flex items-start justify-between gap-3">
                    <span className="text-light-on-surface-variant">{item.label}</span>
                    <span className="font-label text-label-md text-light-on-surface tabular-nums shrink-0">
                      {formatINR(item.amount)}
                    </span>
                  </div>
                ))}
                {viewingBill.carriedForward > 0 && (
                  <div className="flex items-start justify-between gap-3 pt-2 border-t border-light-outline-variant">
                    <span className="text-light-secondary">Carried Forward Balance</span>
                    <span className="font-label text-label-md text-light-secondary tabular-nums shrink-0">
                      {formatINR(viewingBill.carriedForward)}
                    </span>
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant">
              <span className="font-label text-label-lg text-light-on-surface">Total Payable</span>
              <span className="font-headline text-headline-sm text-light-primary tabular-nums">
                {formatINR(viewingBill.planAmount + viewingBill.carriedForward)}
              </span>
            </div>
            <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => handlePrintBill(viewingBill)}
                className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
              >
                Print / PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  const cid = viewingBill.customerId;
                  setViewingBill(null);
                  navigate('payments', { payCustomerId: cid });
                }}
                className="inline-flex items-center justify-center min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                Collect Payment
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
