#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

test -f "$ROOT/AGENTS.md" || { echo "Missing AGENTS.md"; exit 1; }
test -f "$ROOT/docs/requirements.md" || { echo "Missing docs/requirements.md"; exit 1; }

skill_count=0
for skill in "$ROOT"/.agents/skills/*/SKILL.md; do
  test -f "$skill" || continue
  skill_count=$((skill_count + 1))
  python3 - "$skill" <<'PY'
import pathlib, sys
text = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
lines = text.splitlines()
if len(lines) < 4 or lines[0].strip() != "---":
    raise SystemExit(f"{sys.argv[1]}: missing YAML frontmatter start '---'")
try:
    end = lines.index("---", 1)
except ValueError:
    raise SystemExit(f"{sys.argv[1]}: missing YAML frontmatter end '---'")
fm = "\n".join(lines[1:end])
for key in ("name:", "description:"):
    if key not in fm:
        raise SystemExit(f"{sys.argv[1]}: missing '{key}' in frontmatter")
PY
done

if [ "$skill_count" -eq 0 ]; then
  echo "No Agent Skills found under .agents/skills/*/SKILL.md"
  exit 1
fi

echo "control-plane OK: AGENTS.md, docs/requirements.md, and $skill_count skills validated."
