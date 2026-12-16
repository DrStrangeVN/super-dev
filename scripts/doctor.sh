#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REAL_HOME="$(python3 -c 'import pwd,os; print(pwd.getpwuid(os.getuid()).pw_dir)' 2>/dev/null || echo "$HOME")"
ERRORS=0
for p in "$REAL_HOME/.agents/skills/super-dev" "$REAL_HOME/.gemini/config/skills/super-dev" "$REAL_HOME/.claude/skills/super-dev"; do
  [ -L "$p" ] && [ -f "$p/SKILL.md" ] && echo "[OK] link: $p" || { echo "[MISSING] $p"; ERRORS=$((ERRORS+1)); }
done
node "$REPO_DIR/scripts/sync.mjs" --validate || ERRORS=$((ERRORS+1))
node "$REPO_DIR/scripts/recommend.mjs" --self-test || ERRORS=$((ERRORS+1))
node "$REPO_DIR/scripts/inspect.mjs" --self-test || ERRORS=$((ERRORS+1))
node "$REPO_DIR/scripts/store-check.mjs" --self-test || ERRORS=$((ERRORS+1))
for c in node python3 bun uv git swift; do
  command -v "$c" >/dev/null 2>&1 && echo "[OK] $c ($(command -v "$c"))" || echo "[INFO] $c missing"
done
[ "$ERRORS" -eq 0 ] && echo "Doctor finished cleanly." || exit 1
