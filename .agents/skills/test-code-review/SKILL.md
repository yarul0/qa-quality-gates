---
name: test-code-review
description: Audit Playwright TypeScript specs for flakiness vectors, ESLint Playwright rule compliance, selector fragility, and missing traceability anchors.
---

# Automated Test Code Review Checklist

1. Confirm header anchors (`// REQ:` and `// TC:`) match `docs/requirements.md` via `npm run lint:anchors`.
2. Verify zero `waitForTimeout`, zero conditional `expect()` or `if` statements in tests, and zero untracked `test.skip` or `retries:` overrides (`npm run lint:all`).
3. Check state isolation: each suite resets shared portal data (`resetPortalState`) before running so tests remain order-independent.
4. Confirm assertions validate user-visible state and API persistence rather than transient DOM details.
