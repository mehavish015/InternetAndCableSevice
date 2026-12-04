import React, { useMemo, useState } from 'react';
import { useAms } from '../context/AmsContext';
import type { Complaint } from '../types/ams';
import { getTodayISTDate } from '../utils/format';

type TechFilter = 'all' | 'Urgent' | 'In Progress' | 'Resolved';

export const TechnicianJobsPage: React.FC = () => {
  const { state, currentUser, updateComplaintStatus, navigate, logout } = useAms();
  const [activeFilter, setActiveFilter] = useState<TechFilter>('all');
  const [resolvingJob, setResolvingJob] = useState<Complaint | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');

  // Enforce strict technician scope (NFR-PRIV-03: only assigned tickets, no billing/payment data)
  // If Admin previews Technician View, display Amit Wankhede's queue (USR-002)
  const targetTechId =
    currentUser?.role === 'technician' ? currentUser.id : 'USR-002';
  const techDisplayName =
    currentUser?.role === 'technician'
      ? currentUser.name
      : state.staff.find((s) => s.id === targetTechId)?.name || 'Amit Wankhede';

  const myJobs = useMemo(() => {
    const assigned = state.complaints.filter((c) => c.assignedTechId === targetTechId);
    return [...assigned].sort((a, b) => {
      const aDone = a.status === 'Resolved' || a.status === 'Closed' ? 1 : 0;
      const bDone = b.status === 'Resolved' || b.status === 'Closed' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      const aUrgent = a.priority === 'Urgent' || a.slaOverdue ? 0 : 1;
      const bUrgent = b.priority === 'Urgent' || b.slaOverdue ? 0 : 1;
      return aUrgent - bUrgent;
    });
  }, [state.complaints, targetTechId]);

  const activeCount = useMemo(
    () => myJobs.filter((j) => j.status !== 'Resolved' && j.status !== 'Closed').length,
    [myJobs]
  );

  const filteredJobs = useMemo(() => {
    return myJobs.filter((j) => {
      if (activeFilter === 'all') return true;
      if (activeFilter === 'Urgent') return j.priority === 'Urgent' || j.slaOverdue;
      return j.status === activeFilter;
    });
  }, [myJobs, activeFilter]);

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingJob || !resolutionNote.trim()) return;
    await updateComplaintStatus(resolvingJob.id, 'Resolved', resolutionNote);
    setResolvingJob(null);
    setResolutionNote('');
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface">
      <div className="min-h-screen max-w-[420px] mx-auto flex flex-col bg-light-surface border-x border-light-outline-variant/40">
        {/* Mobile Top App Bar */}
        <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-4 py-3.5 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            {currentUser?.role === 'admin' ? (
              <button
                type="button"
                onClick={() => navigate('complaints')}
                aria-label="Back to Admin Queue"
                title="Back to Admin Queue"
                className="w-10 h-10 rounded-sm bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0 hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">arrow_back</span>
              </button>
            ) : (
              <div className="w-9 h-9 rounded-sm bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">build</span>
              </div>
            )}
            <div className="min-w-0">
              <h1 className="font-headline text-headline-sm text-light-on-surface leading-tight truncate">
                My Jobs Today
              </h1>
              <p className="font-body text-body-sm text-light-on-surface-variant truncate tabular-nums">
                {techDisplayName} • {getTodayISTDate()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-light-surface-container-low text-light-on-surface font-label text-label-md tabular-nums">
              {activeCount} Active
            </span>
            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Sign out"
              className="w-10 h-10 rounded-sm flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container-low"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">logout</span>
            </button>
          </div>
        </header>

        {/* Status Filter Chips */}
        <div className="px-4 pt-4 pb-2 flex items-center gap-2 overflow-x-auto">
          {(
            [
              { id: 'all', label: `All (${myJobs.length})` },
              { id: 'Urgent', label: 'Urgent' },
              { id: 'In Progress', label: 'In Progress' },
              { id: 'Resolved', label: 'Resolved' },
            ] as { id: TechFilter; label: string }[]
          ).map((chip) => {
            const active = activeFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setActiveFilter(chip.id)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-full font-label text-label-md shrink-0 transition-colors ${
                  active
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Assigned Job Cards */}
        <main className="flex-1 p-4 flex flex-col gap-4">
          {filteredJobs.length === 0 ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-6 text-center">
              <p className="font-headline text-title-md text-light-on-surface">No jobs in this filter</p>
              <p className="font-body text-body-md text-light-on-surface-variant mt-1">
                Tap All to view all assigned field visits.
              </p>
            </div>
          ) : (
            filteredJobs.map((j) => {
              const prioLabel = j.priority === 'Urgent' ? 'Urgent' : j.slaOverdue ? 'SLA >48h' : null;
              const statusBadge =
                j.status === 'Resolved' || j.status === 'Closed'
                  ? 'bg-success-container text-on-success-container'
                  : j.status === 'In Progress'
                    ? 'bg-warning-container text-on-warning-container'
                    : 'bg-light-surface-container-high text-light-on-surface-variant';

              return (
                <article
                  key={j.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-4 flex flex-col gap-3"
                >
                  <header className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-mono text-mono-md text-light-on-surface-variant">{j.id}</span>
                        {prioLabel && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-md">
                            {prioLabel}
                          </span>
                        )}
                      </div>
                      <h2 className="font-title text-title-md text-light-on-surface">{j.title}</h2>
                    </div>
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full font-label text-label-md shrink-0 ${statusBadge}`}
                    >
                      {j.status}
                    </span>
                  </header>

                  <div className="flex flex-col gap-1.5 text-body-md text-light-on-surface-variant">
                    <p className="font-label text-label-lg text-light-on-surface">{j.customerName}</p>
                    <p className="font-body text-body-md">{j.customerAddress}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">{j.meta}</p>
                    {j.resolutionNote && (
                      <p className="p-2 rounded-sm bg-success-container text-on-success-container font-body text-body-sm mt-1">
                        Resolution: {j.resolutionNote}
                      </p>
                    )}
                  </div>

                  <footer className="flex items-center gap-2.5 pt-2 border-t border-light-outline-variant">
                    <a
                      href={`tel:${j.customerPhone}`}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-light-primary font-label text-label-lg"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">call</span>
                      Call
                    </a>

                    {(j.status === 'Open' || j.status === 'Assigned') && (
                      <button
                        type="button"
                        onClick={() => updateComplaintStatus(j.id, 'In Progress')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-sm bg-light-surface-container-lowest border border-light-outline-variant text-light-primary font-label text-label-lg hover:bg-light-surface-container-low"
                      >
                        Start Job
                      </button>
                    )}

                    {j.status === 'In Progress' && (
                      <button
                        type="button"
                        onClick={() => {
                          setResolvingJob(j);
                          setResolutionNote('');
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg"
                      >
                        Mark Resolved
                      </button>
                    )}

                    {(j.status === 'Resolved' || j.status === 'Closed') && (
                      <span className="flex-1 text-center font-label text-label-md text-light-primary">
                        Completed
                      </span>
                    )}
                  </footer>
                </article>
              );
            })
          )}
        </main>
      </div>

      {/* Resolution Note Modal */}
      {resolvingJob && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-sm p-5 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Mark Job Resolved</h2>
            <p className="font-mono text-mono-md text-light-on-surface-variant">{resolvingJob.id}</p>
            <form onSubmit={handleResolveSubmit} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Mandatory Resolution Note *</span>
                <textarea
                  rows={3}
                  required
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="e.g. Replaced fiber patch cord and verified -18 dBm signal."
                  className="rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                />
              </label>
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setResolvingJob(null)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Save &amp; Resolve
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
