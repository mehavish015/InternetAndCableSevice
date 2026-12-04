import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useAms } from '../context/AmsContext';
import type { Complaint, ComplaintPriority, ComplaintStatus } from '../types/ams';

export const ComplaintsPage: React.FC = () => {
  const {
    state,
    createComplaint,
    assignComplaint,
    updateComplaintStatus,
    navigate,
  } = useAms();

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ComplaintStatus>('all');
  const [areaFilter, setAreaFilter] = useState('all');
  const [techFilter, setTechFilter] = useState('all');

  // Modals
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [newCustId, setNewCustId] = useState(state.customers[0]?.id || 'CUS-000142');
  const [newCategory, setNewCategory] = useState('No Signal / No Internet');
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newPriority, setNewPriority] = useState<ComplaintPriority>('Normal');
  const [newChannel, setNewChannel] = useState<'Phone' | 'WhatsApp' | 'Walk-in'>('Phone');
  const [newTechId, setNewTechId] = useState<string>(
    state.staff.find((s) => s.role === 'technician' && s.active)?.id || ''
  );

  const [resolvingTicket, setResolvingTicket] = useState<Complaint | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');

  const [reopeningTicket, setReopeningTicket] = useState<Complaint | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  const [viewingTicket, setViewingTicket] = useState<Complaint | null>(null);

  const activeTechnicians = useMemo(
    () => state.staff.filter((s) => s.role === 'technician' && s.active),
    [state.staff]
  );

  const activeCustomers = useMemo(
    () => state.customers.filter((c) => c.status !== 'Archived'),
    [state.customers]
  );

  // Repeat complaint check: same customer + same category count > 1
  const repeatKeys = useMemo(() => {
    const counts = new Map<string, number>();
    state.complaints.forEach((c) => {
      const k = `${c.customerId}::${c.category}`;
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    return counts;
  }, [state.complaints]);

  const filteredComplaints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.complaints.filter((c) => {
      const matchSearch =
        !q ||
        c.id.toLowerCase().includes(q) ||
        c.customerName.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'all' || c.status === statusFilter;
      const matchArea = areaFilter === 'all' || c.areaName === areaFilter;
      const matchTech =
        techFilter === 'all' ||
        (techFilter === 'unassigned' ? !c.assignedTechId : c.assignedTechId === techFilter);
      return matchSearch && matchStatus && matchArea && matchTech;
    });
  }, [state.complaints, searchQuery, statusFilter, areaFilter, techFilter]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await createComplaint({
      customerId: newCustId || activeCustomers[0]?.id || '',
      category: newCategory,
      title: newTitle.trim() || newCategory,
      description: newDescription.trim() || newTitle.trim() || newCategory,
      priority: newPriority,
      channel: newChannel,
      assignedTechId: newTechId || null,
    });
    setLogModalOpen(false);
    setNewTitle('');
    setNewDescription('');
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingTicket || !resolutionNote.trim()) return;
    await updateComplaintStatus(resolvingTicket.id, 'Resolved', resolutionNote);
    setResolvingTicket(null);
    setResolutionNote('');
  };

  const handleReopenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopeningTicket || !reopenReason.trim()) return;
    await updateComplaintStatus(reopeningTicket.id, 'Open', reopenReason);
    setReopeningTicket(null);
    setReopenReason('');
  };

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Complaints Queue</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Default SLA: {state.settings.complaintSlaHours} hours • Assign technicians and track resolution notes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('technician')}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-sm bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">smartphone</span>
            Technician View
          </button>
          <button
            type="button"
            onClick={() => setLogModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
            Log Complaint
          </button>
        </div>
      </div>

      {/* Filters */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <span
            className="material-symbols-outlined text-[18px] text-light-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ticket ID, customer, or issue..."
            className="min-h-[40px] w-full rounded-sm border border-light-outline-variant bg-light-surface-container-low pl-9 pr-3 py-1.5 text-body-md"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ComplaintStatus)}
          aria-label="Filter by status"
          className="min-h-[40px] rounded-sm border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 font-label text-label-md"
        >
          <option value="all">All Statuses</option>
          <option value="Open">Open</option>
          <option value="Assigned">Assigned</option>
          <option value="In Progress">In Progress</option>
          <option value="Resolved">Resolved</option>
          <option value="Closed">Closed</option>
        </select>

        <select
          value={areaFilter}
          onChange={(e) => setAreaFilter(e.target.value)}
          aria-label="Filter by area"
          className="min-h-[40px] rounded-sm border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 font-label text-label-md"
        >
          <option value="all">All Areas</option>
          {state.areas.map((a) => (
            <option key={a.id} value={a.name}>
              {a.name}
            </option>
          ))}
        </select>

        <select
          value={techFilter}
          onChange={(e) => setTechFilter(e.target.value)}
          aria-label="Filter by technician"
          className="min-h-[40px] rounded-sm border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 font-label text-label-md"
        >
          <option value="all">All Technicians</option>
          <option value="unassigned">Unassigned</option>
          {state.staff
            .filter((s) => s.role === 'technician')
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
        </select>
      </section>

      {/* Complaints Table */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">Ticket ID</th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">Customer &amp; Issue</th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">Priority</th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">Assigned To</th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">Status</th>
                <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredComplaints.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center">
                    <p className="font-headline text-title-md text-light-on-surface">No complaints match your filters</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setStatusFilter('all');
                        setAreaFilter('all');
                        setTechFilter('all');
                      }}
                      className="mt-2 min-h-[36px] px-3 py-1 rounded-sm border border-light-outline-variant text-light-primary font-label text-label-md"
                    >
                      Clear Filters
                    </button>
                  </td>
                </tr>
              ) : (
                filteredComplaints.map((t) => {
                  const isOpenSla = t.slaOverdue && t.status !== 'Resolved' && t.status !== 'Closed';
                  const isRepeat = (repeatKeys.get(`${t.customerId}::${t.category}`) || 0) > 1;
                  const statusBadge =
                    t.status === 'Resolved' || t.status === 'Closed'
                      ? 'bg-success-container text-on-success-container'
                      : t.status === 'In Progress'
                        ? 'bg-warning-container text-on-warning-container'
                        : 'bg-light-surface-container-high text-light-on-surface-variant';

                  return (
                    <tr key={t.id} className="hover:bg-light-surface-container-low">
                      <td className="px-5 py-3.5 align-top">
                        <button
                          type="button"
                          onClick={() => setViewingTicket(t)}
                          className="font-mono text-mono-md text-light-primary hover:underline block"
                        >
                          {t.id}
                        </button>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {isOpenSla && (
                            <span className="px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm">
                              SLA &gt;{state.settings.complaintSlaHours}h
                            </span>
                          )}
                          {isRepeat && (
                            <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                              Repeat
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => navigate('customer-360', { customerId: t.customerId })}
                          className="font-label text-label-lg text-light-primary hover:underline text-left"
                        >
                          {t.customerName}
                        </button>
                        <span className="text-body-sm text-light-on-surface-variant ml-2">({t.areaName})</span>
                        <p className="font-body text-body-md text-light-on-surface">{t.title}</p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {t.category} • {t.loggedAt}
                        </p>
                      </td>

                      <td className="px-5 py-3.5">
                        {t.priority === 'Urgent' ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-md">
                            Urgent
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-label text-label-md">
                            Normal
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-3.5">
                        <select
                          value={t.assignedTechId || ''}
                          aria-label={`Assign technician for ${t.id}`}
                          disabled={t.status === 'Closed'}
                          onChange={(e) => {
                            if (e.target.value) assignComplaint(t.id, e.target.value);
                          }}
                          className="min-h-[36px] rounded-sm border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1 font-body text-body-md disabled:opacity-60"
                        >
                          <option value="">Unassigned</option>
                          {activeTechnicians.map((tech) => (
                            <option key={tech.id} value={tech.id}>
                              {tech.name}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-5 py-3.5">
                        <span className={`px-2.5 py-0.5 rounded-full font-label text-label-md ${statusBadge}`}>
                          {t.status}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {(t.status === 'Open' || t.status === 'Assigned') && (
                            <button
                              type="button"
                              onClick={() => updateComplaintStatus(t.id, 'In Progress')}
                              className="min-h-[36px] px-2.5 py-1 rounded-sm border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container"
                            >
                              Start
                            </button>
                          )}
                          {t.status !== 'Resolved' && t.status !== 'Closed' && (
                            <button
                              type="button"
                              onClick={() => {
                                setResolvingTicket(t);
                                setResolutionNote('');
                              }}
                              className="min-h-[36px] px-3 py-1 rounded-sm border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container"
                            >
                              Mark Resolved
                            </button>
                          )}
                          {t.status === 'Resolved' && (
                            <>
                              <button
                                type="button"
                                onClick={() => updateComplaintStatus(t.id, 'Closed')}
                                className="min-h-[36px] px-2.5 py-1 rounded-sm bg-light-primary text-light-on-primary font-label text-label-md"
                              >
                                Close
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReopeningTicket(t);
                                  setReopenReason('');
                                }}
                                className="min-h-[36px] px-2.5 py-1 rounded-sm border border-light-outline-variant text-light-error font-label text-label-md"
                              >
                                Reopen
                              </button>
                            </>
                          )}
                          {t.status === 'Closed' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReopeningTicket(t);
                                setReopenReason('');
                              }}
                              className="min-h-[36px] px-2.5 py-1 rounded-sm border border-light-outline-variant text-light-error font-label text-label-md"
                            >
                              Reopen
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Log New Complaint Modal */}
      {logModalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Log New Complaint</h2>
            <form onSubmit={handleCreateSubmit} className="flex flex-col gap-3.5">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Customer *</span>
                <select
                  value={newCustId}
                  onChange={(e) => setNewCustId(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                >
                  {activeCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.areaName})
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">Category *</span>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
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
                  <span className="font-label text-label-md text-light-on-surface">Priority</span>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as ComplaintPriority)}
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                  >
                    <option value="Normal">Normal</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Issue Summary *</span>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. LOS red light blinking on router"
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">Channel</span>
                  <select
                    value={newChannel}
                    onChange={(e) => setNewChannel(e.target.value as 'Phone' | 'WhatsApp' | 'Walk-in')}
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                  >
                    <option value="Phone">Phone</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Walk-in">Walk-in</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">Assign Technician</span>
                  <select
                    value={newTechId}
                    onChange={(e) => setNewTechId(e.target.value)}
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                  >
                    <option value="">Leave Unassigned</option>
                    {activeTechnicians.map((tech) => (
                      <option key={tech.id} value={tech.id}>
                        {tech.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Details (Optional)</span>
                <textarea
                  rows={2}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Additional troubleshooting notes..."
                  className="rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                />
              </label>

              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setLogModalOpen(false)}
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

      {/* Resolve Ticket Modal */}
      {resolvingTicket && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Mark {resolvingTicket.id} Resolved
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {resolvingTicket.customerName} — {resolvingTicket.title}
            </p>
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
              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setResolvingTicket(null)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Save &amp; Resolve
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reopen Ticket Modal */}
      {reopeningTicket && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Reopen {reopeningTicket.id}
            </h2>
            <form onSubmit={handleReopenSubmit} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">Mandatory Reopen Reason *</span>
                <input
                  type="text"
                  required
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  placeholder="e.g. Issue returned after 2 hours"
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>
              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setReopeningTicket(null)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-error text-light-on-error font-label text-label-lg"
                >
                  Confirm Reopen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Ticket Detail & History Modal */}
      {viewingTicket && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-lg p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-mono-md text-light-primary">{viewingTicket.id}</p>
                <h2 className="font-headline text-headline-sm text-light-on-surface">{viewingTicket.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setViewingTicket(null)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-sm flex items-center justify-center hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="text-body-md flex flex-col gap-1.5">
              <p><strong>Customer:</strong> {viewingTicket.customerName} ({viewingTicket.areaName})</p>
              <p><strong>Address:</strong> {viewingTicket.customerAddress}</p>
              <p><strong>Channel &amp; Priority:</strong> {viewingTicket.channel} • {viewingTicket.priority}</p>
              <p><strong>Description:</strong> {viewingTicket.description}</p>
              {viewingTicket.resolutionNote && (
                <p className="p-2.5 rounded-sm bg-success-container text-on-success-container text-body-sm mt-1">
                  <strong>Resolution Note:</strong> {viewingTicket.resolutionNote}
                </p>
              )}
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Reopen count: {viewingTicket.reopenCount}
              </p>
            </div>
            <div className="border-t border-light-outline-variant pt-3">
              <h3 className="font-label text-label-md text-light-on-surface mb-2">Status &amp; Assignment History</h3>
              <ul className="flex flex-col gap-1.5 max-h-48 overflow-y-auto text-body-sm">
                {viewingTicket.history.map((h, i) => (
                  <li key={i} className="p-2 rounded-sm bg-light-surface-container-low">
                    <span className="font-label text-label-md">{h.action}</span> • {h.user} ({h.at})
                    {h.note && <span className="block text-light-on-surface-variant mt-0.5">{h.note}</span>}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
