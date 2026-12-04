import React from 'react';
import { AppShell } from '../components/AppShell';
import { useAms } from '../context/AmsContext';
import { downloadCSV, formatINR } from '../utils/format';

export const AdminDashboardPage: React.FC = () => {
  const { state, dashboardMetrics, areaAggregates, navigate, showToast } = useAms();

  const handleExportAreaCsv = () => {
    downloadCSV(
      'area_dues_02_12_2026.csv',
      ['Area', 'Customers', 'Billed (INR)', 'Collected (INR)', 'Pending (INR)', 'Open Tickets', 'SLA Overdue', 'Efficiency (%)'],
      areaAggregates.map((a) => [
        a.areaName,
        a.customers,
        a.billed,
        a.collected,
        a.pending,
        a.openTickets,
        a.slaTickets,
        a.efficiency,
      ])
    );
    showToast('Exported area_dues_02_12_2026.csv');
  };

  const progressWidth = `${Math.min(100, Math.max(0, Math.round(dashboardMetrics.collectionEfficiency)))}%`;

  return (
    <AppShell showTopSearch>
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Operations Overview</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Wednesday, 02/12/2026 • Last synced 11:20 AM IST
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('billing')}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-sm bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:bg-light-surface-container-low transition-colors duration-100 font-label text-label-lg"
          >
            Generate Monthly Bills
          </button>
          <button
            type="button"
            onClick={() => navigate('complaints')}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-sm bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:bg-light-surface-container-low transition-colors duration-100 font-label text-label-lg"
          >
            Log Complaint
          </button>
        </div>
      </div>

      {/* Top Financial Pulse */}
      <section aria-label="Key metrics" className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
        <button
          type="button"
          onClick={() => navigate('reports')}
          className="text-left h-full bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col justify-between gap-3 hover:bg-light-surface-container-low transition-colors duration-100"
        >
          <header className="w-full flex items-center justify-between gap-2">
            <h2 className="font-label text-label-lg text-light-on-surface-variant">Collection Efficiency (30d)</h2>
            <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
              trending_up
            </span>
          </header>
          <div className="w-full flex flex-col gap-2">
            <p className="font-headline text-display-lg-mobile lg:text-display-lg text-light-on-surface tabular-nums">
              {dashboardMetrics.collectionEfficiency}%
            </p>
            <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
              <div className="h-full bg-light-primary rounded-full transition-all" style={{ width: progressWidth }} />
            </div>
            <p className="font-body text-body-sm text-light-primary tabular-nums">
              {formatINR(dashboardMetrics.totalCollected)} collected of {formatINR(dashboardMetrics.totalBilled)} billed
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('dues', { areaFilter: 'all' })}
          className="text-left h-full bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col justify-between gap-3 hover:bg-light-surface-container-low transition-colors duration-100"
        >
          <header className="w-full flex items-center justify-between gap-2">
            <h2 className="font-label text-label-lg text-light-on-surface-variant">Total Pending Dues</h2>
            <span className="material-symbols-outlined text-[20px] text-light-secondary" aria-hidden="true">
              account_balance_wallet
            </span>
          </header>
          <div className="w-full flex flex-col gap-1">
            <p className="font-headline text-display-lg-mobile lg:text-display-lg text-light-on-surface tabular-nums">
              {formatINR(dashboardMetrics.totalPending)}
            </p>
            <p className="font-body text-body-sm text-light-secondary tabular-nums">
              {dashboardMetrics.customersWithDuesCount} customers • {formatINR(dashboardMetrics.overdue30PlusAmount)} overdue &gt;30 days
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('payments')}
          className="text-left h-full bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col justify-between gap-3 hover:bg-light-surface-container-low transition-colors duration-100"
        >
          <header className="w-full flex items-center justify-between gap-2">
            <h2 className="font-label text-label-lg text-light-on-surface-variant">Today&apos;s Collection &amp; Tickets</h2>
            <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
              today
            </span>
          </header>
          <div className="w-full flex flex-col gap-1">
            <p className="font-headline text-display-lg-mobile lg:text-display-lg text-light-on-surface tabular-nums">
              {formatINR(dashboardMetrics.todayTotal)}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              Cash {formatINR(dashboardMetrics.todayCash)} • UPI {formatINR(dashboardMetrics.todayUpi)} • {dashboardMetrics.slaOverdueComplaints} SLA overdue
            </p>
          </div>
        </button>
      </section>

      {/* Secondary Operational Strip */}
      <section aria-label="Active service base" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => navigate('customers')}
          className="text-left bg-light-surface-container-low border border-light-outline-variant rounded px-4 py-3.5 flex items-center justify-between gap-2 hover:bg-light-surface-container transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="material-symbols-outlined text-[18px] text-light-primary shrink-0" aria-hidden="true">
              group
            </span>
            <span className="font-body text-body-md text-light-on-surface-variant truncate">Active Customers</span>
          </div>
          <span className="font-headline text-headline-sm text-light-on-surface tabular-nums shrink-0">
            {dashboardMetrics.activeCustomers}
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigate('plans')}
          className="text-left bg-light-surface-container-low border border-light-outline-variant rounded px-4 py-3.5 flex items-center justify-between gap-2 hover:bg-light-surface-container transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="material-symbols-outlined text-[18px] text-light-primary shrink-0" aria-hidden="true">
              speed
            </span>
            <span className="font-body text-body-md text-light-on-surface-variant truncate">Internet (Mbps)</span>
          </div>
          <span className="font-headline text-headline-sm text-light-on-surface tabular-nums shrink-0">
            {dashboardMetrics.internetLines}
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigate('plans')}
          className="text-left bg-light-surface-container-low border border-light-outline-variant rounded px-4 py-3.5 flex items-center justify-between gap-2 hover:bg-light-surface-container transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="material-symbols-outlined text-[18px] text-light-secondary shrink-0" aria-hidden="true">
              tv
            </span>
            <span className="font-body text-body-md text-light-on-surface-variant truncate">DEB Cable Lines</span>
          </div>
          <span className="font-headline text-headline-sm text-light-on-surface tabular-nums shrink-0">
            {dashboardMetrics.cableLines}
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigate('complaints')}
          className="text-left bg-light-surface-container-low border border-light-outline-variant rounded px-4 py-3.5 flex items-center justify-between gap-2 hover:bg-light-surface-container transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="material-symbols-outlined text-[18px] text-light-error shrink-0" aria-hidden="true">
              build
            </span>
            <span className="font-body text-body-md text-light-on-surface-variant truncate">Open Complaints</span>
          </div>
          <span className="font-headline text-headline-sm text-light-error tabular-nums shrink-0">
            {dashboardMetrics.openComplaints}
          </span>
        </button>
      </section>

      {/* Area-wise Collection & Complaint Matrix */}
      <section
        aria-label="Area-wise dues and complaints"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-light-outline-variant flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">Area Dues &amp; Tickets</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Click any area to open its filtered dues list for today&apos;s follow-up ({state.settings.currentCycle}).
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportAreaCsv}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              download
            </span>
            Export Dues CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">
                  Area
                </th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                  Customers
                </th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                  Billed
                </th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                  Collected
                </th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                  Pending
                </th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">
                  Tickets
                </th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">
                  Efficiency
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {areaAggregates.map((area) => {
                const isLowEff = area.efficiency < 80;
                const isHighPending = area.pending >= 20000;
                return (
                  <tr
                    key={area.areaId}
                    className="hover:bg-light-surface-container-low transition-colors duration-100"
                  >
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => navigate('dues', { areaFilter: area.areaName })}
                        className="font-label text-label-lg text-light-primary hover:underline text-left"
                      >
                        {area.areaName}
                      </button>
                    </td>
                    <td className="px-5 py-3.5 text-right font-body text-body-md tabular-nums">
                      {area.customers}
                    </td>
                    <td className="px-5 py-3.5 text-right font-body text-body-md tabular-nums">
                      {formatINR(area.billed)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-body text-body-md tabular-nums">
                      {formatINR(area.collected)}
                    </td>
                    <td
                      className={`px-5 py-3.5 text-right font-body text-body-md font-semibold tabular-nums ${
                        isHighPending ? 'text-light-error' : 'text-light-on-surface'
                      }`}
                    >
                      {formatINR(area.pending)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-body text-body-md tabular-nums">
                      {area.openTickets}
                      {area.slaTickets > 0 ? ` (${area.slaTickets} SLA)` : ''}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        role="status"
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-md tabular-nums ${
                          isLowEff
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-success-container text-on-success-container'
                        }`}
                      >
                        {area.efficiency}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
};
