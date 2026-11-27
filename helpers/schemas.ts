import { expect } from '@playwright/test';

export interface TaskDto {
  id: number;
  title: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'todo' | 'in_progress' | 'done';
  createdBy: string;
  updatedAt: string;
}

const PRIORITIES = new Set(['low', 'medium', 'high', 'critical']);
const STATUSES = new Set(['todo', 'in_progress', 'done']);

export function expectValidTaskContract(raw: unknown): TaskDto {
  expect(typeof raw).toBe('object');
  expect(raw).not.toBeNull();
  const obj = raw as Record<string, unknown>;
  expect(typeof obj['id']).toBe('number');
  expect(typeof obj['title']).toBe('string');
  expect(PRIORITIES.has(String(obj['priority']))).toBe(true);
  expect(STATUSES.has(String(obj['status']))).toBe(true);
  expect(typeof obj['createdBy']).toBe('string');
  expect(Number.isNaN(Date.parse(String(obj['updatedAt'])))).toBe(false);
  return obj as unknown as TaskDto;
}

export function expectValidErrorContract(raw: unknown, expectedField?: string): void {
  expect(typeof raw).toBe('object');
  expect(raw).not.toBeNull();
  const obj = raw as Record<string, unknown>;
  expect(typeof obj['error']).toBe('string');
  expect(String(obj['error']).length).toBeGreaterThan(0);
  if (expectedField !== undefined) {
    expect(obj['field']).toBe(expectedField);
  }
}
