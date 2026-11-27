import type { APIRequestContext } from '@playwright/test';

export async function resetPortalState(request: APIRequestContext): Promise<void> {
  const res = await request.post('/api/reset');
  if (!res.ok()) {
    throw new Error(`Failed to reset portal state: HTTP ${res.status()}`);
  }
}
