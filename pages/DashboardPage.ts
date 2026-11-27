import { expect, type Locator, type Page } from '@playwright/test';

export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';
export type TaskStatus = 'todo' | 'in_progress' | 'done';

export class DashboardPage {
  readonly page: Page;
  readonly userEmail: Locator;
  readonly userRole: Locator;
  readonly logoutButton: Locator;
  readonly taskTitleInput: Locator;
  readonly taskPrioritySelect: Locator;
  readonly createTaskButton: Locator;
  readonly formError: Locator;
  readonly statusFilter: Locator;
  readonly priorityFilter: Locator;
  readonly searchInput: Locator;
  readonly taskRows: Locator;
  readonly emptyState: Locator;

  constructor(page: Page) {
    this.page = page;
    this.userEmail = page.getByTestId('user-email');
    this.userRole = page.getByTestId('user-role');
    this.logoutButton = page.getByTestId('logout-btn');
    this.taskTitleInput = page.getByTestId('task-title-input');
    this.taskPrioritySelect = page.getByTestId('task-priority-select');
    this.createTaskButton = page.getByTestId('create-task-btn');
    this.formError = page.getByTestId('form-error');
    this.statusFilter = page.getByTestId('status-filter');
    this.priorityFilter = page.getByTestId('priority-filter');
    this.searchInput = page.getByTestId('search-input');
    this.taskRows = page.getByTestId('task-row');
    this.emptyState = page.getByTestId('empty-state');
  }

  async goto(): Promise<void> {
    await this.page.goto('/');
    await expect(this.userRole).toBeVisible();
  }

  rowByTitle(title: string): Locator {
    return this.taskRows.filter({ hasText: title });
  }

  async createTask(title: string, priority: TaskPriority = 'medium'): Promise<void> {
    await this.taskTitleInput.fill(title);
    await this.taskPrioritySelect.selectOption(priority);
    await this.createTaskButton.click();
  }

  async advanceTaskStatus(title: string): Promise<void> {
    const row = this.rowByTitle(title);
    await row.getByTestId('advance-status-btn').click();
  }

  async deleteTask(title: string): Promise<void> {
    const row = this.rowByTitle(title);
    await row.getByTestId('delete-task-btn').click();
  }

  async filterBy(opts: {
    status?: TaskStatus | '';
    priority?: TaskPriority | '';
    q?: string;
  }): Promise<void> {
    if (opts.status !== undefined) {
      await this.statusFilter.selectOption(opts.status);
    }
    if (opts.priority !== undefined) {
      await this.priorityFilter.selectOption(opts.priority);
    }
    if (opts.q !== undefined) {
      await this.searchInput.fill(opts.q);
    }
  }

  async shouldShowTaskWithStatus(title: string, status: TaskStatus): Promise<void> {
    const row = this.rowByTitle(title);
    await expect(row).toBeVisible();
    await expect(row.getByTestId('task-status')).toHaveText(status);
  }

  async shouldNotShowTask(title: string): Promise<void> {
    await expect(this.rowByTitle(title)).toHaveCount(0);
  }

  async shouldShowValidationError(expectedSubstring: string): Promise<void> {
    await expect(this.formError).toBeVisible();
    await expect(this.formError).toContainText(expectedSubstring);
  }

  async shouldBeReadOnly(): Promise<void> {
    await expect(this.userRole).toHaveText('viewer');
    await expect(this.taskRows.first()).toBeVisible();
    await expect(this.createTaskButton).toHaveCount(0);
    await expect(this.page.getByTestId('advance-status-btn')).toHaveCount(0);
    await expect(this.page.getByTestId('delete-task-btn')).toHaveCount(0);
  }
}
