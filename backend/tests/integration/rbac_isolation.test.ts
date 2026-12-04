import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { resetAndSeedTestDb, startTestMongo, stopTestMongo } from '../helpers/mongoHarness.js';

const app = createApp();

async function loginAs(identifier: string) {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ identifier, password: 'AmarOps@2026' });
  return res.body.data.accessToken as string;
}

describe('RBAC, Data Scoping & Customer Portal Isolation', () => {
  beforeAll(async () => {
    await startTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  beforeEach(async () => {
    await resetAndSeedTestDb();
  });

  it('restricts Technician strictly to own assigned complaints and blocks financial/admin routes', async () => {
    const techToken = await loginAs('9765000202'); // Amit Wankhede (USR-002)

    const listRes = await request(app)
      .get('/api/v1/complaints')
      .set('Authorization', `Bearer ${techToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThan(0);
    expect(listRes.body.data.every((c: { assignedTechId: string }) => c.assignedTechId === 'USR-002')).toBe(
      true
    );

    // Blocked from another technician's ticket (CMP-000115 assigned to USR-004)
    const otherTicket = await request(app)
      .get('/api/v1/complaints/CMP-000115')
      .set('Authorization', `Bearer ${techToken}`);
    expect(otherTicket.status).toBe(403);

    // Blocked from billing, payments, customers, settings, audit
    const billsRes = await request(app).get('/api/v1/bills').set('Authorization', `Bearer ${techToken}`);
    const payRes = await request(app).get('/api/v1/payments').set('Authorization', `Bearer ${techToken}`);
    const custRes = await request(app).get('/api/v1/customers').set('Authorization', `Bearer ${techToken}`);
    const auditRes = await request(app).get('/api/v1/audit').set('Authorization', `Bearer ${techToken}`);
    expect(billsRes.status).toBe(403);
    expect(payRes.status).toBe(403);
    expect(custRes.status).toBe(403);
    expect(auditRes.status).toBe(403);
  });

  it('scopes Collector to assigned areas and blocks reversals/voids/settings', async () => {
    const collectorToken = await loginAs('9890000303'); // Vikram Shinde (Warje Malwadi, Kothrud East)

    const duesRes = await request(app)
      .get('/api/v1/dues')
      .set('Authorization', `Bearer ${collectorToken}`);
    expect(duesRes.status).toBe(200);
    expect(
      duesRes.body.data.every(
        (d: { areaName: string }) => d.areaName === 'Warje Malwadi' || d.areaName === 'Kothrud East'
      )
    ).toBe(true);

    // Blocked from Karve Nagar customer (CUS-000143)
    const outOfArea = await request(app)
      .get('/api/v1/customers/CUS-000143')
      .set('Authorization', `Bearer ${collectorToken}`);
    expect(outOfArea.status).toBe(403);

    // Blocked from reversing payment or voiding bill
    const revRes = await request(app)
      .post('/api/v1/payments/PAY-000840/reverse')
      .set('Authorization', `Bearer ${collectorToken}`)
      .send({ reason: 'Unauthorized attempt' });
    const voidRes = await request(app)
      .post('/api/v1/bills/INV-2026-1404/void')
      .set('Authorization', `Bearer ${collectorToken}`)
      .send({ reason: 'Unauthorized attempt' });
    expect(revRes.status).toBe(403);
    expect(voidRes.status).toBe(403);
  });

  it('isolates Customer portal access strictly to own records without existence leaks', async () => {
    const adminToken = await loginAs('9823000101');
    const portalRes = await request(app)
      .post('/api/v1/staff/customer-portal/CUS-000142')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(portalRes.status).toBe(201);
    const { tempPassword } = portalRes.body.data;

    const custLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '9823044120', password: tempPassword });
    const custToken = custLogin.body.data.accessToken;

    await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ newPassword: 'CustomerPass#99' });

    const own360 = await request(app)
      .get('/api/v1/customers/CUS-000142')
      .set('Authorization', `Bearer ${custToken}`);
    expect(own360.status).toBe(200);
    expect(own360.body.data.customer.id).toBe('CUS-000142');

    // Attempt to view another customer's 360 or bill returns 404 (no leak)
    const other360 = await request(app)
      .get('/api/v1/customers/CUS-000143')
      .set('Authorization', `Bearer ${custToken}`);
    const otherBill = await request(app)
      .get('/api/v1/bills/INV-2026-1143')
      .set('Authorization', `Bearer ${custToken}`);
    expect(other360.status).toBe(404);
    expect(otherBill.status).toBe(404);
  });
});
