---
name: scenario-authoring
description: Design and author requirement-traceable E2E UI test scenarios using Page Object Model, boundary value analysis, and Playwright strict lint rules.
---

# Scenario Authoring Workflow

1. Read `docs/requirements.md` and pick the target `REQ-*` and `TC-*` identifiers.
2. Add or extend Page Object methods in `pages/` (`should*` assertion helpers, `data-testid` / ARIA locators).
3. Author specs in `tests/ui/*.spec.ts` with top-of-file `// REQ:` and `// TC:` anchors.
4. Apply test design techniques explicitly:
   - Boundary Value Analysis (BVA) for min/max string inputs.
   - Role-based equivalence partitioning (`admin` vs `viewer` storage states).
   - Persistence checks across `page.reload()`.
5. Validate with `npm run lint:all && npm run test:ui`.
