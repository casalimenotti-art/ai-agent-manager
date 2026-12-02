#!/usr/bin/env bash
# Avvia il Guardian Bridge (PC + agenti) e il cervello (risponde alle domande dell'HQ quando questo PC è libero).
# Configurazione in bridge/.env (vedi bridge/.env.example).
cd "$(dirname "$0")/.." || exit 1
python3 bridge/guardian_bridge.py cervello &
exec python3 bridge/guardian_bridge.py run "$@"
