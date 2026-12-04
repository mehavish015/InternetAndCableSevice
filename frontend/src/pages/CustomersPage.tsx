import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useAms } from '../context/AmsContext';
import { downloadCSV, formatINR, formatPhoneDisplay } from '../utils/format';

interface ParsedCsvPreviewRow {
  rowNum: number;
  name: string;
  phone: string;
  area: string;
  address: string;
  internetPlan?: string;
  cablePlan?: string;
  openingBalance?: number;
  error?: string;
}

export const CustomersPage: React.FC = () => {
  const {
    state,
    globalSearchQuery,
    setGlobalSearchQuery,
    getCustomerOutstanding,
    dashboardMetrics,
    navigate,
    addCustomer,
    importCustomersCsv,
    showToast,
  } = useAms();

  const [areaFilter, setAreaFilter] = useState('all');
  const [duesFilter, setDuesFilter] = useState<'all' | 'overdue' | 'paid'>('all');
  const [showArchived, setShowArchived] = useState(false);

  // Add Customer Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAltPhone, setNewAltPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newArea, setNewArea] = useState(state.areas[0]?.name || 'Kothrud East');
  const [newAddress, setNewAddress] = useState('');
  const [newInternetPlanId, setNewInternetPlanId] = useState('PLN-INT-50');
  const [newCablePlanId, setNewCablePlanId] = useState('PLN-CAB-FAM');
  const [newNotes, setNewNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicatePhoneMatch, setDuplicatePhoneMatch] = useState<string | null>(null);
  const [confirmDuplicatePhone, setConfirmDuplicatePhone] = useState(false);

  // CSV Import Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFilename, setImportFilename] = useState('sample_customers_dec2026.csv');
  const [importRows, setImportRows] = useState<ParsedCsvPreviewRow[]>([
    {
      rowNum: 2,
      name: 'Rohan Deshpande',
      phone: '9823099881',
      area: 'Kothrud East',
      address: 'Flat 12, Shanti Niketan, Kothrud East',
      internetPlan: '100 Mbps Fiber',
      cablePlan: 'DEB Family HD',
      openingBalance: 850,
    },
    {
      rowNum: 3,
      name: 'Meera Kulkarni',
      phone: '9765088772',
      area: 'Karve Nagar',
      address: '21, Navsahyadri Society, Karve Nagar',
      internetPlan: '50 Mbps Fiber',
      openingBalance: 0,
    },
  ]);

  const activeInternetPlans = useMemo(
    () => state.plans.filter((p) => p.type === 'internet' && p.active),
    [state.plans]
  );
  const activeCablePlans = useMemo(
    () => state.plans.filter((p) => p.type === 'cable' && p.active),
    [state.plans]
  );

  const visibleCustomers = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    return state.customers.filter((c) => {
      if (!showArchived && c.status === 'Archived') return false;
      const due = getCustomerOutstanding(c.id);
      const matchQ =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.areaName.toLowerCase().includes(q);
      const matchArea = areaFilter === 'all' || c.areaName === areaFilter;
      const matchDues =
        duesFilter === 'all' || (duesFilter === 'overdue' && due > 0) || (duesFilter === 'paid' && due === 0);
      return matchQ && matchArea && matchDues;
    });
  }, [state.customers, showArchived, globalSearchQuery, areaFilter, duesFilter, getCustomerOutstanding]);

  const totalNonArchivedCount = useMemo(
    () => state.customers.filter((c) => showArchived || c.status !== 'Archived').length,
    [state.customers, showArchived]
  );

  const clearFilters = () => {
    setGlobalSearchQuery('');
    setAreaFilter('all');
    setDuesFilter('all');
    setShowArchived(false);
  };

  const handleOpenAddModal = () => {
    setNewName('');
    setNewPhone('');
    setNewAltPhone('');
    setNewEmail('');
    setNewArea(state.areas[0]?.name || 'Kothrud East');
    setNewAddress('');
    setNewInternetPlanId(activeInternetPlans[0]?.id || '');
    setNewCablePlanId(activeCablePlans[1]?.id || activeCablePlans[0]?.id || '');
    setNewNotes('');
    setFormError(null);
    setDuplicatePhoneMatch(null);
    setConfirmDuplicatePhone(false);
    setShowAddModal(true);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleanPhone = newPhone.replace(/\D/g, '');
    if (!newName.trim() || !newAddress.trim()) {
      setFormError('Full name, area, and service address are required.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setFormError('Primary phone must be a valid 10-digit Indian mobile number.');
      return;
    }

    const existing = state.customers.find((c) => c.phone === cleanPhone);
    if (existing && !confirmDuplicatePhone) {
      setDuplicatePhoneMatch(`${existing.name} (${existing.id})`);
      return;
    }

    const res = await addCustomer({
      name: newName,
      phone: cleanPhone,
      altPhone: newAltPhone,
      email: newEmail,
      areaName: newArea,
      address: newAddress,
      internetPlanId: newInternetPlanId || undefined,
      cablePlanId: newCablePlanId || undefined,
      notes: newNotes,
      confirmDuplicatePhone,
    });
    if (res.duplicateWarning) {
      setDuplicatePhoneMatch(res.error || 'Duplicate phone number found.');
      return;
    }
    if (!res.ok) {
      setFormError(res.error || 'Could not save customer.');
      return;
    }
    setShowAddModal(false);
  };

  const handleDownloadTemplate = () => {
    downloadCSV(
      'ams_customers_template.csv',
      ['Name', 'Phone', 'Area', 'Address', 'InternetPlan', 'CablePlan', 'OpeningBalance'],
      [
        ['Rohan Deshpande', '9823099881', 'Kothrud East', 'Flat 12, Shanti Niketan', '100 Mbps Fiber', 'DEB Family HD', 850],
        ['Meera Kulkarni', '9765088772', 'Karve Nagar', '21, Navsahyadri Society', '50 Mbps Fiber', '', 0],
      ]
    );
    showToast('Downloaded CSV import template');
  };

  const handleCsvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFilename(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        setImportRows([{ rowNum: 1, name: '', phone: '', area: '', address: '', error: 'CSV file is empty or missing rows.' }]);
        return;
      }
      const existingPhones = new Set(state.customers.map((c) => c.phone));
      const seenInFile = new Set<string>();
      const parsed: ParsedCsvPreviewRow[] = lines.slice(1).map((line, idx) => {
        const cols = line.split(',').map((s) => s.replace(/^"|"$/g, '').trim());
        const [name = '', phone = '', area = '', address = '', internetPlan = '', cablePlan = '', openingStr = '0'] = cols;
        const cleanPhone = phone.replace(/\D/g, '');
        let error: string | undefined;
        if (!name || !address) error = 'Missing name or address';
        else if (cleanPhone.length !== 10) error = 'Invalid 10-digit phone';
        else if (existingPhones.has(cleanPhone) || seenInFile.has(cleanPhone)) error = 'Duplicate phone number';
        seenInFile.add(cleanPhone);
        return {
          rowNum: idx + 2,
          name,
          phone: cleanPhone,
          area: area || 'Kothrud East',
          address,
          internetPlan: internetPlan || undefined,
          cablePlan: cablePlan || undefined,
          openingBalance: Number(openingStr) || 0,
          error,
        };
      });
      setImportRows(parsed);
    };
    reader.readAsText(file);
  };

  const validImportRows = importRows.filter((r) => !r.error);
  const invalidImportRows = importRows.filter((r) => Boolean(r.error));

  const handleConfirmImport = async () => {
    if (validImportRows.length === 0) {
      showToast('No valid rows to import', 'error');
      return;
    }
    await importCustomersCsv(validImportRows);
    setShowImportModal(false);
  };

  const customSearchHeaderLeft = (
    <div className="flex-1 max-w-md">
      <label className="flex flex-col">
        <span className="sr-only font-label text-label-md">Search customers</span>
        <div className="relative flex items-center">
          <span className="material-symbols-outlined text-[20px] text-light-outline absolute left-3 pointer-events-none" aria-hidden="true">
            search
          </span>
          <input
            type="search"
            value={globalSearchQuery}
            onChange={(e) => setGlobalSearchQuery(e.target.value)}
            placeholder="Search customer name, phone, or CUS-ID..."
            className="min-h-[44px] w-full rounded-sm border border-light-outline-variant bg-light-surface-container-low pl-10 pr-3.5 py-2 text-body-md text-light-on-surface placeholder:text-light-outline focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
          />
        </div>
      </label>
    </div>
  );

  return (
    <AppShell customHeaderLeft={customSearchHeaderLeft}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Customers Directory</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            {dashboardMetrics.activeCustomers} active households across {state.areas.length} service areas • Click any
            customer to open Customer 360.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-sm bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              upload_file
            </span>
            Import CSV
          </button>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              person_add
            </span>
            Add Customer
          </button>
        </div>
      </div>

      {/* Filters */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
            aria-label="Filter by area"
            className="min-h-[40px] rounded-sm border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 font-label text-label-md text-light-on-surface"
          >
            <option value="all">All Areas ({state.areas.length})</option>
            {state.areas.map((a) => (
              <option key={a.id} value={a.name}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            value={duesFilter}
            onChange={(e) => setDuesFilter(e.target.value as 'all' | 'overdue' | 'paid')}
            aria-label="Filter by payment status"
            className="min-h-[40px] rounded-sm border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 font-label text-label-md text-light-on-surface"
          >
            <option value="all">All Payment Statuses</option>
            <option value="overdue">Has Dues</option>
            <option value="paid">Paid / Clear</option>
          </select>

          <label className="inline-flex items-center gap-2 min-h-[40px] px-2 cursor-pointer font-label text-label-md text-light-on-surface-variant">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
            />
            Show Archived
          </label>

          <button
            type="button"
            onClick={clearFilters}
            className="min-h-[40px] px-3 py-1.5 rounded-sm text-light-primary font-label text-label-md hover:bg-light-surface-container-low"
          >
            Clear filters
          </button>
        </div>

        <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
          Showing {visibleCustomers.length} of {totalNonArchivedCount} detailed directory records
        </span>
      </section>

      {/* Customer Table */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
        {visibleCustomers.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">
                    Customer ID
                  </th>
                  <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">
                    Name &amp; Phone
                  </th>
                  <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">
                    Area
                  </th>
                  <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">
                    Connections
                  </th>
                  <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                    Outstanding
                  </th>
                  <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">
                    Status
                  </th>
                  <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {visibleCustomers.map((c) => {
                  const due = getCustomerOutstanding(c.id);
                  const connSummary =
                    c.connections.length > 0
                      ? c.connections
                          .map((conn) =>
                            conn.type === 'cable' && conn.selectedChannelIds && conn.selectedChannelIds.length > 0
                              ? `${conn.planName.replace(' Pack', '')} (+${conn.selectedChannelIds.length} Ch)`
                              : conn.planName.replace(' Pack', '')
                          )
                          .join(' + ')
                      : 'Pending Connection';

                  return (
                    <tr key={c.id} className="hover:bg-light-surface-container-low transition-colors duration-100">
                      <td className="px-5 py-3.5 font-mono text-mono-md text-light-on-surface-variant">{c.id}</td>
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => navigate('customer-360', { customerId: c.id })}
                          className="font-label text-label-lg text-light-primary hover:underline block text-left"
                        >
                          {c.name}
                        </button>
                        <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          {formatPhoneDisplay(c.phone)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-body text-body-md">{c.areaName}</td>
                      <td className="px-5 py-3.5 font-body text-body-md text-light-on-surface-variant">{connSummary}</td>
                      <td className="px-5 py-3.5 text-right">
                        <span
                          className={`font-body text-body-md tabular-nums ${
                            due > 0 ? 'font-semibold text-light-error' : 'text-light-primary'
                          }`}
                        >
                          {formatINR(due)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-md ${
                            c.status === 'Active'
                              ? 'bg-success-container text-on-success-container'
                              : c.status === 'Archived'
                                ? 'bg-light-surface-container-high text-light-on-surface-variant'
                                : 'bg-warning-container text-on-warning-container'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => navigate('customer-360', { customerId: c.id })}
                          className="inline-flex items-center justify-center min-h-[36px] px-3 py-1 rounded-sm border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container"
                        >
                          Open 360
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-10 text-center flex flex-col items-center gap-3">
            <p className="font-title text-title-md text-light-on-surface">No customers match these filters</p>
            <button
              type="button"
              onClick={clearFilters}
              className="min-h-[40px] px-4 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-md"
            >
              Clear filters
            </button>
          </div>
        )}
      </section>

      {/* Add Customer Modal */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-cust-title"
          className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4"
        >
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 flex flex-col gap-5">
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-3">
              <h2 id="add-cust-title" className="font-headline text-headline-sm text-light-on-surface">
                Add New Customer
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-sm flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-sm bg-light-error-container text-light-on-error-container font-body text-body-md">
                {formError}
              </div>
            )}

            {duplicatePhoneMatch && (
              <div className="p-3.5 rounded-sm bg-warning-container text-on-warning-container flex flex-col gap-2">
                <p className="font-label text-label-md">
                  Phone number already belongs to {duplicatePhoneMatch}.
                </p>
                <label className="inline-flex items-center gap-2 font-body text-body-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmDuplicatePhone}
                    onChange={(e) => setConfirmDuplicatePhone(e.target.checked)}
                    className="rounded border-light-outline-variant text-light-primary"
                  />
                  Confirm creating another household sharing this mobile number
                </label>
              </div>
            )}

            <form onSubmit={handleAddSubmit} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Full Name *</span>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Rohan Deshpande"
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">10-Digit Mobile *</span>
                  <input
                    type="tel"
                    required
                    value={newPhone}
                    onChange={(e) => {
                      setNewPhone(e.target.value);
                      setDuplicatePhoneMatch(null);
                      setConfirmDuplicatePhone(false);
                    }}
                    placeholder="9823012345"
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">Area *</span>
                  <select
                    value={newArea}
                    onChange={(e) => setNewArea(e.target.value)}
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                  >
                    {state.areas.map((a) => (
                      <option key={a.id} value={a.name}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">Alternate Phone</span>
                  <input
                    type="tel"
                    value={newAltPhone}
                    onChange={(e) => setNewAltPhone(e.target.value)}
                    placeholder="Optional"
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">Email</span>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="Optional"
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Service Address *</span>
                <input
                  type="text"
                  required
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="Flat / House No., Building, Landmark"
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">Internet Plan (Mbps)</span>
                  <select
                    value={newInternetPlanId}
                    onChange={(e) => setNewInternetPlanId(e.target.value)}
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                  >
                    <option value="">None</option>
                    {activeInternetPlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.speedLabel} {p.name} ({formatINR(p.price)}/mo)
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">DEB Cable Pack</span>
                  <select
                    value={newCablePlanId}
                    onChange={(e) => setNewCablePlanId(e.target.value)}
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                  >
                    <option value="">None</option>
                    {activeCablePlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatINR(p.price)}/mo)
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Notes (Optional)</span>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Preferred collection time or landmark"
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Save Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {showImportModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-csv-title"
          className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4"
        >
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-lg p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-3">
              <h2 id="import-csv-title" className="font-headline text-headline-sm text-light-on-surface">
                Import Customers &amp; Opening Balances
              </h2>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-sm flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <p className="font-body text-body-md text-light-on-surface-variant">
              Upload a CSV matching the AMS template. Duplicate phone numbers are flagged before import, and opening
              balances create an Opening Balance bill.
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 font-label text-label-md text-light-primary hover:underline"
              >
                <span className="material-symbols-outlined text-[18px]">download</span>
                Download CSV Template
              </button>
              <label className="inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 rounded-sm border border-light-outline-variant bg-light-surface-container-low cursor-pointer font-label text-label-md">
                <span className="material-symbols-outlined text-[18px]">attach_file</span>
                Upload .CSV
                <input type="file" accept=".csv,text/csv" onChange={handleCsvFileChange} className="sr-only" />
              </label>
            </div>

            <div className="p-4 rounded-sm bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-2">
              <span className="font-body text-body-md text-light-on-surface truncate">{importFilename}</span>
              <span className="font-label text-label-md text-light-primary shrink-0 tabular-nums">
                {validImportRows.length} valid • {invalidImportRows.length} errors
              </span>
            </div>

            {invalidImportRows.length > 0 && (
              <div className="max-h-28 overflow-y-auto p-3 rounded-sm bg-light-error-container text-light-on-error-container text-body-sm flex flex-col gap-1">
                {invalidImportRows.map((errRow) => (
                  <p key={errRow.rowNum}>
                    Row {errRow.rowNum}: {errRow.error}
                  </p>
                ))}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                Confirm Import ({validImportRows.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
