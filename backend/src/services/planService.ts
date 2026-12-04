import type { AuthenticatedUser } from '../middlewares/auth.js';
import { nextSequence } from '../models/Counter.js';
import { DebChannelModel } from '../models/DebChannel.js';
import { PlanModel } from '../models/Plan.js';
import { Errors } from '../utils/errors.js';
import { formatISTTimestamp } from '../utils/istDate.js';
import { recordAudit } from './auditService.js';

export async function listPlans(filters: { type?: string; active?: string }) {
  const query: Record<string, unknown> = {};
  if (filters.type && filters.type !== 'all') query.type = filters.type;
  if (filters.active === 'true') query.active = true;
  if (filters.active === 'false') query.active = false;
  return PlanModel.find(query).sort({ type: 1, price: 1 }).lean();
}

export async function listDebChannels() {
  return DebChannelModel.find().sort({ id: 1 }).lean();
}

export async function createPlan(
  input: { type: 'internet' | 'cable'; name: string; speedMbps?: number; price: number; info?: string },
  actor: AuthenticatedUser
) {
  const cleanName = input.name.trim();
  const duplicate = await PlanModel.findOne({
    type: input.type,
    nameLower: cleanName.toLowerCase(),
  }).lean();
  if (duplicate) {
    throw Errors.conflict('A plan with this name already exists for this service type.');
  }

  const seq = await nextSequence('plan', undefined, 10);
  const id = `PLN-${input.type === 'internet' ? 'INT' : 'CAB'}-${seq}`;

  const created = await PlanModel.create({
    id,
    name: cleanName,
    nameLower: cleanName.toLowerCase(),
    type: input.type,
    speedMbps: input.type === 'internet' ? input.speedMbps : undefined,
    speedLabel: input.type === 'internet' && input.speedMbps ? `${input.speedMbps} Mbps` : undefined,
    info: input.type === 'cable' ? input.info || 'Custom DEB Cable Pack' : undefined,
    price: input.price,
    active: true,
    priceHistory: [],
  });

  await recordAudit({
    actor,
    action: 'Plan Created',
    entityType: 'Plan',
    entityId: id,
    summary: `Created ${created.name} (Rs. ${created.price}/mo)`,
  });

  return created.toObject();
}

export async function updatePlanPrice(
  planId: string,
  newPrice: number,
  actor: AuthenticatedUser
) {
  const plan = await PlanModel.findOne({ id: planId });
  if (!plan) {
    throw Errors.notFound('Plan not found.');
  }

  const oldPrice = plan.price;
  plan.price = newPrice;
  plan.priceHistory.push({
    oldPrice,
    newPrice,
    changedAt: formatISTTimestamp(new Date()),
    changedBy: actor.name,
  });
  await plan.save();

  await recordAudit({
    actor,
    action: 'Plan Price Updated',
    entityType: 'Plan',
    entityId: plan.id,
    summary: `${plan.name}: Rs. ${oldPrice} → Rs. ${newPrice} (future bills only)`,
    changes: { price: { old: oldPrice, new: newPrice } },
  });

  return plan.toObject();
}

export async function togglePlanActive(planId: string, actor: AuthenticatedUser) {
  const plan = await PlanModel.findOne({ id: planId });
  if (!plan) {
    throw Errors.notFound('Plan not found.');
  }

  plan.active = !plan.active;
  await plan.save();

  await recordAudit({
    actor,
    action: plan.active ? 'Plan Activated' : 'Plan Deactivated',
    entityType: 'Plan',
    entityId: plan.id,
    summary: `${plan.name} marked ${plan.active ? 'Active' : 'Inactive'}`,
  });

  return plan.toObject();
}
