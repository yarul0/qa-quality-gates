// REQ: REQ-TASKS-01, REQ-TASKS-02, REQ-TASKS-03, REQ-TASKS-04
// TC: TC-104, TC-105, TC-106, TC-107, TC-108

import { expect, test } from '@playwright/test';
import { resetPortalState } from '../../actions/TaskActions';
import { DEMO_ACCOUNTS } from '../../global-setup';
import { DashboardPage } from '../../pages/DashboardPage';

test.use({ storageState: DEMO_ACCOUNTS.admin.storagePath });

test.describe('Release Task Management (Admin UI)', () => {
  test.beforeEach(async ({ request }) => {
    await resetPortalState(request);
  });

  test('TC-104: Admin creates a release task', async ({ page }) => {
    const dashboard = new DashboardPage(page);
    const title = 'Verify webhook retry backoff';

    await dashboard.goto();
    await dashboard.createTask(title, 'high');

    await dashboard.shouldShowTaskWithStatus(title, 'todo');
  });

  test('TC-105: Boundary validation rejects titles outside 3-100 chars', async ({ page }) => {
    const dashboard = new DashboardPage(page);

    await dashboard.goto();

    await test.step('Reject 2-character title (below minimum boundary)', async () => {
      await dashboard.createTask('ab', 'low');
      await dashboard.shouldShowValidationError('between 3 and 100 characters');
    });

    await test.step('Reject 101-character title (above maximum boundary)', async () => {
      await dashboard.createTask('x'.repeat(101), 'low');
      await dashboard.shouldShowValidationError('between 3 and 100 characters');
    });
  });

  test('TC-106: Filters narrow tasks by status, priority, and keyword', async ({ page }) => {
    const dashboard = new DashboardPage(page);

    await dashboard.goto();
    await dashboard.filterBy({ status: 'in_progress', priority: 'high', q: 'RBAC' });

    await expect(dashboard.taskRows).toHaveCount(1);
    await dashboard.shouldShowTaskWithStatus(
      'Audit RBAC boundaries on admin portal',
      'in_progress',
    );
  });

  test('TC-107: Status transition persists across page reload', async ({ page }) => {
    const dashboard = new DashboardPage(page);
    const title = 'Verify checkout idempotency headers';

    await dashboard.goto();
    await dashboard.advanceTaskStatus(title);
    await dashboard.shouldShowTaskWithStatus(title, 'in_progress');

    await dashboard.advanceTaskStatus(title);
    await dashboard.shouldShowTaskWithStatus(title, 'done');

    await page.reload();
    await dashboard.shouldShowTaskWithStatus(title, 'done');
  });

  test('TC-108: Admin deletes a task and removal persists', async ({ page }) => {
    const dashboard = new DashboardPage(page);
    const title = 'Validate smoke checklist for mobile release';

    await dashboard.goto();
    await dashboard.deleteTask(title);
    await dashboard.shouldNotShowTask(title);

    await page.reload();
    await dashboard.shouldNotShowTask(title);
  });
});
