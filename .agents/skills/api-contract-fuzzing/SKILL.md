---
name: api-contract-fuzzing
description: Generate and verify REST API contract, RBAC, boundary validation, and idempotency tests against OpenAPI endpoints using Playwright APIRequestContext.
---

# API Contract & Resilience Testing

1. Inspect `GET /api/openapi.json` and endpoint behavior in `demo-app/server.mjs`.
2. Reuse DTO schema guards from `helpers/schemas.ts` (`expectValidTaskContract`, `expectValidErrorContract`).
3. Cover all five contract dimensions in `tests/api/*.spec.ts`:
   - Positive schema shape & data types (`200` / `201`).
   - Authentication boundary (`401` without cookie/session).
   - Authorization RBAC (`403` when `viewer` invokes `admin` endpoints).
   - Input validation & missing-resource contracts (`400` with `field`, `404`).
   - Retry safety (`Idempotency-Key` deduplication without duplicate writes).
4. Verify with `npm run lint:anchors && npm run test:api`.
