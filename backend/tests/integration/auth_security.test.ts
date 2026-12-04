import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { resetAndSeedTestDb, startTestMongo, stopTestMongo } from '../helpers/mongoHarness.js';

const app = createApp();

describe('Auth, Lockout, Session Lifecycle & Security', () => {
  beforeAll(async () => {
    await startTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  beforeEach(async () => {
    await resetAndSeedTestDb();
  });

  it('GET /api/v1/health returns 200 when DB is connected', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  it('logs in Admin and returns sanitized user without passwordHash', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '9823000101', password: 'AmarOps@2026' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.refreshToken).toBeTruthy();
    expect(res.body.data.user.role).toBe('admin');
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  it('returns generic error on invalid login details', async () => {
    const resWrongPw = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '9823000101', password: 'WrongPassword' });
    const resUnknown = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '9999999999', password: 'WrongPassword' });

    expect(resWrongPw.status).toBe(401);
    expect(resUnknown.status).toBe(401);
    expect(resWrongPw.body.message).toBe('Invalid login details');
    expect(resUnknown.body.message).toBe('Invalid login details');
  });

  it('locks account after 5 failed attempts and Admin can unlock immediately', async () => {
    for (let i = 0; i < 4; i += 1) {
      const r = await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: '9765000202', password: 'BadPassword' });
      expect(r.status).toBe(401);
    }

    const fifth = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '9765000202', password: 'BadPassword' });
    expect(fifth.status).toBe(423);
    expect(fifth.body.code).toBe('ACCOUNT_LOCKED');

    // Correct password still rejected while locked
    const duringLock = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '9765000202', password: 'AmarOps@2026' });
    expect(duringLock.status).toBe(423);

    // Admin unlocks
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '9823000101', password: 'AmarOps@2026' });
    const unlockRes = await request(app)
      .post('/api/v1/staff/USR-002/unlock')
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`);
    expect(unlockRes.status).toBe(200);

    // Technician can now log in
    const afterUnlock = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '9765000202', password: 'AmarOps@2026' });
    expect(afterUnlock.status).toBe(200);
  });

  it('enforces forced password change on newly created staff & invalidates old password on reset', async () => {
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '9823000101', password: 'AmarOps@2026' });
    const adminToken = adminLogin.body.data.accessToken;

    const createRes = await request(app)
      .post('/api/v1/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Ramesh Jadhav',
        role: 'technician',
        phone: '9811223344',
        email: 'ramesh@newamarcable.in',
      });
    expect(createRes.status).toBe(201);
    const { user, tempPassword } = createRes.body.data;

    // Login with temp password
    const techLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '9811223344', password: tempPassword });
    expect(techLogin.status).toBe(200);
    const techToken = techLogin.body.data.accessToken;

    // Blocked from normal API until password changed
    const blocked = await request(app)
      .get('/api/v1/complaints')
      .set('Authorization', `Bearer ${techToken}`);
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');

    // Change password
    const changeRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${techToken}`)
      .send({ newPassword: 'NewStrongPass#2026' });
    expect(changeRes.status).toBe(200);

    // Now access works
    const allowed = await request(app)
      .get('/api/v1/complaints')
      .set('Authorization', `Bearer ${techToken}`);
    expect(allowed.status).toBe(200);

    // Admin resets password -> old token & old password stop working immediately
    const resetRes = await request(app)
      .post(`/api/v1/staff/${user.id}/reset-password`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(resetRes.status).toBe(200);

    const staleAccess = await request(app)
      .get('/api/v1/complaints')
      .set('Authorization', `Bearer ${techToken}`);
    expect(staleAccess.status).toBe(401);

    const oldPwLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '9811223344', password: 'NewStrongPass#2026' });
    expect(oldPwLogin.status).toBe(401);
  });

  it('rejects NoSQL operator injection payloads and supports refresh/logout', async () => {
    const injRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: { $gt: '' }, password: 'x' });
    expect(injRes.status).toBe(400);

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '9823000101', password: 'AmarOps@2026' });
    const { accessToken, refreshToken } = login.body.data;

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.refreshToken).not.toBe(refreshToken);

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(afterLogout.status).toBe(401);
  });
});
