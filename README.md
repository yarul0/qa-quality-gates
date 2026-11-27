# qa-quality-gates

[![QA Quality Gates CI](https://github.com/yarul0/qa-quality-gates/actions/workflows/ci.yml/badge.svg)](https://github.com/yarul0/qa-quality-gates/actions/workflows/ci.yml)

Production-style **Playwright + TypeScript** test automation framework built around **static quality gates**, **requirement-to-test traceability**, **custom run telemetry**, **portable AI-assisted QA Agent Skills**, **Allure reporting**, and **Dockerized CI**.

Rather than relying on flaky external demo websites, the repository ships with a self-contained zero-dependency **Release Task & QA Portal** (`demo-app/server.mjs`) featuring cookie-based auth, RBAC (`admin` vs `viewer`), boundary validation, OpenAPI discovery, and `Idempotency-Key` support.

---

## Architecture & Key Engineering Practices

```text
qa-quality-gates/
├── .agents/skills/            # Portable Agent Skills (scenario authoring, API fuzzing, review, audit)
├── .github/workflows/ci.yml   # 3-stage CI: Static Gates -> Playwright UI/API -> Docker Compose
├── actions/                   # Reusable API helpers (state reset / test setup)
├── demo-app/server.mjs        # Self-contained Web UI + REST API + OpenAPI 3.0 spec
├── docs/requirements.md       # Single source of truth for REQ-* and TC-* traceability IDs
├── helpers/schemas.ts         # Runtime DTO contract assertions
├── pages/                     # Page Object Model (LoginPage, DashboardPage)
├── reporters/                 # Custom Playwright reporter emitting test-results/run-stats.json
├── scripts/                   # Custom quality gates, flaky analyzer & coverage matrix generator
├── tests/
│   ├── ui/                    # Chromium E2E specs (auth, RBAC, BVA, filters, lifecycle)
│   └── api/                   # REST API contract, RBAC, boundary & idempotency specs
├── AGENTS.md                  # QA Definition of Done & coding guardrails
├── Dockerfile.app             # Alpine Node.js image for the demo service
├── Dockerfile.tests           # Pinned Playwright image matching package.json version
└── docker-compose.yml         # Health-checked SUT + isolated test runner network
```

### Static Quality Gates (`npm run lint:all`)

1. **Strict TypeScript (`npm run typecheck`)**: `strict`, `noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess`.
2. **Playwright ESLint Rules (`npm run lint`)**: Zero warnings allowed (`--max-warnings 0`), enforcing `eslint-plugin-playwright` rules (`expect-expect`, `no-conditional-expect`, `no-conditional-in-test`, `no-standalone-expect`).
3. **Formatting Gate (`npm run format`)**: Prettier verification across specs, page objects, scripts, and demo app.
4. **Requirement Anchor Gate (`npm run lint:anchors`)**: `scripts/anchor-lint.py` blocks unlinked specs — every `*.spec.ts` must declare valid `// REQ:` and `// TC:` headers matching `docs/requirements.md`.
5. **Quarantine Governance (`npm run lint:quarantine`)**: `scripts/check-quarantine.ts` rejects any `test.skip` / `test.fixme` lacking a tracked `// QUARANTINE(ISSUE-<id>):` annotation.
6. **Centralized Retry Policy (`npm run lint:retries`)**: `scripts/check-retries.ts` forbids per-spec `retries:` overrides so flaky tests cannot be hidden locally.

### Traceability, Telemetry & AI-Assisted QA Workflow

- **Coverage Matrix (`npm run coverage`)**: `scripts/coverage-report.py` computes live requirement and test-case coverage across `docs/requirements.md` and `tests/`.
- **Telemetry & Flaky Detection (`npm run detect:flaky`)**: Custom `RunStatsReporter` writes execution duration/retry data to `test-results/run-stats.json`; `scripts/analyze-flaky.ts` flags retried passes and reports top slowest specs.
- **Allure & HTML Reports**: Playwright generates both the built-in HTML report and `allure-results/` on every run.
- **Portable Agent Skills (`.agents/skills/`)**: Markdown playbooks validated by `bash scripts/check-control-plane.sh` for AI-assisted test authoring, API contract testing, code review, and release readiness audits.

---

## Quick Start

### Local Run

```bash
npm ci
npx playwright install chromium
bash scripts/check-control-plane.sh
npm run lint:all
npm run coverage
npm test
npm run detect:flaky
```

### Docker Compose Run

```bash
docker compose up --build --abort-on-container-exit --exit-code-from tests
docker compose down -v
```
