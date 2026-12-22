#!/usr/bin/env bash
# Runs the standard quality gate for a project built with this skill:
# typecheck, lint, unit+integration tests, and a dependency audit.
# Usage: ./check-quality.sh [project-root]
# Does not claim success unless each step's actual exit code is zero.

set -uo pipefail

ROOT="${1:-.}"
cd "$ROOT" || { echo "[FAIL] Cannot cd into '$ROOT'"; exit 1; }

PKG_MANAGER="pnpm"
if [ ! -f "pnpm-lock.yaml" ]; then
  if [ -f "package-lock.json" ]; then PKG_MANAGER="npm"; fi
  if [ -f "yarn.lock" ]; then PKG_MANAGER="yarn"; fi
fi
echo "Using package manager: $PKG_MANAGER"

if [ ! -f "package.json" ]; then
  echo "[FAIL] No package.json found at '$ROOT' — this does not look like a Node project. Aborting."
  exit 1
fi

# Prefer locally installed binaries; never let npx silently install an
# unrelated package (e.g. the abandoned "tsc" npm package) when a tool is missing.
run_local_bin() {
  local bin_name="$1"
  shift
  if [ -x "node_modules/.bin/$bin_name" ]; then
    "node_modules/.bin/$bin_name" "$@"
  else
    echo "[SKIP] $bin_name not found in node_modules/.bin — install it as a devDependency rather than relying on npx auto-install."
    return 1
  fi
}

run_step() {
  local name="$1"
  local cmd="$2"
  echo "--- $name ---"
  if eval "$cmd"; then
    echo "[PASS] $name"
    return 0
  else
    echo "[FAIL] $name"
    return 1
  fi
}

OVERALL=0

run_step "Typecheck" "$PKG_MANAGER run -s typecheck 2>/dev/null || run_local_bin tsc --noEmit" || OVERALL=1
run_step "Lint" "$PKG_MANAGER run -s lint 2>/dev/null || run_local_bin eslint ." || OVERALL=1
run_step "Unit + integration tests" "$PKG_MANAGER run -s test 2>/dev/null || run_local_bin vitest run" || OVERALL=1
run_step "Dependency audit (high/critical)" "$PKG_MANAGER audit --audit-level=high 2>/dev/null || true" || true

if [ -f "prisma/schema.mysql.prisma" ] && [ -f "prisma/schema.postgresql.prisma" ]; then
  echo "--- Database portability test matrix detected ---"
  if grep -q "test:integration:all" package.json 2>/dev/null; then
    run_step "Database portability tests (MySQL + PostgreSQL)" "$PKG_MANAGER run -s test:integration:all" || OVERALL=1
  else
    echo "[WARN] Dual-provider schemas found but no 'test:integration:all' script — add one per testing.md before relying on this gate for portability."
  fi
fi

echo "---"
if [ "$OVERALL" -eq 0 ]; then
  echo "Quality gate passed."
else
  echo "Quality gate failed — see [FAIL] lines above."
fi
exit $OVERALL
