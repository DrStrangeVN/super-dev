#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DO_SYNC=0
for arg in "$@"; do
  case "$arg" in
    --sync) DO_SYNC=1 ;;
    -h|--help)
      echo "Usage: super-dev-update [--sync]"
      exit 0
      ;;
    *)
      echo "Unknown flag: $arg" >&2
      exit 1
      ;;
  esac
done
if [ -d "$REPO_DIR/.git" ] && [ -z "$(git -C "$REPO_DIR" status --porcelain)" ]; then
  git -C "$REPO_DIR" remote get-url origin >/dev/null 2>&1 && git -C "$REPO_DIR" pull --ff-only
fi
[ "$DO_SYNC" -eq 1 ] && node "$REPO_DIR/scripts/sync.mjs"
bash "$REPO_DIR/scripts/doctor.sh"
