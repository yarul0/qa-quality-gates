import fs from 'node:fs';
import path from 'node:path';

interface RecordedTest {
  title: string;
  file: string;
  project: string;
  status: string;
  retry: number;
  durationMs: number;
}

interface RunStats {
  overallStatus: string;
  totalExecutions: number;
  passed: number;
  failed: number;
  retried: number;
  tests: RecordedTest[];
}

const statsPath = path.resolve(process.cwd(), 'test-results/run-stats.json');
if (!fs.existsSync(statsPath)) {
  console.error(`Missing ${statsPath}. Run 'npm test' first.`);
  process.exit(1);
}

const stats = JSON.parse(fs.readFileSync(statsPath, 'utf8')) as RunStats;
const flakyTests = stats.tests.filter((t) => t.status === 'passed' && t.retry > 0);
const slowest = [...stats.tests].sort((a, b) => b.durationMs - a.durationMs).slice(0, 5);

console.log(
  `Overall: ${stats.overallStatus} | Executions: ${stats.totalExecutions} | Passed: ${stats.passed} | Failed: ${stats.failed} | Flaky: ${flakyTests.length}`,
);
console.log('Top slowest tests:');
for (const t of slowest) {
  console.log(`  - [${t.project}] ${t.title} (${t.durationMs} ms)`);
}

if (flakyTests.length > 0) {
  console.error('Flaky tests detected:');
  for (const f of flakyTests) {
    console.error(`  - ${f.file}: ${f.title} (passed on retry #${f.retry})`);
  }
  process.exit(1);
}
