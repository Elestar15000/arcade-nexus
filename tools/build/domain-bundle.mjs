// Genera src/core/domain.js (un módulo de la web) a partir de packages/domain/*.mjs.
//   node tools/build/domain-bundle.mjs           escribe el archivo
//   node tools/build/domain-bundle.mjs --check   falla si el archivo no está al día (lo usa CI)
// Convierte los módulos del dominio en un único archivo que deja Nexus.domain = { player, progress, missions, … } (sin
// lo que sólo usa el servidor: SERVER_ONLY). También lo lee el panel de escritorio en una caja de arena (node:vm).
// Formas admitidas en los módulos (para que la conversión sea trivial y segura):
//   import { a, b } from './x.mjs';   export function f() {}   export class C {}   export const A = …;
// index.mjs sólo puede tener  export * as nombre from './x.mjs';  y  export { X } from './x.mjs';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const DIR = path.join(ROOT, 'packages/domain');
const OUT = path.join(ROOT, 'src/core/domain.js');

const index = fs.readFileSync(path.join(DIR, 'index.mjs'), 'utf8');
// catalog.mjs (juegos y logros, generado DESDE la web para el servidor) no va a la web: allí ya está el registro
const SERVER_ONLY = new Set(['catalog', 'documents']);      // documents.mjs: formato de lo guardado, sólo servidor
const spaces = [...index.matchAll(/^export \* as (\w+) from '\.\/(\w+)\.mjs';$/gm)].map((m) => ({ name: m[1], file: m[2] })).filter((s) => !SERVER_ONLY.has(s.file));
const reexports = [...index.matchAll(/^export \{ (\w+) \} from '\.\/(\w+)\.mjs';$/gm)].map((m) => ({ name: m[1], file: m[2] }));
const leftover = index.split('\n').filter((l) => /^(import|export)/.test(l) && !/^export \* as \w+ from|^export \{ \w+ \} from/.test(l));
if (leftover.length) throw new Error('index.mjs: forma no admitida: ' + leftover.join(' | '));

function convert(file) {
    const src = fs.readFileSync(path.join(DIR, file + '.mjs'), 'utf8');
    const deps = [], names = [];
    const out = src.split('\n').map((line) => {
        let m;
        if ((m = line.match(/^import \{ ([\w, ]+) \} from '\.\/(\w+)\.mjs';\s*$/))) { deps.push(m[2]); return `const { ${m[1]} } = __m.${m[2]};`; }
        if (/^import /.test(line)) throw new Error(`${file}.mjs: import no admitido: ${line}`);
        if ((m = line.match(/^export (async function|function|class) (\w+)/))) { names.push(m[2]); return line.replace(/^export /, ''); }
        // Una sola constante por línea: «export const A = 1, B = 2» sólo exportaría A
        if (/^export const \w+ = [^;(\[{]*, *\w+ = /.test(line)) throw new Error(`${file}.mjs: una constante por «export const»: ${line}`);
        if ((m = line.match(/^export const (\w+) =/))) { names.push(m[1]); return line.replace(/^export /, ''); }
        if (/^export /.test(line)) throw new Error(`${file}.mjs: export no admitido: ${line}`);
        return line;   // sin reindentar: no se toca el contenido de las plantillas `…` de varias líneas
    });
    return { file, deps, names, body: out.join('\n').replace(/\s+$/, '') };
}

// Orden: cada módulo después de los que importa
const mods = new Map();
const visit = (f, stack = []) => {
    if (mods.has(f)) return;
    if (stack.includes(f)) throw new Error('Dependencia circular: ' + stack.concat(f).join(' → '));
    const c = convert(f);
    for (const d of c.deps) visit(d, stack.concat(f));
    mods.set(f, c);
};
for (const s of spaces) visit(s.file);

const parts = [...mods.values()].map((c) => `    // ── packages/domain/${c.file}.mjs ──\n    __m.${c.file} = (function () {\n${c.body}\nreturn { ${c.names.join(', ')} };\n    })();`);
const api = spaces.map((s) => `${s.name}: __m.${s.file}`).concat(reexports.map((r) => `${r.name}: __m.${r.file}.${r.name}`));
const text = `/* ============================================================
   NEXUS ARCADE · core/domain.js
   GENERADO con  node tools/build/domain-bundle.mjs  a partir de packages/domain/ — no se edita a mano.
   Reglas de negocio compartidas con el Worker: Nexus.domain.{${spaces.map((s) => s.name).join(', ')}}
   ============================================================ */
import { Nexus } from './namespace.js';
(function () {
    'use strict';
    const __m = {};

${parts.join('\n\n')}

    Nexus.domain = Object.freeze({ ${api.join(', ')} });
})();
`;

if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (cur !== text) { console.error('FAIL src/core/domain.js no está al día: ejecuta  node tools/build/domain-bundle.mjs'); process.exit(1); }
    console.log('PASS src/core/domain.js al día\n\nRESULT: OK');
} else {
    fs.writeFileSync(OUT, text);
    console.log(`src/core/domain.js: ${mods.size} módulos, ${(text.length / 1024).toFixed(1)} KB`);
}
