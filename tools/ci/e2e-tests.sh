#!/usr/bin/env bash
# Pruebas de la web en Chromium (Playwright). Una prueba que falla se repite una vez antes de darla por fallida
# (las de multijugador dependen de tiempos de red).
#   bash tools/ci/e2e-tests.sh
set -u
cd "$(dirname "$0")/../.."
mkdir -p /tmp/shots
fail=0
for t in tests/e2e_*.py; do
  log="/tmp/shots/$(basename "$t" .py).log"       # el registro completo va con las capturas (artefacto «capturas»)
  if timeout 600 python3 "$t" > "$log" 2>&1 || timeout 600 python3 "$t" > "$log" 2>&1; then
    echo "OK    $t"; rm -f "$log"
  else
    echo "FALLO $t"; grep -E "FAIL|Error|Traceback|in <module>|intercepts pointer|waiting for" "$log" | head -20; fail=1
  fi
done
exit $fail
