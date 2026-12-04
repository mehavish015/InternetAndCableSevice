import React, { useState } from 'react';
import { useAms } from '../context/AmsContext';

export const LoginPage: React.FC = () => {
  const { login, dashboardMetrics, backendMode, backendHealth, retryBackendConnection } = useAms();
  const [rolePreset, setRolePreset] = useState<'admin' | 'tech'>('admin');
  const [identifier, setIdentifier] = useState('9823000101');
  const [password, setPassword] = useState('AmarOps@2026');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showForgotInfo, setShowForgotInfo] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSelectRole = (nextRole: 'admin' | 'tech') => {
    setRolePreset(nextRole);
    setIdentifier(nextRole === 'admin' ? '9823000101' : '9765000202');
    setPassword('AmarOps@2026');
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      setErrorMsg('Please enter both your phone/email and password.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    const res = await login(identifier, password);
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Invalid login details.');
      return;
    }
    setErrorMsg(null);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface text-light-on-surface">
      {/* Left Brand Panel */}
      <section className="lg:w-5/12 bg-light-primary text-light-on-primary p-8 lg:p-12 flex flex-col justify-between gap-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-sm bg-light-on-primary text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
              router
            </span>
          </div>
          <div>
            <p className="font-headline text-headline-sm leading-tight">New Amar</p>
            <p className="font-body text-body-sm text-light-on-primary-container">Cable &amp; Internet Services</p>
          </div>
        </div>

        <div className="flex flex-col gap-5 max-w-md">
          <h1 className="font-headline text-display-lg-mobile lg:text-display-lg text-balance leading-tight">
            One trustworthy ledger for every customer, bill, and rupee.
          </h1>
          <p className="font-body text-body-lg text-light-on-primary-container text-pretty">
            Amar Management System (AMS) keeps monthly billing, cash &amp; UPI receipts, area dues, and field
            technician complaints in one place.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 pt-6 border-t border-light-primary-container">
          <div>
            <p className="font-headline text-headline-md tabular-nums">{dashboardMetrics.activeCustomers}</p>
            <p className="font-body text-body-sm text-light-on-primary-container">Active Households</p>
          </div>
          <div>
            <p className="font-headline text-headline-md tabular-nums">{dashboardMetrics.collectionEfficiency}%</p>
            <p className="font-body text-body-sm text-light-on-primary-container">30-Day Collection Rate</p>
          </div>
        </div>
      </section>

      {/* Right Sign-In Card */}
      <main className="flex-1 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded p-6 sm:p-8 flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-headline-md text-light-on-surface">Sign in to AMS</h2>
              <button
                type="button"
                onClick={() => void retryBackendConnection()}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-label text-label-sm border ${
                  backendMode === 'live' && backendHealth.dbConnected
                    ? 'bg-success-container text-on-success-container border-light-primary/30'
                    : backendMode === 'live'
                      ? 'bg-warning-container text-on-warning-container border-light-outline-variant'
                      : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant'
                }`}
                title="Click to re-check backend connection"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    backendMode === 'live' && backendHealth.dbConnected
                      ? 'bg-light-primary'
                      : 'bg-light-secondary'
                  }`}
                  aria-hidden="true"
                />
                {backendMode === 'checking'
                  ? 'Checking API...'
                  : backendMode === 'live' && backendHealth.dbConnected
                    ? 'Live Backend Connected'
                    : backendMode === 'live'
                      ? 'API Unreachable / DB Down'
                      : 'Demo Mode (Local)'}
              </button>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Use your registered 10-digit mobile number or email.
            </p>
          </div>

          {/* Role Quick-Switch Demo */}
          <div className="p-3 rounded-sm bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2">
            <span className="font-label text-label-md text-light-on-surface-variant">Quick Role Demo</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSelectRole('admin')}
                className={`min-h-[40px] px-3 py-1.5 rounded-sm font-label text-label-md transition-colors duration-100 whitespace-nowrap ${
                  rolePreset === 'admin'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container'
                }`}
              >
                Owner / Admin
              </button>
              <button
                type="button"
                onClick={() => handleSelectRole('tech')}
                className={`min-h-[40px] px-3 py-1.5 rounded-sm font-label text-label-md transition-colors duration-100 whitespace-nowrap ${
                  rolePreset === 'tech'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container'
                }`}
              >
                Field Technician
              </button>
            </div>
          </div>

          {/* Error Banner */}
          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-sm bg-light-error-container text-light-on-error-container font-body text-body-md flex items-start gap-2.5"
            >
              <span className="material-symbols-outlined text-[20px] shrink-0 mt-0.5" aria-hidden="true">
                error
              </span>
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">Phone number or Email</span>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. 9823000101 or rajesh@newamarcable.in"
                className="min-h-[44px] w-full rounded-sm border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2 text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">Password</span>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="min-h-[44px] w-full rounded-sm border border-light-outline-variant bg-light-surface-container-lowest pl-3.5 pr-12 py-2 text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 w-10 h-10 flex items-center justify-center rounded-sm text-light-on-surface-variant hover:bg-light-surface-container-low"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] w-full mt-2 rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-lg flex items-center justify-center gap-2 transition-colors duration-100"
            >
              <span>{submitting ? 'Signing in...' : 'Sign In to Workspace'}</span>
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </form>

          <div className="pt-4 border-t border-light-outline-variant flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowForgotInfo((v) => !v)}
              className="font-label text-label-md text-light-primary hover:underline"
            >
              Forgot password?
            </button>
            <span className="font-body text-body-sm text-light-on-surface-variant">Session timeout: 8 hrs</span>
          </div>

          {showForgotInfo && (
            <div className="p-3 rounded-sm bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm text-light-on-surface-variant">
              Staff passwords are reset by the Owner / Admin from Settings &amp; Staff Accounts.
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
