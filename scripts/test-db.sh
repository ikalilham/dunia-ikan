#!/usr/bin/env bash
# Spins up a throwaway PostgreSQL 16, applies all migrations on top of an auth stub,
# then runs the SQL test suite in supabase/tests/. Requires PostgreSQL server binaries (initdb, pg_ctl).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1)}"
DATA="$(mktemp -d)"; PORT="${PGPORT_TEST:-54329}"
RUNAS=""; if [ "$(id -u)" = "0" ]; then RUNAS="sudo -u postgres"; chown postgres "$DATA"; fi
$RUNAS "$PGBIN/initdb" -D "$DATA" -U postgres -A trust >/dev/null
$RUNAS "$PGBIN/pg_ctl" -D "$DATA" -o "-p $PORT -k /tmp -c listen_addresses=''" -w start >/dev/null
trap '$RUNAS "$PGBIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1; rm -rf "$DATA"' EXIT
export PGOPTIONS="-c client_min_messages=warning"
PSQL=(psql -h /tmp -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f "$ROOT/supabase/tests/auth_stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do echo "migrate: $(basename "$f")"; "${PSQL[@]}" -f "$f"; done
for f in "$ROOT"/supabase/tests/test_*.sql; do echo "test: $(basename "$f")"; "${PSQL[@]}" -f "$f"; done
echo "parity: SQL vs TypeScript"; PGPORT_TEST="$PORT" npx --prefix "$ROOT" tsx "$ROOT/scripts/parity.ts"
if [ "${1:-}" = "--keep" ]; then echo "DB on port $PORT, Ctrl+C to stop"; sleep infinity; fi
echo "ALL DB TESTS PASSED"
