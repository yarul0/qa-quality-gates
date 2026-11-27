import fs from 'node:fs';
import path from 'node:path';
import { request, type FullConfig } from '@playwright/test';

const AUTH_DIR = path.resolve(process.cwd(), '.auth');

export const DEMO_ACCOUNTS = {
  admin: {
    email: process.env.DEMO_ADMIN_EMAIL ?? 'admin@demo.local',
    password: process.env.DEMO_ADMIN_PASSWORD ?? 'Admin123!',
    storagePath: path.join(AUTH_DIR, 'admin.json'),
  },
  viewer: {
    email: process.env.DEMO_VIEWER_EMAIL ?? 'viewer@demo.local',
    password: process.env.DEMO_VIEWER_PASSWORD ?? 'Viewer123!',
    storagePath: path.join(AUTH_DIR, 'viewer.json'),
  },
} as const;

async function waitForHealth(baseURL: string): Promise<void> {
  const ctx = await request.newContext({ baseURL });
  try {
    for (let attempt = 1; attempt <= 20; attempt += 1) {
      try {
        const res = await ctx.get('/api/health');
        if (res.ok()) return;
      } catch {
        // Server still booting
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    throw new Error(`Demo server health check timed out for ${baseURL}/api/health`);
  } finally {
    await ctx.dispose();
  }
}

async function saveStorageState(
  baseURL: string,
  email: string,
  password: string,
  storagePath: string,
): Promise<void> {
  const ctx = await request.newContext({ baseURL });
  try {
    const res = await ctx.post('/api/auth/login', {
      data: { email, password },
    });
    if (!res.ok()) {
      throw new Error(`Failed login for ${email}: HTTP ${res.status()}`);
    }
    await ctx.storageState({ path: storagePath });
  } finally {
    await ctx.dispose();
  }
}

export default async function globalSetup(config: FullConfig): Promise<void> {
  const baseURL =
    config.projects[0]?.use?.baseURL ?? process.env.BASE_URL ?? 'http://127.0.0.1:3100';
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  await waitForHealth(baseURL);
  await saveStorageState(
    baseURL,
    DEMO_ACCOUNTS.admin.email,
    DEMO_ACCOUNTS.admin.password,
    DEMO_ACCOUNTS.admin.storagePath,
  );
  await saveStorageState(
    baseURL,
    DEMO_ACCOUNTS.viewer.email,
    DEMO_ACCOUNTS.viewer.password,
    DEMO_ACCOUNTS.viewer.storagePath,
  );
}
