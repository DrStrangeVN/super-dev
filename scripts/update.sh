#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
if [ -d "$REPO_DIR/.git" ] && [ -z "$(git -C "$REPO_DIR" status --porcelain)" ]; then
  git -C "$REPO_DIR" remote get-url origin >/dev/null 2>&1 && git -C "$REPO_DIR" pull --ff-only
fi
[ "${1:-}" = "--sync" ] && node "$REPO_DIR/scripts/sync.mjs"
bash "$REPO_DIR/scripts/doctor.sh"
