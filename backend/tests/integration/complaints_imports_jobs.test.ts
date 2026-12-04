import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { processNextJob } from '../../src/jobs/workerRunner.js';
import { resetAndSeedTestDb, startTestMongo, stopTestMongo } from '../helpers/mongoHarness.js';

const app = createApp();

async function loginAs(identifier: string) {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ identifier, password: 'AmarOps@2026' });
  return res.body.data.accessToken as string;
}

describe('Complaints Workflow, CSV Import & Async Job Worker', () => {
  beforeAll(async () => {
    await startTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  beforeEach(async () => {
    await resetAndSeedTestDb();
  });

  it('enforces complaint transitions, mandatory resolution note, reopen count, and tech deactivation guard', async () => {
    const adminToken = await loginAs('9823000101');
    const techToken = await loginAs('9765000202');

    // Cannot deactivate Amit (USR-002) while he has open complaints
    const deactBlocked = await request(app)
      .patch('/api/v1/staff/USR-002/toggle-active')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deactBlocked.status).toBe(409);

    // Technician marks CMP-000118 Resolved without note -> blocked
    const noNote = await request(app)
      .patch('/api/v1/complaints/CMP-000118/status')
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'Resolved' });
    expect(noNote.status).toBe(400);

    // With resolution note -> succeeds
    const resolved = await request(app)
      .patch('/api/v1/complaints/CMP-000118/status')
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'Resolved', note: 'Spliced fiber patch cord' });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.status).toBe('Resolved');

    // Reopen increments reopenCount
    const reopened = await request(app)
      .patch('/api/v1/complaints/CMP-000118/status')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Open', note: 'Signal dropped again after 2 hours' });
    expect(reopened.status).toBe(200);
    expect(reopened.body.data.reopenCount).toBe(1);
  });

  it('imports CSV with partial success, opening balances, duplicate skipping, and rejects bad headers', async () => {
    const adminToken = await loginAs('9823000101');

    const badCsv = Buffer.from('fullname,mobile\nTest,9811111111', 'utf8');
    const badRes = await request(app)
      .post('/api/v1/imports/customers')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', badCsv, 'bad.csv');
    expect(badRes.status).toBe(400);

    const goodCsv = Buffer.from(
      [
        'name,phone,area,address,internetPlan,cablePlan,openingBalance',
        'Rohan Kulkarni,9823099001,Kothrud East,"Flat 101, Shanti Niwas",Fiber Home,,500',
        'Invalid Phone,123,Kothrud East,"Addr",Fiber Starter,,0',
        'Meera Joshi,9823099002,Bavdhan,"Villa 2",Fiber Starter,DEB Family HD Pack,1200',
        'Duplicate Rohan,9823099001,Kothrud East,"Flat 101",Fiber Home,,0',
      ].join('\n'),
      'utf8'
    );

    const importRes = await request(app)
      .post('/api/v1/imports/customers')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', goodCsv, 'customers.csv');

    expect(importRes.status).toBe(201);
    expect(importRes.body.data.imported).toBe(2);
    expect(importRes.body.data.skipped).toBe(2);
    expect(importRes.body.data.openingBillsCreated).toBe(2);
    expect(importRes.body.data.openingBalanceTotal).toBe(1700);
    expect(importRes.body.data.errors).toHaveLength(2);
  });

  it('enqueues and processes async BILL_GENERATION job cleanly', async () => {
    const adminToken = await loginAs('9823000101');

    const enqueueRes = await request(app)
      .post('/api/v1/bills/generate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ cycle: 'Feb 2027', async: true });
    expect(enqueueRes.status).toBe(202);
    const { jobId } = enqueueRes.body.data;

    const processed = await processNextJob();
    expect(processed).toBe(true);

    const jobRes = await request(app)
      .get(`/api/v1/jobs/${jobId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(jobRes.status).toBe(200);
    expect(jobRes.body.data.status).toBe('completed');
    expect(jobRes.body.data.result.generated).toBe(5);
  });
});
