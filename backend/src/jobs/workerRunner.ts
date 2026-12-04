import { logger } from '../config/logger.js';
import { JobModel } from '../models/Job.js';
import { generateDraftBills } from '../services/billingService.js';

const LEASE_MS = 60 * 1000;

export async function processNextJob(): Promise<boolean> {
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + LEASE_MS);

  const job = await JobModel.findOneAndUpdate(
    {
      $or: [
        { status: 'pending', nextRunAt: { $lte: now } },
        { status: 'failed', nextRunAt: { $lte: now } },
        { status: 'processing', lockedUntil: { $lt: now } },
      ],
    },
    {
      $set: { status: 'processing', lockedUntil: leaseUntil },
      $inc: { attempts: 1 },
    },
    { sort: { createdAt: 1 }, new: true }
  );

  if (!job) return false;

  try {
    if (job.type === 'BILL_GENERATION') {
      const payload = job.payload as {
        cycle: string;
        dueDay?: number;
        dueDate?: string;
        actor: { id?: string; name: string; role: string; roleLabel: string };
      };
      const result = await generateDraftBills(
        { cycle: payload.cycle, dueDay: payload.dueDay, dueDate: payload.dueDate },
        payload.actor
      );
      job.status = 'completed';
      job.lockedUntil = null;
      job.result = {
        cycle: result.cycle,
        generated: result.generated,
        existing: result.existing,
        skipped: result.skipped,
        failedCount: result.failedCount,
      };
      await job.save();
    } else {
      job.status = 'completed';
      job.lockedUntil = null;
      await job.save();
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const exhausted = job.attempts >= job.maxAttempts;
    const backoffMs = Math.min(300000, 2000 * 2 ** job.attempts + Math.floor(Math.random() * 1000));
    job.status = exhausted ? 'dead_letter' : 'failed';
    job.lockedUntil = null;
    job.nextRunAt = new Date(Date.now() + backoffMs);
    job.errorSummary = errMsg;
    await job.save();
    logger.error('Background job failed', { jobId: job.id, type: job.type, errMsg, status: job.status });
  }

  return true;
}

export function startWorkerLoop(intervalMs = 3000): () => void {
  let active = true;
  let running = false;

  const timer = setInterval(async () => {
    if (!active || running) return;
    running = true;
    try {
      while (active && (await processNextJob())) {
        // drain ready jobs
      }
    } catch (err) {
      logger.error('Worker loop error', { error: err instanceof Error ? err.message : String(err) });
    } finally {
      running = false;
    }
  }, intervalMs);

  return () => {
    active = false;
    clearInterval(timer);
  };
}
