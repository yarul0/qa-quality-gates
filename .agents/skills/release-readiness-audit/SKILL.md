---
name: release-readiness-audit
description: Evaluate requirement coverage, run statistics, and flaky test signals to produce an objective release go/no-go verification summary.
---

# Release Readiness Audit

1. Run `bash scripts/check-control-plane.sh` and `npm run lint:all` to verify static quality gates.
2. Run `python3 scripts/coverage-report.py` to confirm 100% requirement and test-case traceability.
3. Execute `npm test` to produce Playwright HTML report, `allure-results/`, and `test-results/run-stats.json`.
4. Run `npm run detect:flaky` to verify 0 failed executions, 0 retried/flaky passes, and review slowest specs.
5. Report GO only when all gates pass with zero warnings and zero flaky detections.
