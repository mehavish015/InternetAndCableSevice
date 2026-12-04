import { connectDatabase, disconnectDatabase } from './config/database.js';
import { logger } from './config/logger.js';
import { startWorkerLoop } from './jobs/workerRunner.js';

async function runWorker() {
  await connectDatabase();
  logger.info('Standalone AMS background worker started');
  const stop = startWorkerLoop(2000);

  const shutdown = async () => {
    stop();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

runWorker().catch((err) => {
  logger.error('Worker startup failed', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
