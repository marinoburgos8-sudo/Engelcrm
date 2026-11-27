#!/usr/bin/env bash
# Prueba supabase/actualizar.sql en un Postgres local.
# - Si existe DATABASE_URL (ej. en GitHub Actions) usa esa base.
# - Si no, levanta un Postgres temporal (necesita los binarios de Postgres).
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -z "${DATABASE_URL:-}" ]; then
  PGBIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
  TMP="$(mktemp -d)"
  chown -R postgres "$TMP" 2>/dev/null || true
  COMO=""; [ "$(id -u)" = 0 ] && COMO="runuser -u postgres --"
  $COMO "$PGBIN/initdb" -D "$TMP/data" -U postgres -A trust >/dev/null
  $COMO "$PGBIN/pg_ctl" -D "$TMP/data" -o "-k $TMP -p 54329 -c listen_addresses=''" -l "$TMP/log" start >/dev/null
  trap '$COMO "$PGBIN/pg_ctl" -D "$TMP/data" stop -m fast >/dev/null; rm -rf "$TMP"' EXIT
  DATABASE_URL="postgresql://postgres@/postgres?host=$TMP&port=54329"
fi

export PGOPTIONS="-c client_min_messages=warning"
P="psql $DATABASE_URL -q -v ON_ERROR_STOP=1"
$P -f supabase/pruebas/stub_supabase.sql
# Dos veces: tiene que poder repetirse sin errores
$P -1 -f supabase/actualizar.sql
$P -1 -f supabase/actualizar.sql
$P -f supabase/pruebas/pruebas.sql
