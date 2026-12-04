import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useAms } from '../context/AmsContext';
import type { Bill, ComplaintPriority, Connection, ConnectionStatus, Payment, PaymentMode, PlanType } from '../types/ams';
import { formatINR, formatPhoneDisplay, getTodayISTDate, printHtmlDocument } from '../utils/format';

export const Customer360Page: React.FC = () => {
  const {
    state,
    selectedCustomerId,
    navigate,
    getCustomerOutstanding,
    updateCustomer,
    archiveCustomer,
    restoreCustomer,
    addCustomerNote,
    addConnection,
    updateConnectionStatus,
    updateCustomerDebChannels,
    recordPayment,
    createComplaint,
    showToast,
  } = useAms();

  const customer = useMemo(
    () => state.customers.find((c) => c.id === selectedCustomerId) || state.customers[0] || null,
    [state.customers, selectedCustomerId]
  );

  const outstanding = customer ? getCustomerOutstanding(customer.id) : 0;
  const customerBills = useMemo(
    () => (customer ? state.bills.filter((b) => b.customerId === customer.id) : []),
    [state.bills, customer]
  );
  const customerPayments = useMemo(
    () => (customer ? state.payments.filter((p) => p.customerId === customer.id) : []),
    [state.payments, customer]
  );
  const customerComplaints = useMemo(
    () => (customer ? state.complaints.filter((cmp) => cmp.customerId === customer.id) : []),
    [state.complaints, customer]
  );

  // Modals & Local State
  const [noteInput, setNoteInput] = useState('');

  // Quick Payment Modal
  const [showPayModal, setShowPayModal] = useState(false);
  const [payAmount, setPayAmount] = useState(outstanding > 0 ? String(outstanding) : '500');
  const [payMode, setPayMode] = useState<PaymentMode>('Cash');
  const [payRef, setPayRef] = useState('');
  const [payError, setPayError] = useState<string | null>(null);

  // DEB Channel Selector Modal
  const [channelModalConn, setChannelModalConn] = useState<Connection | null>(null);
  const [selectedChIds, setSelectedChIds] = useState<string[]>([]);

  // Add Connection Modal
  const [showAddConnModal, setShowAddConnModal] = useState(false);
  const [connType, setConnType] = useState<PlanType>('internet');
  const [connPlanId, setConnPlanId] = useState('PLN-INT-100');
  const [connDeviceId, setConnDeviceId] = useState('');
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('Active');

  // Connection Status Lifecycle Modal
  const [statusModalConn, setStatusModalConn] = useState<Connection | null>(null);
  const [nextConnStatus, setNextConnStatus] = useState<ConnectionStatus>('Active');
  const [statusReason, setStatusReason] = useState('');

  // Edit Customer Modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editName, setEditName] = useState(customer?.name || '');
  const [editPhone, setEditPhone] = useState(customer?.phone || '');
  const [editArea, setEditArea] = useState(customer?.areaName || '');
  const [editAddress, setEditAddress] = useState(customer?.address || '');

  // Archive Modal
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [archiveReason, setArchiveReason] = useState('');

  // Log Complaint Modal
  const [showCmpModal, setShowCmpModal] = useState(false);
  const [cmpCategory, setCmpCategory] = useState('No Signal / No Internet');
  const [cmpDesc, setCmpDesc] = useState('');
  const [cmpPrio, setCmpPrio] = useState<ComplaintPriority>('Urgent');
  const [cmpTechId, setCmpTechId] = useState(
    state.staff.find((s) => s.role === 'technician' && s.active)?.id || ''
  );

  // Receipt / Bill preview
  const [previewBill, setPreviewBill] = useState<Bill | null>(null);
  const [previewPayment, setPreviewPayment] = useState<Payment | null>(null);

  const openQuickPay = () => {
    setPayAmount(outstanding > 0 ? String(outstanding) : '500');
    setPayMode('Cash');
    setPayRef('');
    setPayError(null);
    setShowPayModal(true);
  };

  const handleQuickPaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    const amt = Number(payAmount) || 0;
    const res = await recordPayment({
      customerId: customer.id,
      amount: amt,
      mode: payMode,
      reference: payRef,
      collectedBy: state.staff[0]?.name || 'Rajesh Patil',
    });
    if (!res.ok) {
      setPayError(res.error || 'Could not record payment.');
      return;
    }
    setShowPayModal(false);
  };

  const openChannelModal = (conn: Connection) => {
    setChannelModalConn(conn);
    setSelectedChIds(conn.selectedChannelIds || []);
  };

  const handleSaveChannels = async () => {
    if (!channelModalConn || !customer) return;
    await updateCustomerDebChannels(customer.id, channelModalConn.id, selectedChIds);
    setChannelModalConn(null);
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim() || !customer) return;
    await addCustomerNote(customer.id, noteInput);
    setNoteInput('');
  };

  const handleOpenAddConn = () => {
    const firstInt = state.plans.find((p) => p.type === 'internet' && p.active);
    setConnType('internet');
    setConnPlanId(firstInt?.id || '');
    setConnDeviceId('');
    setConnStatus('Active');
    setShowAddConnModal(true);
  };

  const handleAddConnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connPlanId || !customer) return;
    await addConnection(customer.id, {
      type: connType,
      planId: connPlanId,
      deviceId: connDeviceId,
      installedAt: getTodayISTDate(),
      status: connStatus,
    });
    setShowAddConnModal(false);
  };

  const handleConnStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalConn || !customer) return;
    if ((nextConnStatus === 'Suspended' || nextConnStatus === 'Disconnected') && !statusReason.trim()) {
      showToast('A mandatory reason is required for Suspend/Disconnect', 'error');
      return;
    }
    await updateConnectionStatus(customer.id, statusModalConn.id, nextConnStatus, statusReason.trim() || undefined);
    setStatusModalConn(null);
    setStatusReason('');
  };

  const handlePrintReceipt = (p: Payment) => {
    printHtmlDocument(
      `Receipt ${p.receiptNo}`,
      `<div class="header"><div><h2>${state.settings.businessName}</h2><p class="meta">${state.settings.address}</p></div><div style="text-align:right"><h3>${p.receiptNo}</h3><p class="meta">${p.paymentDate} IST</p></div></div>
       <p><strong>Customer:</strong> ${p.customerName} (${p.customerId})</p>
       <p><strong>Payment Mode:</strong> ${p.mode}${p.reference ? ` (${p.reference})` : ''}</p>
       <p><strong>Collected By:</strong> ${p.collectedBy}</p>
       ${p.reversed ? `<p class="badge reversed">REVERSED: ${p.reversalReason || ''} (${p.reversedAt || ''})</p>` : ''}
       <table><thead><tr><th>Bill Allocation</th><th class="right">Amount</th></tr></thead><tbody>
       ${p.allocations.map((a) => `<tr><td>${a.billId} (${a.cycle})</td><td class="right">${formatINR(a.allocatedAmount)}</td></tr>`).join('')}
       ${p.creditAdded > 0 ? `<tr><td>Advance Credit Added</td><td class="right">${formatINR(p.creditAdded)}</td></tr>` : ''}
       </tbody></table>
       <p class="total">Total Paid: ${formatINR(p.amount)}</p>
       <p class="meta">UPI ID: ${state.settings.upiId}</p>`
    );
  };

  const modalBasePlan = channelModalConn ? state.plans.find((p) => p.id === channelModalConn.planId) : null;
  const modalBasePrice = modalBasePlan?.price || 350;
  const modalAddonSum = state.debChannels
    .filter((ch) => selectedChIds.includes(ch.id))
    .reduce((s, ch) => s + ch.price, 0);

  if (!customer) {
    return (
      <AppShell showTopSearch>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-8 text-center flex flex-col items-center gap-3">
          <p className="font-headline text-headline-sm text-light-on-surface">No customer selected or found</p>
          <button
            type="button"
            onClick={() => navigate('customers')}
            className="min-h-[44px] px-4 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
          >
            Back to Customers
          </button>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell showTopSearch>
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={() => navigate('customers')}
          className="inline-flex items-center gap-1.5 text-light-primary font-label text-label-md hover:underline w-fit"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_back
          </span>
          Back to Customers
        </button>

        {/* Customer Header Card */}
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-mono-md px-2 py-0.5 rounded-sm bg-light-surface-container text-light-on-surface-variant">
                {customer.id}
              </span>
              <h1 className="font-headline text-headline-lg text-light-on-surface">{customer.name}</h1>
              <span
                role="status"
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-md ${
                  customer.status === 'Active'
                    ? 'bg-success-container text-on-success-container'
                    : customer.status === 'Archived'
                      ? 'bg-light-surface-container-high text-light-on-surface-variant'
                      : 'bg-warning-container text-on-warning-container'
                }`}
              >
                {customer.status}
              </span>
              {customer.creditBalance > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-surface-variant text-light-primary font-label text-label-md tabular-nums">
                  Credit: {formatINR(customer.creditBalance)}
                </span>
              )}
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {formatPhoneDisplay(customer.phone)} • {customer.address}, {customer.areaName}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditName(customer.name);
                  setEditPhone(customer.phone);
                  setEditArea(customer.areaName);
                  setEditAddress(customer.address);
                  setShowEditModal(true);
                }}
                className="font-label text-label-md text-light-primary hover:underline"
              >
                Edit Profile
              </button>
              {customer.status === 'Archived' ? (
                <button
                  type="button"
                  onClick={() => restoreCustomer(customer.id)}
                  className="font-label text-label-md text-light-primary hover:underline"
                >
                  Restore Customer
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setArchiveReason('');
                    setShowArchiveModal(true);
                  }}
                  className="font-label text-label-md text-light-error hover:underline"
                >
                  Archive Customer
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t lg:border-t-0 pt-4 lg:pt-0 border-light-outline-variant">
            <div className="flex flex-col lg:items-end">
              <span className="font-label text-label-md text-light-on-surface-variant">Current Outstanding</span>
              <span
                className={`font-headline text-headline-lg tabular-nums ${
                  outstanding > 0 ? 'text-light-error' : 'text-light-primary'
                }`}
              >
                {formatINR(outstanding)}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={customer.status === 'Archived'}
                onClick={openQuickPay}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 font-label text-label-lg"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  payments
                </span>
                {outstanding > 0 ? `Record ${formatINR(outstanding)}` : 'Record Advance'}
              </button>
              <button
                type="button"
                onClick={() => setShowCmpModal(true)}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-sm bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-lg"
              >
                Log Complaint
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main 3-col layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left Column: Connections + Notes */}
        <div className="flex flex-col gap-6">
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Connections ({customer.connections.length})
              </h2>
              <button
                type="button"
                onClick={handleOpenAddConn}
                className="font-label text-label-md text-light-primary hover:underline"
              >
                + Add Connection
              </button>
            </div>

            <div className="flex flex-col gap-3">
              {customer.connections.map((conn) => {
                const selectedNames = state.debChannels
                  .filter((ch) => conn.selectedChannelIds?.includes(ch.id))
                  .map((ch) => ch.name);
                const basePlan = state.plans.find((p) => p.id === conn.planId);
                return (
                  <div
                    key={conn.id}
                    className="p-3.5 rounded-sm bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-label-lg text-light-on-surface flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                          {conn.type === 'internet' ? 'wifi' : 'tv'}
                        </span>
                        {conn.planName}
                      </span>
                      <span className="font-label text-label-md text-light-primary tabular-nums shrink-0">
                        {formatINR(conn.price)}/mo
                      </span>
                    </div>

                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {conn.deviceId} • {conn.status} since {conn.installedAt}
                      {conn.type === 'cable' && selectedNames.length > 0 && basePlan
                        ? ` • Base ${formatINR(basePlan.price)} + ${selectedNames.length} channels (${selectedNames.join(', ')})`
                        : ''}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {conn.type === 'cable' && (
                        <button
                          type="button"
                          onClick={() => openChannelModal(conn)}
                          className="min-h-[36px] px-3 py-1 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md hover:bg-light-surface-container"
                        >
                          Select DEB Channels
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setStatusModalConn(conn);
                          setNextConnStatus(conn.status === 'Active' ? 'Suspended' : 'Active');
                          setStatusReason('');
                        }}
                        className="min-h-[36px] px-3 py-1 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant font-label text-label-md hover:bg-light-surface-container"
                      >
                        Change Status
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-3">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Customer Notes</h2>
            <div className="flex flex-col gap-2.5">
              {customer.notes.length > 0 ? (
                customer.notes.map((n) => (
                  <div key={n.id} className="flex flex-col gap-1">
                    <div className="p-3 rounded-sm bg-light-surface-container-low text-body-md text-light-on-surface">
                      {n.text}
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Added by {n.author} • {n.createdAt}
                    </p>
                  </div>
                ))
              ) : (
                <p className="font-body text-body-sm text-light-on-surface-variant">No notes added yet.</p>
              )}
            </div>
            <form onSubmit={handleAddNote} className="flex gap-2 pt-2 border-t border-light-outline-variant">
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Add interaction note..."
                className="flex-1 min-h-[40px] rounded-sm border border-light-outline-variant px-3 py-1.5 text-body-md"
              />
              <button
                type="submit"
                className="min-h-[40px] px-3.5 py-1.5 rounded-sm bg-light-primary text-light-on-primary font-label text-label-md"
              >
                Add
              </button>
            </form>
          </section>
        </div>

        {/* Right 2 Columns: Bill History, Payment History, Complaints */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
            <div className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface">Bill History</h2>
              <span className="font-body text-body-sm text-light-on-surface-variant">Consolidated monthly bills</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Bill No.
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Cycle
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Due Date
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                      Amount
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {customerBills.map((b) => {
                    const isOverdue =
                      (b.status === 'Issued' || b.status === 'Partially Paid') && b.daysPastDue > 0;
                    const displayStatus = isOverdue ? 'Overdue' : b.status;
                    return (
                      <tr key={b.id} className="hover:bg-light-surface-container-low">
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setPreviewBill(b)}
                            className="font-mono text-mono-md text-light-primary hover:underline"
                          >
                            {b.id}
                          </button>
                        </td>
                        <td className="px-4 py-3 font-body text-body-md">{b.cycle}</td>
                        <td className="px-4 py-3 font-body text-body-md tabular-nums">{b.dueDate}</td>
                        <td className="px-4 py-3 font-body text-body-md font-semibold text-right tabular-nums">
                          {formatINR(b.planAmount)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-md ${
                              b.status === 'Paid'
                                ? 'bg-success-container text-on-success-container'
                                : isOverdue || b.status === 'Void'
                                  ? 'bg-light-error-container text-light-on-error-container'
                                  : 'bg-warning-container text-on-warning-container'
                            }`}
                          >
                            {displayStatus}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
            <div className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface">Payment History</h2>
              <span className="font-body text-body-sm text-light-on-surface-variant">Append-only ledger</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Receipt No.
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Date
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Mode / Ref
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant">
                      Collected By
                    </th>
                    <th scope="col" className="px-4 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {customerPayments.length > 0 ? (
                    customerPayments.map((p) => (
                      <tr key={p.id} className="hover:bg-light-surface-container-low">
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setPreviewPayment(p)}
                            className="font-mono text-mono-md text-light-primary hover:underline"
                          >
                            {p.receiptNo}
                          </button>
                          {p.reversed && (
                            <span className="ml-2 px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm">
                              Reversed
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-body text-body-md tabular-nums">{p.paymentDate}</td>
                        <td className="px-4 py-3 font-body text-body-md">
                          {p.mode}
                          {p.reference ? ` • ${p.reference}` : ''}
                        </td>
                        <td className="px-4 py-3 font-body text-body-md">{p.collectedBy}</td>
                        <td className="px-4 py-3 font-body text-body-md font-semibold text-right tabular-nums">
                          {formatINR(p.amount)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center font-body text-body-md text-light-on-surface-variant">
                        No recorded payments yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Complaints ({customerComplaints.filter((c) => c.status !== 'Resolved' && c.status !== 'Closed').length} Open)
              </h2>
              <button
                type="button"
                onClick={() => navigate('complaints')}
                className="font-label text-label-md text-light-primary hover:underline"
              >
                Manage in Queue
              </button>
            </div>
            {customerComplaints.length > 0 ? (
              customerComplaints.map((cmp) => (
                <div
                  key={cmp.id}
                  className="p-4 rounded-sm bg-light-surface-container-low border border-light-outline-variant flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-mono-md text-light-on-surface-variant">{cmp.id}</span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-label-md ${
                          cmp.priority === 'Urgent'
                            ? 'bg-light-error-container text-light-on-error-container'
                            : 'bg-light-surface-container-high text-light-on-surface-variant'
                        }`}
                      >
                        {cmp.priority}
                      </span>
                    </div>
                    <p className="font-label text-label-lg text-light-on-surface">{cmp.title}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Assigned to {cmp.assignedTechName || 'Unassigned'} • Logged {cmp.loggedAt}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full font-label text-label-md w-fit ${
                      cmp.status === 'Resolved' || cmp.status === 'Closed'
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-warning-container text-on-warning-container'
                    }`}
                  >
                    {cmp.status}
                  </span>
                </div>
              ))
            ) : (
              <p className="font-body text-body-md text-light-on-surface-variant">No complaints logged for this customer.</p>
            )}
          </section>
        </div>
      </div>

      {/* Quick Payment Modal */}
      {showPayModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Record Payment — {customer.name}</h2>
            {payError && (
              <div className="p-3 rounded-sm bg-light-error-container text-light-on-error-container text-body-md">{payError}</div>
            )}
            <form onSubmit={handleQuickPaySubmit} className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md">Amount (₹) *</span>
                  <input
                    type="number"
                    min={1}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-lg font-semibold tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md">Mode *</span>
                  <select
                    value={payMode}
                    onChange={(e) => setPayMode(e.target.value as PaymentMode)}
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </label>
              </div>
              {payMode !== 'Cash' && (
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md">UTR / Reference *</span>
                  <input
                    type="text"
                    required
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="e.g. UTR 62839104"
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                  />
                </label>
              )}
              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setShowPayModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Save &amp; Issue Receipt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DEB Channel Selector Modal */}
      {channelModalConn && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-3">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">DEB Cable Channels</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {channelModalConn.deviceId} • Base Pack {formatINR(modalBasePrice)}/mo
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChannelModalConn(null)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-sm flex items-center justify-center hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="flex flex-col gap-2 max-h-72 overflow-y-auto">
              {state.debChannels.map((ch) => {
                const checked = selectedChIds.includes(ch.id);
                return (
                  <label
                    key={ch.id}
                    className="flex items-center justify-between p-2.5 rounded-sm border border-light-outline-variant bg-light-surface-container-low cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedChIds((prev) =>
                            checked ? prev.filter((id) => id !== ch.id) : [...prev, ch.id]
                          )
                        }
                        className="rounded border-light-outline-variant text-light-primary"
                      />
                      <span className="font-label text-label-md">{ch.name}</span>
                    </span>
                    <span className="font-mono text-mono-md tabular-nums">{formatINR(ch.price)}</span>
                  </label>
                );
              })}
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-light-outline-variant">
              <span className="font-headline text-title-md text-light-primary tabular-nums">
                Total: {formatINR(modalBasePrice + modalAddonSum)}/mo
              </span>
              <button
                type="button"
                onClick={handleSaveChannels}
                className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                Save Channels
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Connection Modal */}
      {showAddConnModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Add Connection</h2>
            <form onSubmit={handleAddConnSubmit} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Connection Type *</span>
                <select
                  value={connType}
                  onChange={(e) => {
                    const nextType = e.target.value as PlanType;
                    setConnType(nextType);
                    const matching = state.plans.find((p) => p.type === nextType && p.active);
                    setConnPlanId(matching?.id || '');
                  }}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                >
                  <option value="internet">Internet (Mbps)</option>
                  <option value="cable">DEB Cable Pack</option>
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Plan *</span>
                <select
                  value={connPlanId}
                  onChange={(e) => setConnPlanId(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                >
                  {state.plans
                    .filter((p) => p.type === connType && p.active)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.speedLabel ? `${p.speedLabel} ` : ''}
                        {p.name} ({formatINR(p.price)}/mo)
                      </option>
                    ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md">Device ID (ONT / STB)</span>
                  <input
                    type="text"
                    value={connDeviceId}
                    onChange={(e) => setConnDeviceId(e.target.value)}
                    placeholder="Optional"
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md">Initial Status</span>
                  <select
                    value={connStatus}
                    onChange={(e) => setConnStatus(e.target.value as ConnectionStatus)}
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                  >
                    <option value="Active">Active</option>
                    <option value="Pending Installation">Pending Installation</option>
                  </select>
                </label>
              </div>
              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setShowAddConnModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Add Connection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Connection Status Lifecycle Modal */}
      {statusModalConn && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Update Connection Status</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">{statusModalConn.planName}</p>
            <form onSubmit={handleConnStatusSubmit} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">New Status</span>
                <select
                  value={nextConnStatus}
                  onChange={(e) => setNextConnStatus(e.target.value as ConnectionStatus)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                >
                  <option value="Pending Installation">Pending Installation</option>
                  <option value="Active">Active</option>
                  <option value="Suspended">Suspended</option>
                  <option value="Disconnected">Disconnected</option>
                </select>
              </label>
              {(nextConnStatus === 'Suspended' || nextConnStatus === 'Disconnected') && (
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md">Mandatory Reason *</span>
                  <input
                    type="text"
                    required
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                    placeholder="e.g. Non-payment >60 days or customer requested shift"
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                  />
                </label>
              )}
              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setStatusModalConn(null)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Update Status
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Customer Modal */}
      {showEditModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Edit Customer Details</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await updateCustomer(customer.id, { name: editName, phone: editPhone, areaName: editArea, address: editAddress });
                setShowEditModal(false);
              }}
              className="flex flex-col gap-4"
            >
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Full Name *</span>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Phone *</span>
                <input
                  type="tel"
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Area *</span>
                <select
                  value={editArea}
                  onChange={(e) => setEditArea(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                >
                  {state.areas.map((a) => (
                    <option key={a.id} value={a.name}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Address *</span>
                <input
                  type="text"
                  required
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>
              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Archive Customer Modal */}
      {showArchiveModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Archive {customer.name}</h2>
            {outstanding > 0 && (
              <div className="p-3 rounded-sm bg-light-error-container text-light-on-error-container font-body text-body-md">
                Warning: This customer has {formatINR(outstanding)} in outstanding dues. Enter a mandatory audit reason to
                archive.
              </div>
            )}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await archiveCustomer(customer.id, archiveReason);
                if (res.ok) setShowArchiveModal(false);
              }}
              className="flex flex-col gap-4"
            >
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Mandatory Audit Reason *</span>
                <input
                  type="text"
                  required
                  value={archiveReason}
                  onChange={(e) => setArchiveReason(e.target.value)}
                  placeholder="e.g. Relocated outside service area"
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>
              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setShowArchiveModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-error text-light-on-error font-label text-label-lg"
                >
                  Archive Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Log Complaint Modal */}
      {showCmpModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Log Complaint — {customer.name}</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await createComplaint({
                  customerId: customer.id,
                  category: cmpCategory,
                  title: cmpDesc.trim() || cmpCategory,
                  description: cmpDesc.trim() || cmpCategory,
                  priority: cmpPrio,
                  channel: 'Phone',
                  assignedTechId: cmpTechId || null,
                });
                setShowCmpModal(false);
                setCmpDesc('');
              }}
              className="flex flex-col gap-4"
            >
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md">Category</span>
                  <select
                    value={cmpCategory}
                    onChange={(e) => setCmpCategory(e.target.value)}
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                  >
                    <option value="No Signal / No Internet">No Signal / No Internet</option>
                    <option value="Slow Speed">Slow Speed</option>
                    <option value="Equipment Fault">Equipment Fault</option>
                    <option value="Billing">Billing</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md">Priority</span>
                  <select
                    value={cmpPrio}
                    onChange={(e) => setCmpPrio(e.target.value as ComplaintPriority)}
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                  >
                    <option value="Normal">Normal</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </label>
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Issue Details</span>
                <input
                  type="text"
                  value={cmpDesc}
                  onChange={(e) => setCmpDesc(e.target.value)}
                  placeholder="e.g. LOS blinking red on router"
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Assign Technician</span>
                <select
                  value={cmpTechId}
                  onChange={(e) => setCmpTechId(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                >
                  <option value="">Leave Unassigned (Open)</option>
                  {state.staff
                    .filter((s) => s.role === 'technician' && s.active)
                    .map((tech) => (
                      <option key={tech.id} value={tech.id}>
                        {tech.name}
                      </option>
                    ))}
                </select>
              </label>
              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setShowCmpModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Create Ticket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bill Preview Modal */}
      {previewBill && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-3">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">Bill Breakdown</h2>
                <p className="font-mono text-mono-md text-light-on-surface-variant">
                  {previewBill.id} • {previewBill.cycle} • {previewBill.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewBill(null)}
                className="w-9 h-9 rounded-sm flex items-center justify-center hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-3.5 flex flex-col gap-2 text-body-md">
              {previewBill.breakdown.map((item, idx) => (
                <div key={idx} className="flex items-start justify-between gap-3">
                  <span className="text-light-on-surface-variant">{item.label}</span>
                  <span className="font-label text-label-md text-light-on-surface tabular-nums shrink-0">
                    {formatINR(item.amount)}
                  </span>
                </div>
              ))}
              {previewBill.carriedForward > 0 && (
                <div className="flex items-start justify-between gap-3 pt-2 border-t border-light-outline-variant">
                  <span className="text-light-secondary">Carried Forward Balance</span>
                  <span className="font-label text-label-md text-light-secondary tabular-nums shrink-0">
                    {formatINR(previewBill.carriedForward)}
                  </span>
                </div>
              )}
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant">
              <span className="font-label text-label-lg">Total Payable</span>
              <span className="font-headline text-headline-sm text-light-primary tabular-nums">
                {formatINR(previewBill.planAmount + previewBill.carriedForward)}
              </span>
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPreviewBill(null)}
                className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Receipt Preview Modal */}
      {previewPayment && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-3">
              <div>
                <p className="font-headline text-title-md text-light-on-surface">{state.settings.businessName}</p>
                <p className="font-mono text-mono-md text-light-primary">{previewPayment.receiptNo}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPayment(null)}
                className="w-9 h-9 rounded-sm flex items-center justify-center hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="flex flex-col gap-2 text-body-md">
              <p>
                <strong>Customer:</strong> {previewPayment.customerName}
              </p>
              <p>
                <strong>Amount Paid:</strong> {formatINR(previewPayment.amount)}
              </p>
              <p>
                <strong>Mode:</strong> {previewPayment.mode}
                {previewPayment.reference ? ` (${previewPayment.reference})` : ''}
              </p>
              <p>
                <strong>Collected By:</strong> {previewPayment.collectedBy}
              </p>
              <p>
                <strong>Date:</strong> {previewPayment.paymentDate} IST
              </p>
              {previewPayment.reversed && (
                <p className="p-2.5 rounded-sm bg-light-error-container text-light-on-error-container font-body text-body-sm">
                  Reversed ({previewPayment.reversedAt}): {previewPayment.reversalReason}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => handlePrintReceipt(previewPayment)}
                className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
              >
                Print / PDF
              </button>
              <button
                type="button"
                onClick={() => setPreviewPayment(null)}
                className="min-h-[44px] px-4 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
