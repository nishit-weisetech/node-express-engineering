#!/usr/bin/env bash
# Validates that a project targeted by this skill follows its core conventions.
# Usage: ./validate-project.sh [project-root]
# Exits non-zero if any check fails. Read-only — makes no changes.

set -uo pipefail

ROOT="${1:-.}"
FAILURES=0

check() {
  local description="$1"
  local condition="$2"
  if eval "$condition"; then
    echo "[PASS] $description"
  else
    echo "[FAIL] $description"
    FAILURES=$((FAILURES + 1))
  fi
}

warn_if() {
  local description="$1"
  local condition="$2"
  if eval "$condition"; then
    echo "[WARN] $description"
  fi
}

echo "Validating project at: $ROOT"
echo "---"

# --- Core files -------------------------------------------------------------
check "package.json exists" "[ -f '$ROOT/package.json' ]"
check "tsconfig.json exists" "[ -f '$ROOT/tsconfig.json' ]"
check ".env.example exists (document config without committing secrets)" "[ -f '$ROOT/.env.example' ]"

# --- TypeScript strictness ---------------------------------------------------
if [ -f "$ROOT/tsconfig.json" ]; then
  check "tsconfig has \"strict\": true" "grep -q '\"strict\"[[:space:]]*:[[:space:]]*true' '$ROOT/tsconfig.json'"
fi

# --- Layering: look for expected directories --------------------------------
for dir in "routes" "controllers" "services" "repositories" "middleware"; do
  FOUND=$(find "$ROOT/src" -type d -iname "$dir" 2>/dev/null | head -n1)
  warn_if "no '$dir' layer found under src/ (feature-folder layout may use a different structure — verify manually)" "[ -z \"$FOUND\" ]"
done

# --- No raw SQL / direct Prisma usage outside repositories or db/ ------------
if command -v grep >/dev/null 2>&1; then
  OFFENDERS=$(grep -rlE "prisma\.[a-zA-Z]+\.(findMany|findUnique|create|update|delete|\\\$queryRaw)" \
    --include="*.ts" "$ROOT/src" 2>/dev/null \
    | grep -viE "(repository|repositories|db/|\.repository\.ts)" || true)
  if [ -n "$OFFENDERS" ]; then
    echo "[FAIL] Prisma client calls found outside the repository layer:"
    echo "$OFFENDERS" | sed 's/^/    /'
    FAILURES=$((FAILURES + 1))
  else
    echo "[PASS] No Prisma client calls found outside the repository layer"
  fi
fi

# --- Secrets not committed ---------------------------------------------------
check ".env is git-ignored (or absent)" "[ ! -f '$ROOT/.env' ] || (command -v git >/dev/null 2>&1 && git -C '$ROOT' check-ignore -q .env 2>/dev/null)"

# --- Database portability signal ---------------------------------------------
if [ -f "$ROOT/prisma/schema.prisma" ]; then
  warn_if "single schema.prisma found — if this project targets both MySQL and Postgres, use per-provider schema files (see database-portability.md)" "true"
fi

# --- Security middleware present ---------------------------------------------
if command -v grep >/dev/null 2>&1; then
  check "helmet is used somewhere in src/" "grep -rq 'helmet' '$ROOT/src' 2>/dev/null"
  check "a rate limiter is used somewhere in src/" "grep -rqE 'rate-limit|rateLimit' '$ROOT/src' 2>/dev/null"
fi

echo "---"
if [ "$FAILURES" -eq 0 ]; then
  echo "All checks passed."
  exit 0
else
  echo "$FAILURES check(s) failed."
  exit 1
fi
