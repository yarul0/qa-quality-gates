#!/usr/bin/env python3
"""Static anchor lint: ensures every spec file maps to documented REQ and TC IDs."""

from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
REQ_DOC = ROOT / "docs" / "requirements.md"
TESTS_DIR = ROOT / "tests"

REQ_DEF_RE = re.compile(r"\*\*(REQ-[A-Z]+-\d+)\*\*")
TC_DEF_RE = re.compile(r"`(TC-\d+)`")
REQ_REF_RE = re.compile(r"^//\s*REQ:\s*(.+)$", re.MULTILINE)
TC_REF_RE = re.compile(r"^//\s*TC:\s*(.+)$", re.MULTILINE)


def main() -> int:
    if not REQ_DOC.is_file():
        print(f"ERROR: Missing requirements catalog at {REQ_DOC}", file=sys.stderr)
        return 1

    req_text = REQ_DOC.read_text(encoding="utf-8")
    valid_reqs = set(REQ_DEF_RE.findall(req_text))
    valid_tcs = set(TC_DEF_RE.findall(req_text))

    specs = sorted(TESTS_DIR.rglob("*.spec.ts"))
    if not specs:
        print("ERROR: No *.spec.ts files found under tests/", file=sys.stderr)
        return 1

    errors: list[str] = []
    for spec in specs:
        rel = spec.relative_to(ROOT)
        head = "\n".join(spec.read_text(encoding="utf-8").splitlines()[:10])
        req_m = REQ_REF_RE.search(head)
        tc_m = TC_REF_RE.search(head)

        if not req_m:
            errors.append(f"{rel}: missing '// REQ: ...' header anchor")
        else:
            reqs = [item.strip() for item in req_m.group(1).split(",") if item.strip()]
            if not reqs:
                errors.append(f"{rel}: empty '// REQ:' anchor")
            for req in reqs:
                if req not in valid_reqs:
                    errors.append(f"{rel}: unknown requirement ID '{req}'")

        if not tc_m:
            errors.append(f"{rel}: missing '// TC: ...' header anchor")
        else:
            tcs = [item.strip() for item in tc_m.group(1).split(",") if item.strip()]
            if not tcs:
                errors.append(f"{rel}: empty '// TC:' anchor")
            for tc in tcs:
                if tc not in valid_tcs:
                    errors.append(f"{rel}: unknown test case ID '{tc}'")

    if errors:
        print("Anchor lint failed:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(f"anchor-lint OK: {len(specs)} spec files validated against {len(valid_reqs)} REQs and {len(valid_tcs)} TCs.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
