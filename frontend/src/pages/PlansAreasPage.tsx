import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useAms } from '../context/AmsContext';
import type { Area, Plan, PlanType } from '../types/ams';
import { formatINR } from '../utils/format';

export const PlansAreasPage: React.FC = () => {
  const {
    state,
    createPlan,
    togglePlanActive,
    updatePlanPrice,
    addArea,
    renameArea,
  } = useAms();

  // Create Plan Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [planType, setPlanType] = useState<PlanType>('internet');
  const [planName, setPlanName] = useState('');
  const [planSpeed, setPlanSpeed] = useState('200');
  const [planPrice, setPlanPrice] = useState('1200');
  const [planInfo, setPlanInfo] = useState('');
  const [planError, setPlanError] = useState<string | null>(null);

  // Edit Price Modal
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [newPlanPrice, setNewPlanPrice] = useState('');

  // Area management
  const [newAreaName, setNewAreaName] = useState('');
  const [areaError, setAreaError] = useState<string | null>(null);
  const [renamingArea, setRenamingArea] = useState<Area | null>(null);
  const [renameInput, setRenameInput] = useState('');

  // DEB Channel Calculator
  const cablePlans = useMemo(() => state.plans.filter((p) => p.type === 'cable'), [state.plans]);
  const internetPlans = useMemo(() => state.plans.filter((p) => p.type === 'internet'), [state.plans]);
  const [calcBasePlanId, setCalcBasePlanId] = useState<string>('PLN-CAB-FAM');
  const [selectedChannels, setSelectedChannels] = useState<string[]>(['CH-04', 'CH-06', 'CH-07', 'CH-08']);

  // Track which plans are currently in use by any non-archived connection
  const usedPlanIds = useMemo(() => {
    const ids = new Set<string>();
    state.customers.forEach((c) => {
      if (c.status !== 'Archived') {
        c.connections.forEach((conn) => ids.add(conn.planId));
      }
    });
    return ids;
  }, [state.customers]);

  // Live area household counts
  const areaHouseholdCounts = useMemo(() => {
    const map = new Map<string, number>();
    state.areas.forEach((a) => {
      const liveCount = state.customers.filter((c) => c.areaName === a.name && c.status !== 'Archived').length;
      map.set(a.id, a.baselineCustomers + liveCount);
    });
    return map;
  }, [state.areas, state.customers]);

  const calcBasePlan = cablePlans.find((p) => p.id === calcBasePlanId) || cablePlans[0];
  const calcChannelsSum = useMemo(() => {
    return state.debChannels
      .filter((ch) => selectedChannels.includes(ch.id))
      .reduce((sum, ch) => sum + ch.price, 0);
  }, [state.debChannels, selectedChannels]);

  const toggleCalcChannel = (id: string) => {
    setSelectedChannels((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreatePlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlanError(null);
    const res = await createPlan({
      type: planType,
      name: planName,
      speedMbps: planType === 'internet' ? Number(planSpeed) : undefined,
      price: Number(planPrice),
      info: planType === 'cable' ? planInfo : undefined,
    });
    if (!res.ok) {
      setPlanError(res.error || 'Could not create plan.');
      return;
    }
    setCreateModalOpen(false);
    setPlanName('');
    setPlanInfo('');
  };

  const handleUpdatePriceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    const price = Number(newPlanPrice);
    if (!Number.isFinite(price) || price <= 0) return;
    await updatePlanPrice(editingPlan.id, price);
    setEditingPlan(null);
  };

  const handleAddAreaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAreaError(null);
    const res = await addArea(newAreaName);
    if (!res.ok) {
      setAreaError(res.error || 'Unable to add area.');
      return;
    }
    setNewAreaName('');
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingArea) return;
    const res = await renameArea(renamingArea.id, renameInput);
    if (!res.ok) {
      setAreaError(res.error || 'Unable to rename area.');
      return;
    }
    setRenamingArea(null);
  };

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Plans, DEB Cable &amp; Areas</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Internet runs on Mbps speed tiers; DEB Cable combines a base pack with customer-selected channels.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setPlanError(null);
            setCreateModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
          Create Plan
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          {/* Internet (Mbps) Plans */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
            <div className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">wifi</span>
                <h2 className="font-headline text-headline-sm text-light-on-surface">Internet Plans (Mbps)</h2>
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant">Unlimited data • Monthly cycle</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">Plan Name</th>
                    <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">Speed</th>
                    <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">Monthly Price</th>
                    <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">Status</th>
                    <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {internetPlans.map((p) => {
                    const inUse = usedPlanIds.has(p.id);
                    return (
                      <tr key={p.id} className="hover:bg-light-surface-container-low">
                        <td className="px-5 py-3.5">
                          <span className="font-label text-label-lg block">{p.name}</span>
                          {!p.active && inUse && (
                            <span className="font-body text-body-sm text-light-secondary">In use, inactive</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="px-2.5 py-0.5 rounded-sm bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-md text-light-primary">
                            {p.speedLabel || `${p.speedMbps} Mbps`}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold tabular-nums">{formatINR(p.price)}</td>
                        <td className="px-5 py-3.5">
                          {p.active ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-md">
                              Active
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-label text-label-md">
                              Inactive
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPlan(p);
                                setNewPlanPrice(String(p.price));
                              }}
                              className="min-h-[36px] px-2.5 py-1 rounded-sm border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container"
                            >
                              Edit Price
                            </button>
                            <button
                              type="button"
                              onClick={() => togglePlanActive(p.id)}
                              className="min-h-[36px] px-3 py-1 rounded-sm border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container"
                            >
                              {p.active ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* DEB Cable Base Packs */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
            <div className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">tv</span>
                <h2 className="font-headline text-headline-sm text-light-on-surface">DEB Cable Subscriptions</h2>
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant">Base pack + à-la-carte channels</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">DEB Pack</th>
                    <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">Included</th>
                    <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">Base Price</th>
                    <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant">Status</th>
                    <th scope="col" className="px-5 py-3 font-label text-label-md text-light-on-surface-variant text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {cablePlans.map((p) => {
                    const inUse = usedPlanIds.has(p.id);
                    return (
                      <tr key={p.id} className="hover:bg-light-surface-container-low">
                        <td className="px-5 py-3.5">
                          <span className="font-label text-label-lg block">{p.name}</span>
                          {!p.active && inUse && (
                            <span className="font-body text-body-sm text-light-secondary">In use, inactive</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 font-body text-body-md text-light-on-surface-variant">
                          {p.info || 'Custom DEB Cable Pack'}
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold tabular-nums">{formatINR(p.price)}</td>
                        <td className="px-5 py-3.5">
                          {p.active ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-md">
                              Active
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-label text-label-md">
                              Inactive
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPlan(p);
                                setNewPlanPrice(String(p.price));
                              }}
                              className="min-h-[36px] px-2.5 py-1 rounded-sm border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container"
                            >
                              Edit Price
                            </button>
                            <button
                              type="button"
                              onClick={() => togglePlanActive(p.id)}
                              className="min-h-[36px] px-3 py-1 rounded-sm border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container"
                            >
                              {p.active ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Interactive DEB Channel Selector */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-light-outline-variant pb-3">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  DEB Channel Selector (Subscription Calculator)
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Pick a base pack and tick the channels the customer wants to watch.
                </p>
              </div>
              <div className="px-3.5 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant">
                <span className="font-label text-label-md text-light-on-surface-variant">Monthly Total: </span>
                <span className="font-headline text-title-md text-light-primary tabular-nums">
                  {formatINR((calcBasePlan?.price || 0) + calcChannelsSum)}/mo
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2">
                <span className="font-label text-label-md text-light-on-surface">Base Pack:</span>
                <select
                  value={calcBasePlan?.id || ''}
                  onChange={(e) => setCalcBasePlanId(e.target.value)}
                  className="min-h-[40px] rounded-sm border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 font-label text-label-md"
                >
                  {cablePlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatINR(p.price)})
                    </option>
                  ))}
                </select>
              </label>
              <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {selectedChannels.length} add-on channels selected ({formatINR(calcChannelsSum)})
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {state.debChannels.map((ch) => {
                const checked = selectedChannels.includes(ch.id);
                return (
                  <label
                    key={ch.id}
                    className={`flex items-center justify-between gap-2 p-3 rounded-sm border cursor-pointer transition-colors ${
                      checked
                        ? 'border-light-primary bg-light-surface-variant/40'
                        : 'border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCalcChannel(ch.id)}
                        className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                      />
                      <span>
                        <span className="block font-label text-label-md text-light-on-surface">{ch.name}</span>
                        <span className="block font-body text-body-sm text-light-on-surface-variant">{ch.category}</span>
                      </span>
                    </span>
                    <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                      {formatINR(ch.price)}
                    </span>
                  </label>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Column: Area Master List */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">Area Master List</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Renaming an area updates all linked customers &amp; bills.
            </p>
          </div>

          {areaError && (
            <div role="alert" className="p-2.5 rounded-sm bg-light-error-container text-light-on-error-container text-body-sm">
              {areaError}
            </div>
          )}

          <ul className="flex flex-col gap-2">
            {state.areas.map((a) => (
              <li
                key={a.id}
                className="px-3.5 py-2.5 rounded-sm bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-2"
              >
                {renamingArea?.id === a.id ? (
                  <form onSubmit={handleRenameSubmit} className="flex items-center gap-2 flex-1">
                    <input
                      type="text"
                      required
                      value={renameInput}
                      onChange={(e) => setRenameInput(e.target.value)}
                      className="flex-1 min-h-[34px] rounded-sm border border-light-outline-variant px-2.5 py-1 text-body-md bg-light-surface-container-lowest"
                    />
                    <button
                      type="submit"
                      className="min-h-[34px] px-2.5 rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingArea(null)}
                      className="min-h-[34px] px-2 rounded-sm border border-light-outline-variant font-label text-label-sm"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <>
                    <span className="font-label text-label-md text-light-on-surface tabular-nums">
                      {a.name} ({areaHouseholdCounts.get(a.id) ?? a.baselineCustomers})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAreaError(null);
                        setRenamingArea(a);
                        setRenameInput(a.name);
                      }}
                      className="min-h-[32px] px-2.5 py-1 rounded-sm text-light-primary font-label text-label-sm hover:bg-light-surface-container"
                    >
                      Rename
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>

          <form onSubmit={handleAddAreaSubmit} className="flex gap-2 pt-2 border-t border-light-outline-variant">
            <input
              type="text"
              required
              value={newAreaName}
              onChange={(e) => setNewAreaName(e.target.value)}
              placeholder="New area name..."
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

      {/* Create Plan Modal */}
      {createModalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Create New Plan</h2>
            {planError && (
              <div role="alert" className="p-3 rounded-sm bg-light-error-container text-light-on-error-container text-body-md">
                {planError}
              </div>
            )}
            <form onSubmit={handleCreatePlanSubmit} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Service Type *</span>
                <select
                  value={planType}
                  onChange={(e) => setPlanType(e.target.value as PlanType)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3 py-2 text-body-md"
                >
                  <option value="internet">Internet (Mbps)</option>
                  <option value="cable">DEB Cable Pack</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Plan Name *</span>
                <input
                  type="text"
                  required
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  placeholder={planType === 'internet' ? 'e.g. Fiber 300 Mbps' : 'e.g. DEB Regional Pack'}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                {planType === 'internet' && (
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md">Speed (Mbps) *</span>
                    <input
                      type="number"
                      min={1}
                      required
                      value={planSpeed}
                      onChange={(e) => setPlanSpeed(e.target.value)}
                      className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md tabular-nums"
                    />
                  </label>
                )}
                <label className={`flex flex-col gap-1.5 ${planType !== 'internet' ? 'col-span-2' : ''}`}>
                  <span className="font-label text-label-md">Monthly Price (₹) *</span>
                  <input
                    type="number"
                    required
                    min={1}
                    value={planPrice}
                    onChange={(e) => setPlanPrice(e.target.value)}
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md tabular-nums"
                  />
                </label>
              </div>

              {planType === 'cable' && (
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md">Included Channels Description</span>
                  <input
                    type="text"
                    value={planInfo}
                    onChange={(e) => setPlanInfo(e.target.value)}
                    placeholder="e.g. FTA + Marathi + Kids Channels"
                    className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md"
                  />
                </label>
              )}

              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Save Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Price Modal */}
      {editingPlan && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-light-inverse-surface/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Update Price — {editingPlan.name}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Draft and issued bills created before this change keep their original snapshotted price.
            </p>
            <form onSubmit={handleUpdatePriceSubmit} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">New Monthly Price (₹) *</span>
                <input
                  type="number"
                  min={1}
                  required
                  value={newPlanPrice}
                  onChange={(e) => setNewPlanPrice(e.target.value)}
                  className="min-h-[44px] rounded-sm border border-light-outline-variant px-3.5 py-2 text-body-md tabular-nums"
                />
              </label>

              {editingPlan.priceHistory.length > 0 && (
                <div className="p-3 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm">
                  <p className="font-label text-label-md mb-1">Price History</p>
                  <ul className="flex flex-col gap-1">
                    {editingPlan.priceHistory.map((h, i) => (
                      <li key={i} className="tabular-nums">
                        {formatINR(h.oldPrice)} → {formatINR(h.newPrice)} ({h.changedAt} by {h.changedBy})
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setEditingPlan(null)}
                  className="min-h-[44px] px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Update Price
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
};
