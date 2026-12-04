import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { resetAndSeedTestDb, startTestMongo, stopTestMongo } from '../helpers/mongoHarness.js';

const app = createApp();

async function loginAdmin() {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ identifier: '9823000101', password: 'AmarOps@2026' });
  return res.body.data.accessToken as string;
}

describe('Customers, Areas, Plans & Connections Lifecycle', () => {
  beforeAll(async () => {
    await startTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  beforeEach(async () => {
    await resetAndSeedTestDb();
  });

  it('warns on duplicate phone, creates sequential customer ID, enforces optimistic concurrency & archive dues check', async () => {
    const token = await loginAdmin();

    // Duplicate phone warning (Sunita's phone 9823044120)
    const warnRes = await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Rahul Deshmukh',
        phone: '9823044120',
        areaName: 'Kothrud East',
        address: 'Flat 302, Sai Krupa',
      });
    expect(warnRes.status).toBe(409);
    expect(warnRes.body.code).toBe('DUPLICATE_WARNING');

    // Confirmed duplicate phone succeeds
    const createRes = await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Rahul Deshmukh',
        phone: '9823044120',
        areaName: 'Kothrud East',
        address: 'Flat 302, Sai Krupa',
        internetPlanId: 'PLN-INT-100',
        confirmDuplicatePhone: true,
      });
    expect(createRes.status).toBe(201);
    const created = createRes.body.data;
    expect(created.id).toMatch(/^CUS-\d{6}$/);
    expect(created.connections).toHaveLength(1);

    // Optimistic concurrency check on edit
    const editOk = await request(app)
      .patch(`/api/v1/customers/${created.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Rahul V. Deshmukh',
        phone: '9823044120',
        areaName: 'Kothrud East',
        address: 'Flat 302, Sai Krupa',
        version: created.version,
      });
    expect(editOk.status).toBe(200);

    const editStale = await request(app)
      .patch(`/api/v1/customers/${created.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Stale Edit',
        phone: '9823044120',
        areaName: 'Kothrud East',
        address: 'Flat 302',
        version: created.version, // stale version
      });
    expect(editStale.status).toBe(409);

    // Archiving CUS-000142 (Sunita has 1350 dues) blocked without confirmWithDues
    const archBlocked = await request(app)
      .post('/api/v1/customers/CUS-000142/archive')
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Relocated' });
    expect(archBlocked.status).toBe(409);

    const archOk = await request(app)
      .post('/api/v1/customers/CUS-000142/archive')
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Relocated', confirmWithDues: true });
    expect(archOk.status).toBe(200);
    expect(archOk.body.data.status).toBe('Archived');
  });

  it('cascades area rename and blocks deleting in-use areas', async () => {
    const token = await loginAdmin();

    const delBlocked = await request(app)
      .delete('/api/v1/areas/AREA-01')
      .set('Authorization', `Bearer ${token}`);
    expect(delBlocked.status).toBe(409);

    const renameRes = await request(app)
      .patch('/api/v1/areas/AREA-01')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Kothrud Central' });
    expect(renameRes.status).toBe(200);

    const cust360 = await request(app)
      .get('/api/v1/customers/CUS-000142')
      .set('Authorization', `Bearer ${token}`);
    expect(cust360.body.data.customer.areaName).toBe('Kothrud Central');
  });

  it('keeps bill price snapshots immutable when plan price changes and enforces connection rules', async () => {
    const token = await loginAdmin();

    const priceRes = await request(app)
      .patch('/api/v1/plans/PLN-INT-100/price')
      .set('Authorization', `Bearer ${token}`)
      .send({ price: 999 });
    expect(priceRes.status).toBe(200);
    expect(priceRes.body.data.priceHistory).toHaveLength(1);

    // Existing bill INV-2026-1404 keeps old 850 snapshot
    const oldBill = await request(app)
      .get('/api/v1/bills/INV-2026-1404')
      .set('Authorization', `Bearer ${token}`);
    expect(oldBill.body.data.planAmount).toBe(850);

    // Deactivate plan -> cannot assign to new connection
    await request(app)
      .patch('/api/v1/plans/PLN-INT-200/toggle-active')
      .set('Authorization', `Bearer ${token}`);

    const badConn = await request(app)
      .post('/api/v1/customers/CUS-000143/connections')
      .set('Authorization', `Bearer ${token}`)
      .send({ type: 'internet', planId: 'PLN-INT-200', status: 'Active' });
    expect(badConn.status).toBe(400);
  });
});
