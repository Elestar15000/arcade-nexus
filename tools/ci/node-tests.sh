#!/usr/bin/env bash
# Pruebas de Node: Worker, contrato de la API, reglas de capas y lógica de los juegos.
#   bash tools/ci/node-tests.sh
set -u
cd "$(dirname "$0")/../.."
fail=0
# El script de la web con las reglas del dominio tiene que estar generado desde packages/domain
if node tools/build/domain-bundle.mjs --check > /dev/null; then echo "OK    src/core/domain.js al día"; else echo "FALLO src/core/domain.js: ejecuta node tools/build/domain-bundle.mjs"; fail=1; fi
# Catálogo de juegos y logros que usa el servidor (fase 4): generado desde la web
if node tools/build/web-catalog.mjs --check > /dev/null; then echo "OK    packages/domain/catalog.mjs al día"; else echo "FALLO packages/domain/catalog.mjs: ejecuta node tools/build/web-catalog.mjs"; fail=1; fi
for t in tests/architecture_test.mjs tests/domain_test.mjs tests/contract_test.mjs tests/worker_test.mjs tests/*_test.mjs; do
  case " ${done:-} " in *" $t "*) continue ;; esac
  done="${done:-} $t"
  out=$(node "$t" 2>&1); code=$?
  if [ $code -eq 0 ]; then echo "OK    $t"; else echo "FALLO $t"; echo "$out" | grep -E "FAIL|Error|FALLOS" | head -20; fail=1; fi
done
exit $fail
