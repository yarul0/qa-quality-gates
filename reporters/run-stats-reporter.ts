import fs from 'node:fs';
import path from 'node:path';
import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';

interface RecordedTest {
  title: string;
  file: string;
  project: string;
  status: string;
  retry: number;
  durationMs: number;
}

class RunStatsReporter implements Reporter {
  private readonly records: RecordedTest[] = [];
  private startedAt = '';

  onBegin(): void {
    this.startedAt = new Date().toISOString();
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const project = test.parent.project()?.name ?? 'default';
    this.records.push({
      title: test.title,
      file: path.relative(process.cwd(), test.location.file),
      project,
      status: result.status,
      retry: result.retry,
      durationMs: result.duration,
    });
  }

  onEnd(result: FullResult): void {
    const outDir = path.resolve(process.cwd(), 'test-results');
    fs.mkdirSync(outDir, { recursive: true });
    const summary = {
      startedAt: this.startedAt,
      finishedAt: new Date().toISOString(),
      overallStatus: result.status,
      totalExecutions: this.records.length,
      passed: this.records.filter((r) => r.status === 'passed').length,
      failed: this.records.filter((r) => r.status === 'failed' || r.status === 'timedOut').length,
      retried: this.records.filter((r) => r.retry > 0).length,
      tests: this.records,
    };
    fs.writeFileSync(path.join(outDir, 'run-stats.json'), JSON.stringify(summary, null, 2));
  }
}

export default RunStatsReporter;
