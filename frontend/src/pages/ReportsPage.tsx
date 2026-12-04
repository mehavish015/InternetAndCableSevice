import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useAms } from '../context/AmsContext';
import { downloadCSV, formatINR, getCurrentISTTimestamp, printHtmlDocument } from '../utils/format';

type ReportMonth = 'Dec 2026' | 'Nov 2026' | 'Oct 2026';

export const ReportsPage: React.FC = () => {
  const { state, dashboardMetrics, areaAggregates, showToast } = useAms();
  const [selectedMonth, setSelectedMonth] = useState<ReportMonth>('Dec 2026');

  // Reconcile Dec 2026 payment mode breakdown against baseline + live Dec payments
  const monthReport = useMemo(() => {
    if (selectedMonth === 'Dec 2026') {
      const decLivePayments = state.payments.filter(
        (p) => !p.reversed && p.paymentDate.endsWith('/12/2026')
      );
      let liveCash = 0;
      let liveUpi = 0;
      let liveBank = 0;

      decLivePayments.forEach((p) => {
        if (p.mode === 'Cash') liveCash += p.amount;
        else if (p.mode === 'UPI') liveUpi += p.amount;
        else liveBank += p.amount;
      });

      const cash = 183700 + liveCash;
      const upi = 121300 + liveUpi;
      const bank = 18200 + liveBank;
      const collected = cash + upi + bank;
      const billed = dashboardMetrics.totalBilled;
      const pending = dashboardMetrics.totalPending;
      const efficiency = billed > 0 ? Math.round((collected / billed) * 1000) / 10 : 0;

      return {
        label: 'December 2026',
        billed,
        collected,
        pending,
        efficiency,
        cash,
        upi,
        bank,
      };
    }

    if (selectedMonth === 'Nov 2026') {
      return {
        label: 'November 2026',
        billed: 382100,
        collected: 351900,
        pending: 30200,
        efficiency: 92.1,
        cash: 198400,
        upi: 134100,
        bank: 19400,
      };
    }

    return {
      label: 'October 2026',
      billed: 378050,
      collected: 358400,
      pending: 19650,
      efficiency: 94.8,
      cash: 204200,
      upi: 135600,
      bank: 18600,
    };
  }, [selectedMonth, state.payments, dashboardMetrics]);

  const cashPct = monthReport.collected > 0 ? Math.round((monthReport.cash / monthReport.collected) * 1000) / 10 : 0;
  const upiPct = monthReport.collected > 0 ? Math.round((monthReport.upi / monthReport.collected) * 1000) / 10 : 0;
  const bankPct = monthReport.collected > 0 ? Math.round((monthReport.bank / monthReport.collected) * 1000) / 10 : 0;

  const complaintsByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    state.complaints.forEach((c) => {
      counts.set(c.category, (counts.get(c.category) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [state.complaints]);

  const handleExportCsv = () => {
    const slug = selectedMonth.toLowerCase().replace(/\s+/g, '');
    downloadCSV(
      `monthly_collection_report_${slug}.csv`,
      ['Area', 'Active Customers', 'Billed (INR)', 'Collected (INR)', 'Pending (INR)', 'Collection Efficiency (%)'],
      [
        ...areaAggregates.map((a) => [a.areaName, a.customers, a.billed, a.collected, a.pending, `${a.efficiency}%`]),
        ['TOTAL (' + selectedMonth + ')', dashboardMetrics.activeCustomers, monthReport.billed, monthReport.collected, monthReport.pending, `${monthReport.efficiency}%`],
      ]
    );
    showToast(`Exported monthly_collection_report_${slug}.csv`);
  };

  const handlePrintPdf = () => {
    printHtmlDocument(
      `Monthly Report - ${selectedMonth}`,
      `<div class="header"><div><h2>${state.settings.businessName}</h2><p class="meta">Monthly Collection Report • ${monthReport.label}</p></div><div style="text-align:right"><p class="meta">Generated: ${getCurrentISTTimestamp()} IST</p></div></div>
       <p><strong>Billed:</strong> ${formatINR(monthReport.billed)} &nbsp;|&nbsp; <strong>Collected:</strong> ${formatINR(monthReport.collected)} &nbsp;|&nbsp; <strong>Efficiency:</strong> ${monthReport.efficiency}%</p>
       <h3>Collection by Payment Mode</h3>
       <table><thead><tr><th>Mode</th><th class="right">Amount</th><th class="right">Share</th></tr></thead><tbody>
       <tr><td>Cash</td><td class="right">${formatINR(monthReport.cash)}</td><td class="right">${cashPct}%</td></tr>
       <tr><td>UPI</td><td class="right">${formatINR(monthReport.upi)}</td><td class="right">${upiPct}%</td></tr>
       <tr><td>Bank Transfer</td><td class="right">${formatINR(monthReport.bank)}</td><td class="right">${bankPct}%</td></tr>
       </tbody></table>
       <h3>Area-wise Performance</h3>
       <table><thead><tr><th>Area</th><th class="right">Customers</th><th class="right">Collected</th><th class="right">Pending</th><th class="right">Efficiency</th></tr></thead><tbody>
       ${areaAggregates.map((a) => `<tr><td>${a.areaName}</td><td class="right">${a.customers}</td><td class="right">${formatINR(a.collected)}</td><td class="right">${formatINR(a.pending)}</td><td class="right">${a.efficiency}%</td></tr>`).join('')}
       </tbody></table>`
    );
  };

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Monthly Collection Reports</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Billed vs collected breakdown by month, area, and payment mode.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value as ReportMonth)}
            aria-label="Select report month"
            className="min-h-[44px] rounded-sm border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2 font-label text-label-md"
          >
            <option value="Dec 2026">Dec 2026 (Current)</option>
            <option value="Nov 2026">Nov 2026</option>
            <option value="Oct 2026">Oct 2026</option>
          </select>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-lg hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">print</span>
            Print / PDF
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
            Export Report CSV
          </button>
        </div>
      </div>

      {/* Period Summary Tiles */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-4">
          <p className="font-label text-label-md text-light-on-surface-variant">Billed ({selectedMonth})</p>
          <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-1">
            {formatINR(monthReport.billed)}
          </p>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-4">
          <p className="font-label text-label-md text-light-on-surface-variant">Collected</p>
          <p className="font-headline text-headline-md text-light-primary tabular-nums mt-1">
            {formatINR(monthReport.collected)}
          </p>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-4">
          <p className="font-label text-label-md text-light-on-surface-variant">Collection Efficiency</p>
          <p className="font-headline text-headline-md text-light-primary tabular-nums mt-1">
            {monthReport.efficiency}%
          </p>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-4">
          <p className="font-label text-label-md text-light-on-surface-variant">Pending</p>
          <p className="font-headline text-headline-md text-light-error tabular-nums mt-1">
            {formatINR(monthReport.pending)}
          </p>
        </div>
      </section>

      {/* Mode Breakdown & 3-Month Efficiency */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            Collection by Mode ({selectedMonth})
          </h2>
          <div className="flex flex-col gap-3">
            <div>
              <div className="flex justify-between font-label text-label-md mb-1">
                <span>Cash</span>
                <span className="tabular-nums">
                  {formatINR(monthReport.cash)} ({cashPct}%)
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-light-surface-container-low overflow-hidden">
                <div className="h-full bg-light-primary rounded-full" style={{ width: `${Math.min(100, cashPct)}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between font-label text-label-md mb-1">
                <span>UPI</span>
                <span className="tabular-nums">
                  {formatINR(monthReport.upi)} ({upiPct}%)
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-light-surface-container-low overflow-hidden">
                <div className="h-full bg-light-secondary rounded-full" style={{ width: `${Math.min(100, upiPct)}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between font-label text-label-md mb-1">
                <span>Bank Transfer</span>
                <span className="tabular-nums">
                  {formatINR(monthReport.bank)} ({bankPct}%)
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-light-surface-container-low overflow-hidden">
                <div className="h-full bg-light-outline rounded-full" style={{ width: `${Math.min(100, bankPct)}%` }} />
              </div>
            </div>
          </div>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-light-on-surface">3-Month Collection Efficiency</h2>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between p-3 rounded-sm bg-light-surface-container-low">
              <span className="font-label text-label-md">December 2026</span>
              <span className="font-headline text-title-md text-light-primary tabular-nums">
                {dashboardMetrics.collectionEfficiency}% ({formatINR(dashboardMetrics.totalCollected)})
              </span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-sm bg-light-surface-container-low">
              <span className="font-label text-label-md">November 2026</span>
              <span className="font-headline text-title-md text-light-on-surface tabular-nums">
                92.1% (₹3,51,900)
              </span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-sm bg-light-surface-container-low">
              <span className="font-label text-label-md">October 2026</span>
              <span className="font-headline text-title-md text-light-on-surface tabular-nums">
                94.8% (₹3,58,400)
              </span>
            </div>
          </div>
        </article>
      </section>

      {/* Area-Wise Performance & Complaint Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <article className="lg:col-span-2 bg-light-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
          <div className="px-5 py-4 border-b border-light-outline-variant">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Area-wise Collection Efficiency (Current Cycle)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">Area</th>
                  <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">Billed</th>
                  <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">Collected</th>
                  <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">Pending</th>
                  <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">Efficiency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {[...areaAggregates]
                  .sort((a, b) => b.efficiency - a.efficiency)
                  .map((a) => (
                    <tr key={a.areaId} className="hover:bg-light-surface-container-low">
                      <td className="px-5 py-3.5 font-label text-label-lg">{a.areaName}</td>
                      <td className="px-5 py-3.5 text-right tabular-nums">{formatINR(a.billed)}</td>
                      <td className="px-5 py-3.5 text-right text-light-primary font-semibold tabular-nums">
                        {formatINR(a.collected)}
                      </td>
                      <td className="px-5 py-3.5 text-right text-light-error tabular-nums">
                        {formatINR(a.pending)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-label text-label-md tabular-nums">
                        {a.efficiency}%
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-3">
          <h2 className="font-headline text-headline-sm text-light-on-surface">Complaints by Category</h2>
          {complaintsByCategory.map(([cat, count]) => (
            <div key={cat} className="flex items-center justify-between p-3 rounded-sm bg-light-surface-container-low">
              <span className="font-body text-body-md text-light-on-surface">{cat}</span>
              <span className="font-headline text-title-md text-light-primary tabular-nums">{count}</span>
            </div>
          ))}
        </article>
      </section>
    </AppShell>
  );
};
