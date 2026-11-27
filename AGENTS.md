# QA Engineering Rules & Definition of Done

This repository pairs a deterministic Playwright + TypeScript test suite with static quality gates and portable AI-assisted QA Agent Skills under `.agents/skills/`.

## Definition of Done (Every New or Modified Spec)

1. **Traceability anchors:** Every `tests/**/*.spec.ts` must begin with `// REQ: ...` and `// TC: ...` referencing valid IDs from [docs/requirements.md](docs/requirements.md).
2. **Locator discipline:** Prefer `getByTestId`, `getByRole`, or `getByLabel` encapsulated inside Page Objects (`pages/`). Avoid brittle CSS/XPath chains.
3. **Zero test conditionals or hidden skips:**
   - No `if` logic or conditional `expect()` inside `test()` blocks (`eslint-plugin-playwright`).
   - Any `test.skip` or `test.fixme` requires a `// QUARANTINE(ISSUE-<id>): <reason>` comment directly above it.
   - No per-spec `retries:` overrides; retries are controlled centrally in `playwright.config.ts`.
4. **Full gate pass before commit:**
   - `bash scripts/check-control-plane.sh`
   - `npm run lint:all` (`tsc --noEmit` + `eslint --max-warnings 0` + `prettier --check` + `lint:anchors` + `lint:quarantine` + `lint:retries`)
   - `python3 scripts/coverage-report.py`
   - `npm test`
   - `npm run detect:flaky`
5. **No hardcoded secrets:** Credentials come exclusively from environment variables or demo defaults (`*.demo.local`) in `global-setup.ts`.
