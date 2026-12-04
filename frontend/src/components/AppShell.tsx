import React, { useState } from 'react';
import { type AppRoute, useAms } from '../context/AmsContext';
import { getInitials } from '../utils/format';

interface AppShellProps {
  children: React.ReactNode;
  showTopSearch?: boolean;
  customHeaderRight?: React.ReactNode;
  customHeaderLeft?: React.ReactNode;
}

const NAV_ITEMS: { id: AppRoute; label: string; icon: string; matchRoutes?: AppRoute[] }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'customers', label: 'Customers', icon: 'group', matchRoutes: ['customers', 'customer-360'] },
  { id: 'billing', label: 'Billing', icon: 'receipt' },
  { id: 'payments', label: 'Payments', icon: 'payments' },
  { id: 'dues', label: 'Dues', icon: 'account_balance_wallet' },
  { id: 'complaints', label: 'Complaints', icon: 'build' },
  { id: 'plans', label: 'Plans & Areas', icon: 'wifi' },
  { id: 'reports', label: 'Reports', icon: 'bar_chart' },
  { id: 'settings', label: 'Settings & Audit', icon: 'settings' },
];

export const AppShell: React.FC<AppShellProps> = ({
  children,
  showTopSearch = false,
  customHeaderLeft,
  customHeaderRight,
}) => {
  const {
    state,
    currentUser,
    route,
    backendMode,
    syncing,
    refreshData,
    navigate,
    logout,
    dashboardMetrics,
    globalSearchQuery,
    setGlobalSearchQuery,
  } = useAms();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate('customers');
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface text-light-on-surface">
      {/* Persistent Left Sidebar */}
      <aside className="w-full lg:w-[240px] lg:min-h-screen shrink-0 bg-light-surface-container-lowest border-b lg:border-b-0 lg:border-r border-light-outline-variant flex flex-col justify-between no-print">
        <div>
          <div className="px-5 py-4 lg:py-5 border-b border-light-outline-variant flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="flex items-center gap-3 text-left min-w-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-primary rounded-sm"
            >
              <div className="w-9 h-9 rounded-sm bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  router
                </span>
              </div>
              <div className="min-w-0">
                <p className="font-headline text-title-md text-light-on-surface leading-tight truncate">New Amar</p>
                <p className="font-body text-body-sm text-light-on-surface-variant truncate">Cable &amp; Internet</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden w-11 h-11 rounded-sm border border-light-outline-variant flex items-center justify-center text-light-on-surface hover:bg-light-surface-container-low"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                {mobileMenuOpen ? 'close' : 'menu'}
              </span>
            </button>
          </div>

          <nav
            aria-label="Main navigation"
            className={`${mobileMenuOpen ? 'flex' : 'hidden'} lg:flex p-3 flex-col gap-1`}
          >
            {NAV_ITEMS.map((item) => {
              const isActive = item.matchRoutes ? item.matchRoutes.includes(route) : route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigate(item.id);
                    setMobileMenuOpen(false);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full text-left flex items-center justify-between px-3 py-2.5 rounded-sm transition-colors duration-100 whitespace-nowrap ${
                    isActive
                      ? 'bg-light-surface-variant text-light-primary font-label text-label-lg'
                      : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface font-body text-body-md'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className={`material-symbols-outlined text-[20px] ${
                        isActive ? 'material-symbols-filled' : ''
                      }`}
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'complaints' && dashboardMetrics.openComplaints > 0 && (
                    <span
                      role="status"
                      aria-label={`${dashboardMetrics.openComplaints} open complaints`}
                      className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-light-error text-light-on-error tabular-nums font-label text-label-md"
                    >
                      {dashboardMetrics.openComplaints}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div
          className={`${
            mobileMenuOpen ? 'flex' : 'hidden'
          } lg:flex flex-col gap-3 p-4 border-t border-light-outline-variant`}
        >
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm bg-light-surface-container-low border border-light-outline-variant">
            <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant">
              <span
                className={`w-2 h-2 rounded-full ${
                  backendMode === 'live' ? 'bg-light-primary' : 'bg-light-secondary'
                }`}
                aria-hidden="true"
              />
              {backendMode === 'live' ? 'Live API • MongoDB' : 'Demo Mode (Local)'}
            </span>
            {backendMode === 'live' && (
              <button
                type="button"
                onClick={() => void refreshData()}
                disabled={syncing}
                title="Sync from backend"
                aria-label="Sync from backend"
                className="text-light-primary hover:underline font-label text-label-sm disabled:opacity-50"
              >
                {syncing ? 'Syncing...' : 'Sync'}
              </button>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-light-surface-container-high text-light-on-surface flex items-center justify-center font-label text-label-md shrink-0">
                {getInitials(currentUser?.name || 'Rajesh Patil')}
              </div>
              <div className="min-w-0">
                <p className="font-label text-label-lg text-light-on-surface truncate">
                  {currentUser?.name || 'Rajesh Patil'}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                  {currentUser?.roleLabel || 'Owner / Admin'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Sign out"
              title="Sign out"
              className="w-10 h-10 rounded-sm flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-error transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                logout
              </span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {(showTopSearch || customHeaderLeft || customHeaderRight) && (
          <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
            {customHeaderLeft ? (
              customHeaderLeft
            ) : (
              <form onSubmit={handleSearchSubmit} className="flex-1 max-w-md">
                <label className="flex flex-col">
                  <span className="sr-only font-label text-label-md">Search customers</span>
                  <div className="relative flex items-center">
                    <span
                      className="material-symbols-outlined text-[20px] text-light-outline absolute left-3 pointer-events-none"
                      aria-hidden="true"
                    >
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
              </form>
            )}

            {customHeaderRight ? (
              customHeaderRight
            ) : (
              <div className="flex items-center gap-3 shrink-0">
                <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container-low text-light-on-surface-variant font-label text-label-md whitespace-nowrap">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    calendar_month
                  </span>
                  Cycle: {state.settings.currentCycle}
                </span>
                <button
                  type="button"
                  onClick={() => navigate('payments')}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-100 whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    payments
                  </span>
                  <span className="font-label text-label-lg">Record Payment</span>
                </button>
              </div>
            )}
          </header>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1360px] w-full mx-auto flex flex-col gap-6">{children}</main>
      </div>
    </div>
  );
};
