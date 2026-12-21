// Prueba de arquitectura: reglas de dependencia entre capas.   node tests/architecture_test.mjs  [--update]
//
// Mientras la web siga en scripts con el espacio de nombres global, las dependencias se leen de los accesos
// `Nexus.<capa>`. Capas (de abajo arriba):
//   core      src/core/      Nexus.domain · util · clock · bus · storage · net · backend · schema · audio · core · VERSION
//   services  src/services/  Nexus.services
//   ui        src/ui/        Nexus.ui
//   games     src/games/     Nexus.games
//   app       src/app.js     Nexus.app (raíz de composición: puede usarlo todo)
// Reglas:
//   R1  core no usa services, ui, games ni app
//   R2  services no usa ui, games ni app
//   R3  ui no usa la lógica interna de los juegos (sólo Nexus.games.registry / collections) ni app
//   R4  un juego no usa la lógica de otro juego (sólo lo suyo y lo de src/games/shared o src/games/*.js) ni app
//   R5  packages/contracts sólo importa de packages/contracts
//   R6  packages/<x> no importa nada de src/, backend/ ni tools/
//   R7  packages/domain es puro: sólo importa de packages/domain (ni node:, ni contratos, ni nada de fuera)
//   R8  packages/storage (puerto DocumentStore) sólo importa de packages/storage y nada de node: (corre en el Worker)
//   R9  packages/edge (la puerta pública) sólo importa de packages/edge y packages/contracts: ni dominio, ni almacén,
//       ni node: — no contiene reglas de negocio ni sabe dónde están los datos
// Las violaciones que ya existían al empezar la migración están en tests/architecture-baseline.json:
// la prueba falla si aparece una NUEVA y avisa cuando una antigua desaparece (entonces: --update).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BASELINE = path.join(ROOT, 'tests/architecture-baseline.json');
const CORE = ['domain', 'util', 'clock', 'bus', 'storage', 'net', 'backend', 'schema', 'audio', 'core', 'VERSION'];

const walk = (dir) => fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]) : [];
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
const layerOfFile = (f) => f.startsWith('src/core/') ? 'core' : f.startsWith('src/services/') ? 'services' : f.startsWith('src/ui/') ? 'ui' : f.startsWith('src/games/') ? 'games' : f === 'src/app.js' ? 'app' : null;
const layerOfRef = (name) => CORE.includes(name) ? 'core' : name === 'services' ? 'services' : name === 'ui' ? 'ui' : name === 'games' ? 'games' : name === 'app' ? 'app' : name === 'data' ? 'data' : 'other';

/** Quita comentarios y cadenas para no contar menciones en texto. */
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/`(?:\\.|[^`\\])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, '""');

// Quién define cada Nexus.games.<x>: un juego puede usar lo suyo y lo compartido (src/games/shared, src/games/*.js)
const gameOwner = new Map();
for (const abs of walk(path.join(ROOT, 'src/games')).filter((f) => f.endsWith('.js'))) {
    const f = rel(abs), parts = f.split('/'), owner = parts.length === 3 || parts[2] === 'shared' ? 'shared' : parts[2];
    for (const m of code(fs.readFileSync(abs, 'utf8')).matchAll(/Nexus\.games\.([A-Za-z0-9_]+)\s*=[^=]/g)) if (!gameOwner.has(m[1])) gameOwner.set(m[1], owner);
}

const found = new Set();
const add = (rule, file, what) => found.add(`${rule} ${file} → ${what}`);

for (const abs of walk(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js'))) {
    const f = rel(abs), layer = layerOfFile(f);
    if (!layer || layer === 'app') continue;
    const src = code(fs.readFileSync(abs, 'utf8'));
    const gameOf = layer === 'games' ? f.split('/')[2] : null;
    for (const m of src.matchAll(/Nexus\.([A-Za-z]+)(?:\.([A-Za-z0-9_]+))?/g)) {
        const target = layerOfRef(m[1]), sub = m[2] || '';
        if (layer === 'core' && ['services', 'ui', 'games', 'app'].includes(target)) add('R1', f, `Nexus.${m[1]}${sub ? '.' + sub : ''}`);
        if (layer === 'services' && ['ui', 'games', 'app'].includes(target)) add('R2', f, `Nexus.${m[1]}${sub ? '.' + sub : ''}`);
        if (layer === 'ui' && (target === 'app' || (target === 'games' && !['registry', 'collections'].includes(sub)))) add('R3', f, `Nexus.${m[1]}${sub ? '.' + sub : ''}`);
        if (layer === 'games' && (target === 'app' || (target === 'games' && sub && !['shared', gameOf, undefined].includes(gameOwner.get(sub))))) add('R4', f, `Nexus.${m[1]}${sub ? '.' + sub : ''}`);
    }
}

for (const abs of walk(path.join(ROOT, 'packages')).filter((f) => /\.(m?js)$/.test(f))) {
    const f = rel(abs), pkg = f.split('/')[1];
    for (const m of fs.readFileSync(abs, 'utf8').matchAll(/(?:import|export)[^'"]*from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
        const spec = m[1] || m[2];
        if (!spec.startsWith('.')) { if (pkg === 'domain') add('R7', f, spec); else if (pkg === 'storage') add('R8', f, spec); else if (pkg === 'edge') add('R9', f, spec); else if (!spec.startsWith('node:')) add('R6', f, spec); continue; }
        const to = rel(path.resolve(path.dirname(abs), spec));
        if (!to.startsWith('packages/')) add('R6', f, to);
        else if (pkg === 'contracts' && !to.startsWith('packages/contracts/')) add('R5', f, to);
        else if (pkg === 'domain' && !to.startsWith('packages/domain/')) add('R7', f, to);
        else if (pkg === 'storage' && !to.startsWith('packages/storage/')) add('R8', f, to);
        else if (pkg === 'edge' && !to.startsWith('packages/edge/') && !to.startsWith('packages/contracts/')) add('R9', f, to);
    }
}

const now = [...found].sort();
if (process.argv.includes('--update')) {
    fs.writeFileSync(BASELINE, JSON.stringify({ note: 'Violaciones de capas que existían antes de la migración. Sólo puede disminuir: node tests/architecture_test.mjs --update', violations: now }, null, 2) + '\n');
    console.log(`Línea base guardada: ${now.length} violaciones conocidas.`);
    process.exit(0);
}
const base = new Set(fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, 'utf8')).violations : []);
const fresh = now.filter((v) => !base.has(v));
const fixed = [...base].filter((v) => !found.has(v));
let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
ok(!fresh.length, `sin violaciones de capas nuevas${fresh.length ? ':\n   ' + fresh.join('\n   ') : ''}`);
ok(!fixed.length, `la línea base está al día${fixed.length ? ' (ya no existen, ejecuta --update):\n   ' + fixed.join('\n   ') : ''}`);
console.log(`   ${now.length} violaciones conocidas pendientes de la migración (R1 ${now.filter((v) => v.startsWith('R1')).length} · R2 ${now.filter((v) => v.startsWith('R2')).length} · R3 ${now.filter((v) => v.startsWith('R3')).length} · R4 ${now.filter((v) => v.startsWith('R4')).length})`);
console.log(bad ? `\nFALLOS: ${bad}` : '\nRESULT: OK'); process.exit(bad ? 1 : 0);
