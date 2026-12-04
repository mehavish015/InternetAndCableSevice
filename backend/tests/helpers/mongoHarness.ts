import { connectDatabase, disconnectDatabase } from '../../src/config/database.js';
import { seedDatabase } from '../../src/scripts/seed.js';

export async function startTestMongo(): Promise<string> {
  const uri = process.env.MONGODB_TEST_URI;
  if (!uri) {
    throw new Error('MONGODB_TEST_URI not initialized by globalSetup');
  }
  await connectDatabase(uri);
  return uri;
}

export async function resetAndSeedTestDb(): Promise<void> {
  await seedDatabase({ clearExisting: true });
}

export async function stopTestMongo(): Promise<void> {
  await disconnectDatabase();
}
