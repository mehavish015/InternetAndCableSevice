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

describe('Billing, ACID FIFO Payments, Reversals, PDFs & Reconciliation', () => {
  beforeAll(async () => {
    await startTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  beforeEach(async () => {
    await resetAndSeedTestDb();
  });

  it('generates monthly draft bills idempotently, adjusts drafts, issues all, and blocks voiding paid bills', async () => {
    const token = await loginAdmin();

    const gen1 = await request(app)
      .post('/api/v1/bills/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ cycle: 'Jan 2027' });
    expect(gen1.status).toBe(201);
    expect(gen1.body.data.generated).toBe(5); // 5 active customers with Active connections
    expect(gen1.body.data.skipped).toBe(1); // Kavita Pawar Suspended

    // Second run creates 0 duplicates
    const gen2 = await request(app)
      .post('/api/v1/bills/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ cycle: 'Jan 2027' });
    expect(gen2.status).toBe(201);
    expect(gen2.body.data.generated).toBe(0);
    expect(gen2.body.data.existing).toBe(5);

    const draftBill = gen1.body.data.bills[0];

    // Adjust draft bill
    const adj = await request(app)
      .patch(`/api/v1/bills/${draftBill.id}/adjust`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deltaAmount: -100, reason: 'Loyalty discount' });
    expect(adj.status).toBe(200);
    expect(adj.body.data.planAmount).toBe(draftBill.planAmount - 100);

    // Issue all
    const issueRes = await request(app)
      .post('/api/v1/bills/issue-all')
      .set('Authorization', `Bearer ${token}`)
      .send({ cycle: 'Jan 2027' });
    expect(issueRes.status).toBe(200);
    expect(issueRes.body.data.issuedCount).toBe(5);

    // Cannot void bill with allocated payments (INV-2026-1405 has 1100 paid)
    const voidPaid = await request(app)
      .post('/api/v1/bills/INV-2026-1405/void')
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Test void' });
    expect(voidPaid.status).toBe(409);

    // Can void unpaid issued bill (INV-2026-1404)
    const voidUnpaid = await request(app)
      .post('/api/v1/bills/INV-2026-1404/void')
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Billing error' });
    expect(voidUnpaid.status).toBe(200);
    expect(voidUnpaid.body.data.status).toBe('Void');
  });

  it('allocates payment FIFO across bills, stores excess credit, reverses atomically, and renders PDFs', async () => {
    const token = await loginAdmin();

    // Issue Sunita's Dec 2026 draft (INV-2026-1401 = 1350) so she owes Nov (1350, 22d overdue) + Dec (1350) = 2700
    await request(app)
      .post('/api/v1/bills/issue-all')
      .set('Authorization', `Bearer ${token}`)
      .send({ cycle: 'Dec 2026' });

    // Record Rs. 3,000 payment with idempotency key -> FIFO: 1350 (Nov) + 1350 (Dec) + 300 credit
    const payRes = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerId: 'CUS-000142',
        amount: 3000,
        mode: 'UPI',
        reference: 'UTR-TEST-9901',
        idempotencyKey: 'idem-sunita-3000',
      });
    expect(payRes.status).toBe(201);
    const payment = payRes.body.data;
    expect(payment.receiptNo).toBe('RCP-2026-000842');
    expect(payment.allocations).toHaveLength(2);
    expect(payment.allocations[0].billId).toBe('INV-2026-1142'); // oldest overdue first
    expect(payment.allocations[1].billId).toBe('INV-2026-1401');
    expect(payment.creditAdded).toBe(300);

    // Idempotent replay returns same payment without duplicate
    const replay = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerId: 'CUS-000142',
        amount: 3000,
        mode: 'UPI',
        reference: 'UTR-TEST-9901',
        idempotencyKey: 'idem-sunita-3000',
      });
    expect(replay.status).toBe(200);
    expect(replay.body.data.receiptNo).toBe(payment.receiptNo);

    // 2-minute duplicate warning without idempotencyKey
    const dupWarn = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerId: 'CUS-000142',
        amount: 3000,
        mode: 'UPI',
        reference: 'UTR-TEST-9902',
      });
    expect(dupWarn.status).toBe(409);
    expect(dupWarn.body.code).toBe('DUPLICATE_WARNING');

    // Verify Sunita's 360 shows 0 outstanding and 300 creditBalance
    const cust360Before = await request(app)
      .get('/api/v1/customers/CUS-000142')
      .set('Authorization', `Bearer ${token}`);
    expect(cust360Before.body.data.outstanding).toBe(0);
    expect(cust360Before.body.data.customer.creditBalance).toBe(300);

    // Download Receipt PDF & Bill PDF
    const receiptPdf = await request(app)
      .get(`/api/v1/payments/${payment.id}/receipt-pdf`)
      .set('Authorization', `Bearer ${token}`);
    expect(receiptPdf.status).toBe(200);
    expect(receiptPdf.headers['content-type']).toContain('application/pdf');
    expect(receiptPdf.body.subarray(0, 4).toString()).toBe('%PDF');

    const billPdf = await request(app)
      .get('/api/v1/bills/INV-2026-1142/pdf')
      .set('Authorization', `Bearer ${token}`);
    expect(billPdf.status).toBe(200);
    expect(billPdf.body.subarray(0, 4).toString()).toBe('%PDF');

    // Reverse payment -> restores both bills & removes credit atomically
    const revRes = await request(app)
      .post(`/api/v1/payments/${payment.id}/reverse`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Wrong customer selected' });
    expect(revRes.status).toBe(200);
    expect(revRes.body.data.reversed).toBe(true);

    const cust360After = await request(app)
      .get('/api/v1/customers/CUS-000142')
      .set('Authorization', `Bearer ${token}`);
    expect(cust360After.body.data.outstanding).toBe(2700);
    expect(cust360After.body.data.customer.creditBalance).toBe(0);
  });

  it('reconciles dashboard totalPending with dues summary', async () => {
    const token = await loginAdmin();

    const [dashRes, duesRes] = await Promise.all([
      request(app).get('/api/v1/reports/dashboard').set('Authorization', `Bearer ${token}`),
      request(app).get('/api/v1/dues').set('Authorization', `Bearer ${token}`),
    ]);

    expect(dashRes.status).toBe(200);
    expect(duesRes.status).toBe(200);
    expect(dashRes.body.data.dashboardMetrics.totalPending).toBe(
      duesRes.body.meta.summary.reconciledTotalPending
    );
  });
});
