import React, { useEffect, useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useAms } from '../context/AmsContext';
import type { Payment, PaymentMode } from '../types/ams';
import { formatINR, getTodayISTDate, printHtmlDocument } from '../utils/format';

export const PaymentsPage: React.FC = () => {
  const {
    state,
    currentUser,
    dashboardMetrics,
    preselectedPaymentCustomerId,
    setPreselectedPaymentCustomerId,
    getCustomerOutstanding,
    recordPayment,
    reversePayment,
    navigate,
    showToast,
  } = useAms();

  const selectableCustomers = useMemo(() => {
    return state.customers
      .filter((c) => c.status !== 'Archived')
      .sort((a, b) => getCustomerOutstanding(b.id) - getCustomerOutstanding(a.id));
  }, [state.customers, getCustomerOutstanding]);

  const [selectedCustId, setSelectedCustId] = useState<string>(
    preselectedPaymentCustomerId || selectableCustomers[0]?.id || 'CUS-000142'
  );
  const [amount, setAmount] = useState<string>('1350');
  const [mode, setMode] = useState<PaymentMode>('Cash');
  const [reference, setReference] = useState('');
  const [collectedBy, setCollectedBy] = useState(currentUser?.name || state.staff[0]?.name || 'Rajesh Patil');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [dupWarningMsg, setDupWarningMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Modals
  const [viewingReceipt, setViewingReceipt] = useState<Payment | null>(null);
  const [reversingReceipt, setReversingReceipt] = useState<Payment | null>(null);
  const [reversalReason, setReversalReason] = useState('');

  useEffect(() => {
    if (selectableCustomers.length > 0 && !selectableCustomers.some((c) => c.id === selectedCustId)) {
      const firstId = selectableCustomers[0].id;
      setSelectedCustId(firstId);
      const due = getCustomerOutstanding(firstId);
      setAmount(due > 0 ? String(due) : '500');
    }
  }, [selectableCustomers, selectedCustId, getCustomerOutstanding]);

  useEffect(() => {
    if (preselectedPaymentCustomerId) {
      setSelectedCustId(preselectedPaymentCustomerId);
      const due = getCustomerOutstanding(preselectedPaymentCustomerId);
      setAmount(due > 0 ? String(due) : '500');
      setPreselectedPaymentCustomerId(null);
    }
  }, [preselectedPaymentCustomerId, getCustomerOutstanding, setPreselectedPaymentCustomerId]);

  const handleCustomerChange = (cid: string) => {
    setSelectedCustId(cid);
    const due = getCustomerOutstanding(cid);
    setAmount(due > 0 ? String(due) : '500');
    setFormError(null);
    setDupWarningMsg(null);
  };

  const submitPayment = async (confirmDuplicate = false) => {
    setSaving(true);
    setFormError(null);
    const numericAmt = Number(amount);
    const res = await recordPayment({
      customerId: selectedCustId,
      amount: numericAmt,
      mode,
      reference,
      collectedBy,
      note,
      confirmDuplicate,
    });
    setSaving(false);

    if (res.duplicateWarning) {
      setDupWarningMsg(res.error || 'Duplicate payment detected.');
      return;
    }
    if (!res.ok) {
      setFormError(res.error || 'Unable to record payment.');
      return;
    }
    setDupWarningMsg(null);
    setReference('');
    setNote('');
    const nextDue = getCustomerOutstanding(selectedCustId);
    setAmount(nextDue > 0 ? String(Math.max(0, nextDue - numericAmt)) : '500');
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitPayment(false);
  };

  const handleReverseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversingReceipt || !reversalReason.trim()) return;
    await reversePayment(reversingReceipt.id, reversalReason);
    setReversingReceipt(null);
    setReversalReason('');
  };

  const handlePrintReceipt = (r: Payment) => {
    const remainingDue = getCustomerOutstanding(r.customerId);
    printHtmlDocument(
      `Receipt ${r.receiptNo}`,
      `<div class="header"><div><h2>${state.settings.businessName}</h2><p class="meta">${state.settings.address}</p></div><div style="text-align:right"><h3>${r.receiptNo}</h3><p class="meta">${r.paymentDate} IST</p></div></div>
       <p><strong>Customer:</strong> ${r.customerName} (${r.customerId})</p>
       <p><strong>Mode:</strong> ${r.mode}${r.reference ? ` (${r.reference})` : ''}</p>
       <p><strong>Collected By:</strong> ${r.collectedBy}</p>
       ${r.reversed ? `<p class="badge reversed">REVERSED (${r.reversedAt}): ${r.reversalReason || ''}</p>` : ''}
       <table><thead><tr><th>Allocated To</th><th class="right">Amount</th></tr></thead><tbody>
       ${r.allocations.map((a) => `<tr><td>${a.billId} (${a.cycle})</td><td class="right">${formatINR(a.allocatedAmount)}</td></tr>`).join('')}
       ${r.creditAdded > 0 ? `<tr><td>Advance Credit Added</td><td class="right">${formatINR(r.creditAdded)}</td></tr>` : ''}
       </tbody></table>
       <p class="total">Total Paid: ${formatINR(r.amount)}</p>
       <p class="meta">Remaining Customer Dues: ${formatINR(remainingDue)} • Business UPI: ${state.settings.upiId}</p>`
    );
  };

  const handleShareReceipt = (r: Payment) => {
    const shareText = `${state.settings.businessName} - Receipt ${r.receiptNo}: Received ${formatINR(r.amount)} via ${r.mode} from ${r.customerName} on ${r.paymentDate}. Collected by ${r.collectedBy}.`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareText).catch(() => {});
    }
    setViewingReceipt(null);
    showToast('Receipt message copied for WhatsApp / SMS sharing');
  };

  const collectors = useMemo(
    () => state.staff.filter((s) => s.active && (s.role === 'admin' || s.role === 'collector')),
    [state.staff]
  );

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Payments &amp; Daily Collection</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Record cash or UPI payments in under 30 seconds with automatic FIFO bill allocation.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="px-3.5 py-2 rounded-sm bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md tabular-nums">
            Today: {getTodayISTDate()}
          </span>
        </div>
      </div>

      {/* Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Record Payment Form */}
        <section className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-light-on-surface">Record Payment</h2>

          {formError && (
            <div role="alert" className="p-3 rounded-sm bg-light-error-container text-light-on-error-container text-body-md">
              {formError}
            </div>
          )}

          {dupWarningMsg && (
            <div role="alert" className="p-3.5 rounded-sm bg-warning-container text-on-warning-container flex flex-col gap-2.5">
              <p className="font-body text-body-md">{dupWarningMsg}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => submitPayment(true)}
                  className="min-h-[36px] px-3 py-1 rounded-sm bg-light-primary text-light-on-primary font-label text-label-md"
                >
                  Confirm &amp; Record Anyway
                </button>
                <button
                  type="button"
                  onClick={() => setDupWarningMsg(null)}
                  className="min-h-[36px] px-3 py-1 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleFormSubmit} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">Customer *</span>
              <select
                value={selectedCustId}
                onChange={(e) => handleCustomerChange(e.target.value)}
                className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
              >
                {selectableCustomers.map((c) => {
                  const due = getCustomerOutstanding(c.id);
                  return (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.id}) — {due > 0 ? `Due ${formatINR(due)}` : 'No Dues (Advance)'}
                    </option>
                  );
                })}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Amount (₹) *</span>
                <input
                  type="number"
                  min={1}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-lg font-semibold tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Mode *</span>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as PaymentMode)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Other">Other</option>
                </select>
              </label>
            </div>

            {(mode === 'UPI' || mode === 'Bank Transfer') && (
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">UPI / Bank Reference (UTR) *</span>
                <input
                  type="text"
                  required
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="e.g. UTR 62839104"
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">Collected By</span>
              <select
                value={collectedBy}
                onChange={(e) => setCollectedBy(e.target.value)}
                className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
              >
                {collectors.map((staff) => (
                  <option key={staff.id} value={staff.name}>
                    {staff.name} ({staff.roleLabel})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">Note (Optional)</span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Door-step cash collection"
                className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
              />
            </label>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] w-full rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-lg flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[20px]">receipt_long</span>
              {saving ? 'Saving...' : 'Save Payment & Issue Receipt'}
            </button>
          </form>
        </section>

        {/* Right: Daily Collection Summary & Ledger */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-4">
              <p className="font-label text-label-md text-light-on-surface-variant">Total Today</p>
              <p className="font-headline text-headline-md text-light-primary tabular-nums mt-1">
                {formatINR(dashboardMetrics.todayTotal)}
              </p>
            </div>
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-4">
              <p className="font-label text-label-md text-light-on-surface-variant">Cash Collected</p>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-1">
                {formatINR(dashboardMetrics.todayCash)}
              </p>
            </div>
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-4">
              <p className="font-label text-label-md text-light-on-surface-variant">UPI / Bank</p>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-1">
                {formatINR(dashboardMetrics.todayUpi)}
              </p>
            </div>
          </section>

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
            <div className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface">Today&apos;s Receipts &amp; Ledger</h2>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Never deleted; reversals require reason
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Receipt No.
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Customer
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Mode
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                      Amount
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {state.payments.map((r) => (
                    <tr key={r.id} className="hover:bg-light-surface-container-low">
                      <td className="px-4 py-3 font-mono text-mono-md">{r.receiptNo}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => navigate('customer-360', { customerId: r.customerId })}
                          className="font-label text-label-lg text-light-primary hover:underline text-left block"
                        >
                          {r.customerName}
                        </button>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {r.paymentDate} • {r.collectedBy}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-body text-body-md">
                        {r.mode}
                        {r.reference ? ` • ${r.reference}` : ''}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatINR(r.amount)}</td>
                      <td className="px-4 py-3 text-right">
                        {r.reversed ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingReceipt(r)}
                              className="min-h-[34px] px-2.5 py-1 rounded-sm border border-light-outline-variant text-light-on-surface font-label text-label-md"
                            >
                              View
                            </button>
                            <span className="px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-md">
                              Reversed
                            </span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingReceipt(r)}
                              className="min-h-[34px] px-2.5 py-1 rounded-sm border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReversingReceipt(r);
                                setReversalReason('');
                              }}
                              className="min-h-[34px] px-2.5 py-1 rounded-sm border border-light-outline-variant text-light-error font-label text-label-md hover:bg-light-error-container"
                            >
                              Reverse
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>

      {/* Receipt Preview Modal */}
      {viewingReceipt && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-3">
              <div>
                <p className="font-headline text-title-md text-light-on-surface">{state.settings.businessName}</p>
                <p className="font-mono text-mono-md text-light-primary">{viewingReceipt.receiptNo}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewingReceipt(null)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-sm flex items-center justify-center hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="flex flex-col gap-2 text-body-md">
              <p>
                <strong>Customer:</strong> {viewingReceipt.customerName} ({viewingReceipt.customerId})
              </p>
              <p>
                <strong>Amount Paid:</strong> {formatINR(viewingReceipt.amount)}
              </p>
              <p>
                <strong>Mode:</strong> {viewingReceipt.mode}
                {viewingReceipt.reference ? ` (${viewingReceipt.reference})` : ''}
              </p>
              <p>
                <strong>Collected By:</strong> {viewingReceipt.collectedBy}
              </p>
              <p>
                <strong>Date:</strong> {viewingReceipt.paymentDate} IST
              </p>
              {viewingReceipt.allocations.length > 0 && (
                <div className="p-3 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm flex flex-col gap-1">
                  <span className="font-label text-label-md">Bills Covered (FIFO)</span>
                  {viewingReceipt.allocations.map((a) => (
                    <div key={a.billId} className="flex justify-between tabular-nums">
                      <span>
                        {a.billId} ({a.cycle})
                      </span>
                      <span>{formatINR(a.allocatedAmount)}</span>
                    </div>
                  ))}
                  {viewingReceipt.creditAdded > 0 && (
                    <div className="flex justify-between text-light-primary tabular-nums">
                      <span>Advance Credit Added</span>
                      <span>{formatINR(viewingReceipt.creditAdded)}</span>
                    </div>
                  )}
                </div>
              )}
              {viewingReceipt.reversed && (
                <p className="p-2.5 rounded-sm bg-light-error-container text-light-on-error-container font-body text-body-sm">
                  Reversed ({viewingReceipt.reversedAt}): {viewingReceipt.reversalReason}
                </p>
              )}
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Remaining Dues: {formatINR(getCustomerOutstanding(viewingReceipt.customerId))} • UPI: {state.settings.upiId}
              </p>
            </div>
            <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => handlePrintReceipt(viewingReceipt)}
                className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
              >
                Print / PDF
              </button>
              <button
                type="button"
                onClick={() => handleShareReceipt(viewingReceipt)}
                className="min-h-[44px] px-4 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                Share Receipt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reverse Payment Modal */}
      {reversingReceipt && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Reverse Receipt {reversingReceipt.receiptNo}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Reversing {formatINR(reversingReceipt.amount)} for {reversingReceipt.customerName} restores the allocated bill
              balances and marks this receipt Reversed in the audit log.
            </p>
            <form onSubmit={handleReverseSubmit} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Mandatory Reversal Reason *</span>
                <input
                  type="text"
                  required
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  placeholder="e.g. Wrong customer selected / UPI transaction failed"
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>
              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setReversingReceipt(null)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-error text-light-on-error font-label text-label-lg"
                >
                  Confirm Reversal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
};
