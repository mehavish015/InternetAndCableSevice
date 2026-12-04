/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Toast } from './components/Toast';
import { AmsProvider, useAms } from './context/AmsContext';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { BillingPage } from './pages/BillingPage';
import { ComplaintsPage } from './pages/ComplaintsPage';
import { Customer360Page } from './pages/Customer360Page';
import { CustomersPage } from './pages/CustomersPage';
import { DuesPage } from './pages/DuesPage';
import { LoginPage } from './pages/LoginPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { PlansAreasPage } from './pages/PlansAreasPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsAuditPage } from './pages/SettingsAuditPage';
import { TechnicianJobsPage } from './pages/TechnicianJobsPage';

const FirstLoginPasswordModal: React.FC = () => {
  const { currentUser, changeOwnPassword, logout } = useAms();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!currentUser?.mustChangePassword) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSaving(true);
    const res = await changeOwnPassword(newPassword);
    setSaving(false);
    if (!res.ok) {
      setError(res.error || 'Could not update password.');
    }
  };

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/60 flex items-center justify-center p-4">
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
        <h2 className="font-headline text-headline-sm text-light-on-surface">
          Set New Password Required
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Welcome {currentUser.name}. Your account is using a temporary password. Please set a new personal password (minimum 8 characters) to continue.
        </p>
        {error && (
          <div role="alert" className="p-3 rounded-sm bg-light-error-container text-light-on-error-container text-body-md">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md">New Password *</span>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md">Confirm Password *</span>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
            />
          </label>
          <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => void logout()}
              className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
            >
              Sign Out
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const AmsRouter: React.FC = () => {
  const { currentUser, route } = useAms();

  if (!currentUser || route === 'login') {
    return <LoginPage />;
  }

  if (currentUser.role === 'technician' || route === 'technician') {
    return (
      <>
        <TechnicianJobsPage />
        <FirstLoginPasswordModal />
      </>
    );
  }

  const renderAdminScreen = () => {
    switch (route) {
      case 'dashboard':
        return <AdminDashboardPage />;
      case 'customers':
        return <CustomersPage />;
      case 'customer-360':
        return <Customer360Page />;
      case 'billing':
        return <BillingPage />;
      case 'payments':
        return <PaymentsPage />;
      case 'dues':
        return <DuesPage />;
      case 'complaints':
        return <ComplaintsPage />;
      case 'plans':
        return <PlansAreasPage />;
      case 'reports':
        return <ReportsPage />;
      case 'settings':
        return <SettingsAuditPage />;
      default:
        return <AdminDashboardPage />;
    }
  };

  return (
    <>
      {renderAdminScreen()}
      <FirstLoginPasswordModal />
    </>
  );
};

export default function App() {
  return (
    <AmsProvider>
      <AmsRouter />
      <Toast />
    </AmsProvider>
  );
}
