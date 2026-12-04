#!/usr/bin/env bash
# Avvia il Guardian Bridge (PC + agenti) e il cervello (risponde alle domande dell'HQ quando questo PC è libero).
# Se uno dei due si ferma o va in errore riparte da solo dopo 10 s: Guardian resta online finché almeno un PC è acceso.
# Configurazione in bridge/.env (vedi bridge/.env.example).
cd "$(dirname "$0")/.." || exit 1
(while true; do python3 bridge/guardian_bridge.py cervello; sleep 10; done) &
while true; do python3 bridge/guardian_bridge.py run "$@"; sleep 10; done
