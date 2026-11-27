// REQ: REQ-API-01, REQ-API-02, REQ-API-03
// TC: TC-109, TC-110, TC-111

import { expect, request as pwRequest, test } from '@playwright/test';
import { resetPortalState } from '../../actions/TaskActions';
import { DEMO_ACCOUNTS } from '../../global-setup';
import { expectValidErrorContract, expectValidTaskContract } from '../../helpers/schemas';

test.describe('Release Portal REST API Contracts & Resilience', () => {
  test.beforeEach(async ({ request }) => {
    await resetPortalState(request);
  });

  test('TC-109: Health, OpenAPI spec, and task list satisfy contracts', async ({
    baseURL,
    request,
  }) => {
    const healthRes = await request.get('/api/health');
    expect(healthRes.status()).toBe(200);
    expect(await healthRes.json()).toEqual({
      status: 'ok',
      service: 'qa-quality-gates-demo',
    });

    const specRes = await request.get('/api/openapi.json');
    expect(specRes.status()).toBe(200);
    const spec = (await specRes.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(spec.openapi).toBe('3.0.3');
    expect(Object.keys(spec.paths)).toContain('/api/tasks');

    const adminCtx = await pwRequest.newContext({
      baseURL,
      storageState: DEMO_ACCOUNTS.admin.storagePath,
    });
    try {
      const listRes = await adminCtx.get('/api/tasks');
      expect(listRes.status()).toBe(200);
      const body = (await listRes.json()) as { items: unknown[]; total: number };
      expect(body.total).toBe(body.items.length);
      expect(body.total).toBeGreaterThanOrEqual(3);
      expectValidTaskContract(body.items[0]);
    } finally {
      await adminCtx.dispose();
    }
  });

  test('TC-110: Enforces 401 unauthenticated, 403 viewer, 400 validation, and 404 missing ID', async ({
    baseURL,
    request,
  }) => {
    const unauthRes = await request.get('/api/tasks');
    expect(unauthRes.status()).toBe(401);
    expectValidErrorContract(await unauthRes.json());

    const viewerCtx = await pwRequest.newContext({
      baseURL,
      storageState: DEMO_ACCOUNTS.viewer.storagePath,
    });
    try {
      const forbiddenRes = await viewerCtx.post('/api/tasks', {
        data: { title: 'Viewer blocked task', priority: 'low' },
      });
      expect(forbiddenRes.status()).toBe(403);
      expectValidErrorContract(await forbiddenRes.json());
    } finally {
      await viewerCtx.dispose();
    }

    const adminCtx = await pwRequest.newContext({
      baseURL,
      storageState: DEMO_ACCOUNTS.admin.storagePath,
    });
    try {
      const invalidTitleRes = await adminCtx.post('/api/tasks', {
        data: { title: 'hi', priority: 'medium' },
      });
      expect(invalidTitleRes.status()).toBe(400);
      expectValidErrorContract(await invalidTitleRes.json(), 'title');

      const invalidPrioRes = await adminCtx.post('/api/tasks', {
        data: { title: 'Valid title', priority: 'urgent' },
      });
      expect(invalidPrioRes.status()).toBe(400);
      expectValidErrorContract(await invalidPrioRes.json(), 'priority');

      const missingRes = await adminCtx.patch('/api/tasks/999999', {
        data: { status: 'done' },
      });
      expect(missingRes.status()).toBe(404);
      expectValidErrorContract(await missingRes.json());
    } finally {
      await adminCtx.dispose();
    }
  });

  test('TC-111: Idempotency-Key prevents duplicate tasks on retried POST requests', async ({
    baseURL,
  }) => {
    const adminCtx = await pwRequest.newContext({
      baseURL,
      storageState: DEMO_ACCOUNTS.admin.storagePath,
    });
    try {
      const idemKey = 'release-gate-idem-001';
      const payload = { title: 'Idempotent payment gate check', priority: 'critical' };

      const firstRes = await adminCtx.post('/api/tasks', {
        data: payload,
        headers: { 'Idempotency-Key': idemKey },
      });
      expect(firstRes.status()).toBe(201);
      const firstBody = (await firstRes.json()) as { task: unknown };
      const firstTask = expectValidTaskContract(firstBody.task);

      const retryRes = await adminCtx.post('/api/tasks', {
        data: payload,
        headers: { 'Idempotency-Key': idemKey },
      });
      expect(retryRes.status()).toBe(200);
      const retryBody = (await retryRes.json()) as { task: unknown; deduplicated: boolean };
      const retryTask = expectValidTaskContract(retryBody.task);

      expect(retryBody.deduplicated).toBe(true);
      expect(retryTask.id).toBe(firstTask.id);

      const listRes = await adminCtx.get('/api/tasks?q=Idempotent%20payment%20gate%20check');
      const listBody = (await listRes.json()) as { total: number };
      expect(listBody.total).toBe(1);
    } finally {
      await adminCtx.dispose();
    }
  });
});
