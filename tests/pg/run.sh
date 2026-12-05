#!/usr/bin/env bash
# Prova le migrazioni Supabase su un PostgreSQL locale usa-e-getta (serve postgresql installato; da root usa l'utente postgres).
# Uso: bash tests/pg/run.sh
set -euo pipefail
QUI="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$QUI/../.." && pwd)"
PGBIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
[ -x "$PGBIN/initdb" ] || { echo "PostgreSQL non installato: test saltato"; exit 0; }
D="$(mktemp -d /var/tmp/guardian-pg.XXXX)"; chmod 777 "$D"
COME=(); [ "$(id -u)" = 0 ] && COME=(su postgres -c)
esegui() { if [ ${#COME[@]} -gt 0 ]; then "${COME[@]}" "$1"; else bash -c "$1"; fi; }
esegui "$PGBIN/initdb -D $D/data -A trust -U postgres >/dev/null"
esegui "$PGBIN/pg_ctl -D $D/data -o '-k $D -p 55433 -c listen_addresses=' -l $D/log start >/dev/null"
trap 'esegui "$PGBIN/pg_ctl -D $D/data stop -m fast >/dev/null"; rm -rf "$D"' EXIT
P=(psql -h "$D" -p 55433 -U postgres -v ON_ERROR_STOP=1 -q -X)
"${P[@]}" -c "create database g"
"${P[@]}" -d g -f "$QUI/shim.sql" 2>/dev/null
"${P[@]}" -d g -f "$REPO/supabase/migrations/001_guardian.sql" 2>&1 | sed "/NOTICE/d"
"${P[@]}" -d g -f "$QUI/dati_v1.sql"
for i in 1 2; do "${P[@]}" -d g -f "$REPO/supabase/migrations/002_command_center.sql" 2>&1 | sed -E "/NOTICE|already exists|does not exist/d"; done
"${P[@]}" -d g -t -A -f "$QUI/check_002.sql"
for i in 1 2; do "${P[@]}" -d g -f "$REPO/supabase/migrations/003_bridge_agenti.sql" 2>&1 | sed -E "/NOTICE|already exists|does not exist/d"; done
"${P[@]}" -d g -t -A -f "$QUI/check_003.sql"
for i in 1 2; do "${P[@]}" -d g -f "$REPO/supabase/migrations/004_memoria_handoff.sql" 2>&1 | sed -E "/NOTICE|already exists|does not exist/d"; done
"${P[@]}" -d g -t -A -f "$QUI/check_004.sql"
for i in 1 2; do "${P[@]}" -d g -f "$REPO/supabase/migrations/005_stanze.sql" 2>&1 | sed -E "/NOTICE|already exists|does not exist/d"; done
"${P[@]}" -d g -t -A -f "$QUI/check_005.sql"
for i in 1 2; do "${P[@]}" -d g -f "$REPO/supabase/migrations/006_cervello.sql" 2>&1 | sed -E "/NOTICE|already exists|does not exist/d"; done
"${P[@]}" -d g -t -A -f "$QUI/check_006.sql"
for i in 1 2; do "${P[@]}" -d g -f "$REPO/supabase/migrations/007_realtime_sicuro.sql" 2>&1 | sed -E "/NOTICE|already exists|does not exist/d"; done
"${P[@]}" -d g -t -A -f "$QUI/check_007.sql"
for i in 1 2; do "${P[@]}" -d g -f "$REPO/supabase/migrations/008_vendite_amministrazione.sql" 2>&1 | sed -E "/NOTICE|already exists|does not exist/d"; done
"${P[@]}" -d g -t -A -f "$QUI/check_008.sql"
for i in 1 2; do "${P[@]}" -d g -f "$REPO/supabase/migrations/009_smistatore.sql" 2>&1 | sed -E "/NOTICE|already exists|does not exist/d"; done
"${P[@]}" -d g -t -A -f "$QUI/check_009.sql"
for migrazione in 010_memoria_condivisa 011_memoria_sicura 017_memoria_consenso; do
  for i in 1 2; do "${P[@]}" -d g -f "$REPO/supabase/migrations/$migrazione.sql" 2>&1 | sed -E "/NOTICE|already exists|does not exist/d"; done
done
"${P[@]}" -d g -t -A -f "$QUI/check_017.sql"
for i in 1 2; do "${P[@]}" -d g -f "$REPO/supabase/migrations/014_workflow.sql" 2>&1 | sed -E "/NOTICE|already exists|does not exist/d"; done
"${P[@]}" -d g -t -A -f "$QUI/check_014.sql"
