import React, { useEffect, useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useAms } from '../context/AmsContext';
import type { AuditEntry, UserRole } from '../types/ams';
import { downloadCSV, formatPhoneDisplay, getTodayISTDate } from '../utils/format';

export const SettingsAuditPage: React.FC = () => {
  const {
    state,
    backendMode,
    updateSettings,
    addStaffUser,
    resetStaffPassword,
    changeOwnPassword,
    toggleStaffActive,
    unlockStaffUser,
    resetDemoData,
    showToast,
  } = useAms();

  // Business Settings Form State
  const [businessName, setBusinessName] = useState(state.settings.businessName);
  const [contactPhone, setContactPhone] = useState(state.settings.contactPhone);
  const [defaultDueDay, setDefaultDueDay] = useState(String(state.settings.defaultDueDay));
  const [overdueThresholdDays, setOverdueThresholdDays] = useState(String(state.settings.overdueThresholdDays));
  const [complaintSlaHours, setComplaintSlaHours] = useState(String(state.settings.complaintSlaHours));
  const [upiId, setUpiId] = useState(state.settings.upiId);
  const [beforeDueTpl, setBeforeDueTpl] = useState(state.settings.reminderTemplates.beforeDue);
  const [onDueTpl, setOnDueTpl] = useState(state.settings.reminderTemplates.onDue);
  const [overdueTpl, setOverdueTpl] = useState(state.settings.reminderTemplates.overdue);

  // Staff Modals & Temp Password Display
  const [addStaffModalOpen, setAddStaffModalOpen] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<UserRole>('technician');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffError, setStaffError] = useState<string | null>(null);
  const [issuedCredNotice, setIssuedCredNotice] = useState<{ name: string; tempPassword: string } | null>(null);

  // Audit Filters
  const [auditUserFilter, setAuditUserFilter] = useState('all');
  const [auditEntityFilter, setAuditEntityFilter] = useState<'all' | AuditEntry['entityType']>('all');
  const [auditSearch, setAuditSearch] = useState('');

  // Reset Demo Confirmation
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  // Change Own Password Form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);

  useEffect(() => {
    setBusinessName(state.settings.businessName);
    setContactPhone(state.settings.contactPhone);
    setDefaultDueDay(String(state.settings.defaultDueDay));
    setOverdueThresholdDays(String(state.settings.overdueThresholdDays));
    setComplaintSlaHours(String(state.settings.complaintSlaHours));
    setUpiId(state.settings.upiId);
    setBeforeDueTpl(state.settings.reminderTemplates.beforeDue);
    setOnDueTpl(state.settings.reminderTemplates.onDue);
    setOverdueTpl(state.settings.reminderTemplates.overdue);
  }, [state.settings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      businessName: businessName.trim() || state.settings.businessName,
      contactPhone: contactPhone.trim() || state.settings.contactPhone,
      defaultDueDay: Math.min(28, Math.max(1, Number(defaultDueDay) || 10)),
      overdueThresholdDays: Math.max(7, Number(overdueThresholdDays) || 30),
      complaintSlaHours: Math.max(4, Number(complaintSlaHours) || 48),
      upiId: upiId.trim() || state.settings.upiId,
      reminderTemplates: {
        beforeDue: beforeDueTpl,
        onDue: onDueTpl,
        overdue: overdueTpl,
      },
    });
  };

  const handleAddStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffError(null);
    const res = await addStaffUser({
      name: staffName,
      role: staffRole,
      phone: staffPhone,
      email: staffEmail,
    });
    if (!res.ok) {
      setStaffError(res.error || 'Could not add staff user.');
      return;
    }
    setIssuedCredNotice({ name: staffName.trim(), tempPassword: res.tempPassword || '' });
    setAddStaffModalOpen(false);
    setStaffName('');
    setStaffPhone('');
    setStaffEmail('');
  };

  const handleResetPw = async (userId: string, name: string) => {
    const temp = await resetStaffPassword(userId);
    if (temp) {
      setIssuedCredNotice({ name, tempPassword: temp });
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }
    const res = await changeOwnPassword(newPassword, currentPassword);
    if (!res.ok) {
      setPwError(res.error || 'Could not update password.');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  const auditUsers = useMemo(
    () => Array.from(new Set(state.auditLog.map((a) => a.user))),
    [state.auditLog]
  );

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return state.auditLog.filter((entry) => {
      const matchUser = auditUserFilter === 'all' || entry.user === auditUserFilter;
      const matchEntity = auditEntityFilter === 'all' || entry.entityType === auditEntityFilter;
      const matchText =
        !q ||
        entry.action.toLowerCase().includes(q) ||
        entry.entityId.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        (entry.reason || '').toLowerCase().includes(q);
      return matchUser && matchEntity && matchText;
    });
  }, [state.auditLog, auditUserFilter, auditEntityFilter, auditSearch]);

  const handleExportAudit = () => {
    downloadCSV(
      `ams_audit_log_${getTodayISTDate().replace(/\//g, '_')}.csv`,
      ['Timestamp (IST)', 'User', 'Role', 'Action', 'Entity Type', 'Entity ID', 'Summary', 'Reason'],
      filteredAudit.map((a) => [a.timestamp, a.user, a.userRole, a.action, a.entityType, a.entityId, a.summary, a.reason || ''])
    );
    showToast('Exported audit log CSV');
  };

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Business Settings, Staff &amp; Audit Log
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Every sensitive change is recorded in the append-only audit trail.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (backendMode === 'live' ? void resetDemoData() : setResetConfirmOpen(true))}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-error hover:bg-light-error-container font-label text-label-lg"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">restart_alt</span>
          {backendMode === 'live' ? 'Sync from Server' : 'Reset Demo Data'}
        </button>
      </div>

      {/* Temp Password Issued Banner */}
      {issuedCredNotice && (
        <div
          role="status"
          className="p-4 rounded bg-success-container text-on-success-container border border-light-primary flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div>
            <p className="font-label text-label-lg">
              Temporary Password Issued for {issuedCredNotice.name}
            </p>
            <p className="font-body text-body-md mt-0.5">
              Share this one-time password:{' '}
              <span className="font-mono text-mono-md font-semibold px-2 py-0.5 rounded-sm bg-light-surface-container-lowest border border-light-outline-variant">
                {issuedCredNotice.tempPassword}
              </span>{' '}
              (User will be forced to change password on next login.)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIssuedCredNotice(null)}
            className="min-h-[36px] px-3 py-1 rounded-sm bg-light-primary text-light-on-primary font-label text-label-md shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Business Settings */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-light-on-surface">Business Rules &amp; Templates</h2>
          <form onSubmit={handleSaveSettings} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md">Business Name</span>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Office Phone</span>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Business UPI ID (for Receipts)</span>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md font-mono"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Default Due Day</span>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={defaultDueDay}
                  onChange={(e) => setDefaultDueDay(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Overdue Flag (Days)</span>
                <input
                  type="number"
                  min={7}
                  value={overdueThresholdDays}
                  onChange={(e) => setOverdueThresholdDays(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Complaint SLA (Hrs)</span>
                <input
                  type="number"
                  min={4}
                  value={complaintSlaHours}
                  onChange={(e) => setComplaintSlaHours(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md tabular-nums"
                />
              </label>
            </div>

            <div className="border-t border-light-outline-variant pt-3 flex flex-col gap-3">
              <p className="font-label text-label-md text-light-on-surface">
                Reminder Templates (Placeholders: {'{{name}}'}, {'{{amount}}'}, {'{{dueDate}}'}, {'{{upiId}}'})
              </p>
              <label className="flex flex-col gap-1">
                <span className="font-body text-body-sm text-light-on-surface-variant">Before Due Date</span>
                <textarea
                  rows={2}
                  value={beforeDueTpl}
                  onChange={(e) => setBeforeDueTpl(e.target.value)}
                  className="rounded-sm border border-light-outline-variant px-3 py-1.5 text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-body-sm text-light-on-surface-variant">On Due Date</span>
                <textarea
                  rows={2}
                  value={onDueTpl}
                  onChange={(e) => setOnDueTpl(e.target.value)}
                  className="rounded-sm border border-light-outline-variant px-3 py-1.5 text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-body-sm text-light-on-surface-variant">Overdue Follow-up</span>
                <textarea
                  rows={2}
                  value={overdueTpl}
                  onChange={(e) => setOverdueTpl(e.target.value)}
                  className="rounded-sm border border-light-outline-variant px-3 py-1.5 text-body-sm"
                />
              </label>
            </div>

            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg w-fit"
            >
              Save Settings
            </button>
          </form>
        </section>

        {/* Staff Directory */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">Staff Accounts</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Deactivated users retain historical attribution and cannot sign in.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setStaffError(null);
                setAddStaffModalOpen(true);
              }}
              className="min-h-[40px] px-3.5 py-1.5 rounded-sm bg-light-primary text-light-on-primary font-label text-label-md inline-flex items-center gap-1.5 shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">person_add</span>
              Add Staff
            </button>
          </div>

          <div className="flex flex-col gap-3">
            {state.staff.map((staff) => {
              const isLocked = Boolean(staff.lockedUntil && Date.now() < staff.lockedUntil);
              return (
                <div
                  key={staff.id}
                  className="p-3.5 rounded-sm bg-light-surface-container-low border border-light-outline-variant flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-label text-label-lg text-light-on-surface">{staff.name}</p>
                      {staff.active ? (
                        <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                          Active
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-label text-label-sm">
                          Inactive
                        </span>
                      )}
                      {isLocked && (
                        <span className="px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm">
                          Locked
                        </span>
                      )}
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      {staff.roleLabel} • {formatPhoneDisplay(staff.phone)} • {staff.email}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isLocked && (
                      <button
                        type="button"
                        onClick={() => unlockStaffUser(staff.id)}
                        className="min-h-[36px] px-3 py-1 rounded-sm bg-warning-container text-on-warning-container font-label text-label-md"
                      >
                        Unlock
                      </button>
                    )}
                    {staff.role !== 'admin' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleResetPw(staff.id, staff.name)}
                          className="min-h-[36px] px-3 py-1 rounded-sm border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container"
                        >
                          Reset Password
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStaffActive(staff.id)}
                          className="min-h-[36px] px-3 py-1 rounded-sm border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container"
                        >
                          {staff.active ? 'Deactivate' : 'Activate'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-light-outline-variant pt-4 flex flex-col gap-3">
            <h3 className="font-headline text-title-md text-light-on-surface">Change My Password</h3>
            {pwError && (
              <div role="alert" className="p-3 rounded-sm bg-light-error-container text-light-on-error-container text-body-sm">
                {pwError}
              </div>
            )}
            <form onSubmit={handleChangeOwnPassword} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Current Password</span>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="min-h-[40px] rounded-sm border border-light-outline-variant px-3 py-1.5 text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">New Password (8+ chars)</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="min-h-[40px] rounded-sm border border-light-outline-variant px-3 py-1.5 text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Confirm Password</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="min-h-[40px] rounded-sm border border-light-outline-variant px-3 py-1.5 text-body-sm"
                />
              </label>
              <button
                type="submit"
                className="sm:col-span-3 min-h-[40px] px-4 py-1.5 rounded-sm bg-light-primary text-light-on-primary font-label text-label-md w-fit"
              >
                Update My Password
              </button>
            </form>
          </div>
        </section>
      </div>

      {/* Append-Only Audit Log */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
        <div className="px-5 py-4 border-b border-light-outline-variant flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">Append-Only Audit Log</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Immutable ledger of user actions, edits, reversals, and access denials ({filteredAudit.length} entries)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="search"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Search action or entity..."
              className="min-h-[38px] rounded-sm border border-light-outline-variant bg-light-surface-container-low px-3 py-1 text-body-sm"
            />
            <select
              value={auditUserFilter}
              onChange={(e) => setAuditUserFilter(e.target.value)}
              aria-label="Filter audit by user"
              className="min-h-[38px] rounded-sm border border-light-outline-variant bg-light-surface-container-low px-3 py-1 font-label text-label-md"
            >
              <option value="all">All Users</option>
              {auditUsers.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            <select
              value={auditEntityFilter}
              onChange={(e) => setAuditEntityFilter(e.target.value as 'all' | AuditEntry['entityType'])}
              aria-label="Filter audit by entity"
              className="min-h-[38px] rounded-sm border border-light-outline-variant bg-light-surface-container-low px-3 py-1 font-label text-label-md"
            >
              <option value="all">All Entities</option>
              <option value="Payment">Payment</option>
              <option value="Bill">Bill</option>
              <option value="Customer">Customer</option>
              <option value="Connection">Connection</option>
              <option value="Complaint">Complaint</option>
              <option value="Plan">Plan</option>
              <option value="Area">Area</option>
              <option value="User">User</option>
              <option value="Settings">Settings</option>
              <option value="Import">Import</option>
            </select>
            <button
              type="button"
              onClick={handleExportAudit}
              className="min-h-[38px] px-3 py-1 rounded-sm border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low"
            >
              Export CSV
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">Timestamp (IST)</th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">User</th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">Action</th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">Entity &amp; Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredAudit.slice(0, 50).map((a) => (
                <tr key={a.id} className="hover:bg-light-surface-container-low">
                  <td className="px-5 py-3 font-mono text-mono-md tabular-nums whitespace-nowrap">{a.timestamp}</td>
                  <td className="px-5 py-3 font-body text-body-md">
                    {a.user}
                    <span className="block font-body text-body-sm text-light-on-surface-variant">{a.userRole}</span>
                  </td>
                  <td className="px-5 py-3">
                    <span className="font-label text-label-md text-light-primary">{a.action}</span>
                    <span className="block font-mono text-body-sm text-light-on-surface-variant">
                      {a.entityType} • {a.entityId}
                    </span>
                  </td>
                  <td className="px-5 py-3 font-body text-body-md">
                    {a.summary}
                    {a.reason && (
                      <span className="block font-body text-body-sm text-light-secondary mt-0.5">
                        Reason: {a.reason}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add Staff Modal */}
      {addStaffModalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Add Staff Account</h2>
            {staffError && (
              <div role="alert" className="p-3 rounded-sm bg-light-error-container text-light-on-error-container text-body-md">
                {staffError}
              </div>
            )}
            <form onSubmit={handleAddStaffSubmit} className="flex flex-col gap-3.5">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Full Name *</span>
                <input
                  type="text"
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="e.g. Rohan Deshpande"
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Role *</span>
                <select
                  value={staffRole}
                  onChange={(e) => setStaffRole(e.target.value as UserRole)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                >
                  <option value="technician">Field Technician</option>
                  <option value="collector">Collection Agent</option>
                  <option value="admin">Office Admin</option>
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">10-Digit Mobile Phone *</span>
                <input
                  type="tel"
                  required
                  value={staffPhone}
                  onChange={(e) => setStaffPhone(e.target.value)}
                  placeholder="9823012345"
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Email (Optional)</span>
                <input
                  type="email"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="rohan@newamarcable.in"
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>
              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setAddStaffModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Create &amp; Issue Temp Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Demo Data Modal */}
      {resetConfirmOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Reset Demo Data?</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              This restores all customers, bills, receipts, complaints, and audit entries back to the initial demonstration baseline.
            </p>
            <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  void resetDemoData();
                  setResetConfirmOpen(false);
                }}
                className="min-h-[44px] px-5 py-2 rounded-sm bg-light-error text-light-on-error font-label text-label-lg"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
