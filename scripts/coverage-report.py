#!/usr/bin/env python3
"""Generate requirement-to-test traceability coverage summary."""

from __future__ import annotations

import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
REQ_DOC = ROOT / "docs" / "requirements.md"
TESTS_DIR = ROOT / "tests"

REQ_DEF_RE = re.compile(r"\*\*(REQ-[A-Z]+-\d+)\*\*")
TC_DEF_RE = re.compile(r"`(TC-\d+)`")
REQ_REF_RE = re.compile(r"^//\s*REQ:\s*(.+)$", re.MULTILINE)
TC_REF_RE = re.compile(r"^//\s*TC:\s*(.+)$", re.MULTILINE)


def main() -> int:
    req_text = REQ_DOC.read_text(encoding="utf-8")
    all_reqs = list(dict.fromkeys(REQ_DEF_RE.findall(req_text)))
    all_tcs = list(dict.fromkeys(TC_DEF_RE.findall(req_text)))

    req_to_specs: dict[str, list[str]] = {r: [] for r in all_reqs}
    tc_to_specs: dict[str, list[str]] = {t: [] for t in all_tcs}

    for spec in sorted(TESTS_DIR.rglob("*.spec.ts")):
        rel = str(spec.relative_to(ROOT))
        content = spec.read_text(encoding="utf-8")
        head = "\n".join(content.splitlines()[:10])
        rm = REQ_REF_RE.search(head)
        tm = TC_REF_RE.search(head)
        if rm:
            for r in [x.strip() for x in rm.group(1).split(",") if x.strip()]:
                req_to_specs.setdefault(r, []).append(rel)
        if tm:
            for t in [x.strip() for x in tm.group(1).split(",") if x.strip()]:
                if t in tc_to_specs and t in content:
                    tc_to_specs[t].append(rel)

    covered_reqs = sum(1 for r in all_reqs if req_to_specs[r])
    covered_tcs = sum(1 for t in all_tcs if tc_to_specs[t])

    print(f"Requirement coverage: {covered_reqs}/{len(all_reqs)} ({covered_reqs * 100 // max(len(all_reqs), 1)}%)")
    print(f"Test case coverage:   {covered_tcs}/{len(all_tcs)} ({covered_tcs * 100 // max(len(all_tcs), 1)}%)")
    print("\n| Requirement | Spec Files |")
    print("|---|---|")
    for req in all_reqs:
        specs = ", ".join(req_to_specs[req]) if req_to_specs[req] else "UNCOVERED"
        print(f"| {req} | `{specs}` |")

    return 0 if covered_reqs == len(all_reqs) and covered_tcs == len(all_tcs) else 1


if __name__ == "__main__":
    raise SystemExit(main())
