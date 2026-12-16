#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
SKILL_SRC="$REPO_DIR/skills/super-dev"
REAL_HOME="$(python3 -c 'import pwd,os; print(pwd.getpwuid(os.getuid()).pw_dir)' 2>/dev/null || echo "$HOME")"

link_skill() {
  mkdir -p "$1"
  ln -sfn "$2" "$1/super-dev"
  echo "Linked $1/super-dev -> $2"
}

UNIVERSAL_LINK="$REAL_HOME/.agents/skills/super-dev"
link_skill "$REAL_HOME/.agents/skills" "$SKILL_SRC"
link_skill "$REAL_HOME/.gemini/config/skills" "$UNIVERSAL_LINK"
link_skill "$REAL_HOME/.claude/skills" "$UNIVERSAL_LINK"
[ -d "$REAL_HOME/.codex" ] && link_skill "$REAL_HOME/.codex/skills" "$UNIVERSAL_LINK"
if [ "$HOME" != "$REAL_HOME" ] && [ -d "$HOME/.gemini/config/skills" ]; then
  if [ "$(cd "$HOME/.gemini/config/skills" && pwd -P)" != "$(cd "$REAL_HOME/.gemini/config/skills" && pwd -P)" ]; then
    link_skill "$HOME/.gemini/config/skills" "$UNIVERSAL_LINK"
  fi
fi
SWITCH_ROOT="$REAL_HOME/Library/Application Support/SwitchAntigravity/profiles"
if [ -d "$SWITCH_ROOT" ]; then
  for prof_skills in "$SWITCH_ROOT"/*/agy-home/.gemini/config/skills; do
    [ -d "$prof_skills" ] || continue
    ln -sfn "$UNIVERSAL_LINK" "$prof_skills/super-dev"
  done
fi

BIN_DIR="$REAL_HOME/.local/bin"
mkdir -p "$BIN_DIR"
for cmd in recommend:node inspect:node store-check:node doctor:bash update:bash sync:node; do
  sub="${cmd%%:*}"
  ext="mjs"; [ "$sub" = "doctor" ] || [ "$sub" = "update" ] && ext="sh"
  runner="${cmd##*:}"
  cat > "$BIN_DIR/super-dev-$sub" <<EOF
#!/usr/bin/env bash
exec $runner "$REPO_DIR/scripts/$sub.$ext" "\$@"
EOF
  chmod +x "$BIN_DIR/super-dev-$sub"
done

bash "$REPO_DIR/scripts/doctor.sh"
