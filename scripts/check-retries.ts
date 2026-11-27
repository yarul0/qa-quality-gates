import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TESTS_DIR = path.join(ROOT, 'tests');

function collectSpecs(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSpecs(full));
    } else if (entry.name.endsWith('.spec.ts')) {
      files.push(full);
    }
  }
  return files;
}

const RETRY_OVERRIDE = /\bretries\s*:/;
const violations: string[] = [];
const specs = collectSpecs(TESTS_DIR);

for (const spec of specs) {
  const rel = path.relative(ROOT, spec);
  const lines = fs.readFileSync(spec, 'utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (RETRY_OVERRIDE.test(line)) {
      violations.push(
        `${rel}:${i + 1} retries override is forbidden in spec files (configured centrally in playwright.config.ts)`,
      );
    }
  }
}

if (violations.length > 0) {
  console.error('Retries lint failed:');
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log(`retries-lint OK: ${specs.length} spec files checked, 0 per-spec retry overrides.`);
