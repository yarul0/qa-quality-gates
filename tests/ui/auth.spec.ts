// REQ: REQ-AUTH-01, REQ-AUTH-02
// TC: TC-101, TC-102, TC-103

import { expect, test } from '@playwright/test';
import { DEMO_ACCOUNTS } from '../../global-setup';
import { DashboardPage } from '../../pages/DashboardPage';
import { LoginPage } from '../../pages/LoginPage';

test.describe('Authentication & Role-Based Access', () => {
  test('TC-101: Admin signs in and lands on dashboard', async ({ page }) => {
    const loginPage = new LoginPage(page);
    const dashboard = new DashboardPage(page);

    await loginPage.goto();
    await loginPage.login(DEMO_ACCOUNTS.admin.email, DEMO_ACCOUNTS.admin.password);

    await expect(page).toHaveURL(/\/$/);
    await expect(dashboard.userEmail).toHaveText(DEMO_ACCOUNTS.admin.email);
    await expect(dashboard.userRole).toHaveText('admin');
  });

  test('TC-102: Invalid credentials show inline error alert', async ({ page }) => {
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.login(DEMO_ACCOUNTS.admin.email, 'WrongPass999!');

    await loginPage.shouldShowError('Invalid email or password');
    await expect(page).toHaveURL(/\/login$/);
  });

  test.describe('Viewer RBAC restrictions', () => {
    test.use({ storageState: DEMO_ACCOUNTS.viewer.storagePath });

    test('TC-103: Viewer sees read-only dashboard without mutation controls', async ({ page }) => {
      const dashboard = new DashboardPage(page);

      await dashboard.goto();
      await dashboard.shouldBeReadOnly();
    });
  });
});
