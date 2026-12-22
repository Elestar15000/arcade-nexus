// Prueba de arquitectura: reglas de dependencia entre capas.   node tests/architecture_test.mjs  [--update]
//
// La web es de módulos ES (fase 5b): las dependencias se leen de los import y de los accesos al registro
// `Nexus.<capa>` (core/namespace.js). Capas (de abajo arriba):
//   core         src/core/        Nexus.domain · util · clock · bus · storage · net · backend · schema · audio · core · VERSION
//   services     src/services/    Nexus.services
//   model        src/model/       Nexus.model         (almacenes observables)
//   controllers  src/controllers/ Nexus.controllers   (casos de uso de la interfaz)
//   ui           src/ui/          Nexus.ui            (vistas)
//   games        src/games/       Nexus.games: el catálogo (registry, collections, catalog, sdk y las fichas */meta*.js)
//                                 y el código de cada juego (lo demás, que se descarga al abrirlo)
//   app          src/app.js, src/main.js (raíz de composición: puede usarlo todo)
// Reglas:
//   R1  core no usa services, model, controllers, ui, games ni app
//   R2  services no usa model, controllers, ui, games ni app
//   R3  ui no usa la lógica interna de los juegos (sólo Nexus.games.registry / collections) ni app
//   R4  un juego no usa la lógica de otro juego (sólo lo suyo y lo de src/games/shared o src/games/*.js) ni app
//   R5  packages/contracts sólo importa de packages/contracts
//   R6  packages/<x> no importa nada de src/, backend/ ni tools/
//   R7  packages/domain es puro: sólo importa de packages/domain (ni node:, ni contratos, ni nada de fuera)
//   R8  packages/storage (puerto DocumentStore) sólo importa de packages/storage y nada de node: (corre en el Worker)
//   R9  packages/edge (la puerta pública) sólo importa de packages/edge y packages/contracts: ni dominio, ni almacén,
//       ni node: — no contiene reglas de negocio ni sabe dónde están los datos
//   R10 el código de un juego no ve servicios, modelo, controladores, bus, red, audio, almacén ni la API: sólo su
//       contexto (games/sdk.js → arcade). Sí puede usar las vistas comunes (Nexus.ui) y utilidades puras.
//   R11 una ficha de juego (games/<juego>/meta*.js) es sólo datos: no importa nada ni usa el registro
//   R12 el catálogo (games/catalog.js) sólo importa fichas de forma estática; el código de los juegos, con import()
//   R13 el modelo (src/model) sólo usa core y el modelo; nadie fuera de controllers/ y app le aplica eventos
//   R14 sin globales: nadie escribe window.Nexus (salvo main.js, para las pruebas con NEXUS_DEBUG)
//   R15 cada import de src/ apunta a un archivo que existe, dentro de src/ o assets/
// Las violaciones que ya existían al empezar la migración están en tests/architecture-baseline.json:
// la prueba falla si aparece una NUEVA y avisa cuando una antigua desaparece (entonces: --update).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BASELINE = path.join(ROOT, 'tests/architecture-baseline.json');
const CORE = ['domain', 'util', 'clock', 'bus', 'storage', 'net', 'backend', 'schema', 'audio', 'core', 'VERSION'];

const walk = (dir) => fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]) : [];
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
const layerOfFile = (f) => f.startsWith('src/core/') ? 'core' : f.startsWith('src/services/') ? 'services' : f.startsWith('src/model/') ? 'model'
    : f.startsWith('src/controllers/') ? 'controllers' : f.startsWith('src/ui/') ? 'ui' : f.startsWith('src/games/') ? 'games' : (f === 'src/app.js' || f === 'src/main.js') ? 'app' : null;
const GAME_SHELL = (f) => /^src\/games\/(registry|collections|catalog|sdk)\.js$/.test(f) || /^src\/games\/[^/]+\/meta(-[a-z]+)?\.js$/.test(f);
const layerOfRef = (name) => CORE.includes(name) ? 'core' : ['services', 'model', 'controllers', 'ui', 'games', 'app', 'data'].includes(name) ? name : 'other';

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

const SRC_FILES = walk(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js'));
const importsOf = (txt) => [...txt.matchAll(/^\s*(?:import|export)\s[^'";]*?from\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm)].map((m) => m[1] || m[2]);
const dynamicOf = (txt) => [...txt.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
for (const abs of SRC_FILES) {
    const f = rel(abs), layer = layerOfFile(f);
    if (!layer) continue;
    const raw = fs.readFileSync(abs, 'utf8'), src = code(raw);
    const shell = layer === 'games' && GAME_SHELL(f);
    // R14: sin globales
    if (f !== 'src/main.js' && /(?:window|globalThis|self)\.Nexus\s*=[^=]/.test(src)) add('R14', f, 'window.Nexus');
    // R15 / R11 / R12: imports
    for (const spec of importsOf(raw)) {
        const to = rel(path.resolve(path.dirname(abs), spec));
        if (!spec.startsWith('.') || !(to.startsWith('src/') || to.startsWith('assets/')) || !fs.existsSync(path.join(ROOT, to))) add('R15', f, spec);
        if (/\/meta(-[a-z]+)?\.js$/.test(f) && f.startsWith('src/games/')) add('R11', f, spec);
        if (f === 'src/games/catalog.js' && !/\/meta(-[a-z]+)?\.js$/.test(to) && to !== 'src/core/namespace.js' && to !== 'src/games/registry.js') add('R12', f, `import estático de ${to}`);
        const tl = layerOfFile(to);
        if (layer !== 'app' && layer !== 'controllers' && tl === 'controllers') add(layer === 'core' ? 'R1' : layer === 'services' ? 'R2' : layer === 'model' ? 'R13' : 'R10', f, to);
        if (layer === 'games' && !shell && tl && !['games', 'core'].includes(tl) && !to.startsWith('assets/')) add('R10', f, to);
        if (layer === 'games' && !shell && tl === 'core' && to !== 'src/core/namespace.js') add('R10', f, to);
        if (layer === 'games' && !shell && to.startsWith('src/games/')) {
            const own = f.split('/')[2], other = to.split('/')[2];
            if (to.split('/').length > 3 && other !== own && other !== 'shared') add('R4', f, to);
        }
    }
    for (const spec of dynamicOf(raw)) if (layer !== 'games' || f !== 'src/games/catalog.js') add('R12', f, `import(${spec})`);
    if (/\/meta(-[a-z]+)?\.js$/.test(f) && f.startsWith('src/games/') && /\bNexus\b/.test(src)) add('R11', f, 'Nexus');
    if (layer === 'app') continue;
    const gameOf = layer === 'games' ? f.split('/')[2] : null;
    for (const m of src.matchAll(/Nexus\.([A-Za-z]+)(?:\.([A-Za-z0-9_]+))?/g)) {
        const target = layerOfRef(m[1]), sub = m[2] || '', what = `Nexus.${m[1]}${sub ? '.' + sub : ''}`;
        if (layer === 'core' && ['services', 'model', 'controllers', 'ui', 'games', 'app'].includes(target)) add('R1', f, what);
        if (layer === 'services' && ['model', 'controllers', 'ui', 'games', 'app'].includes(target)) add('R2', f, what);
        if (layer === 'model' && target !== 'core' && target !== 'model') add('R13', f, what);
        if (target === 'model' && /\.apply\b/.test(src.slice(m.index, m.index + 80).split(/[;\n]/)[0]) && !['controllers'].includes(layer)) add('R13', f, `${what}.apply`);
        if (layer === 'ui' && (target === 'app' || (target === 'games' && !['registry', 'collections'].includes(sub)))) add('R3', f, what);
        if (layer === 'games' && (target === 'app' || (target === 'games' && sub && !['shared', gameOf, undefined].includes(gameOwner.get(sub))))) add('R4', f, what);
        if (layer === 'games' && !shell && (['services', 'model', 'controllers'].includes(target) || ['bus', 'net', 'audio', 'storage', 'backend', 'schema'].includes(m[1]))) add('R10', f, what);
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
const per = (r) => now.filter((v) => v.startsWith(r + ' ')).length;
console.log(`   ${now.length} violaciones conocidas pendientes de la migración (${['R1', 'R2', 'R3', 'R4', 'R10'].map((r) => `${r} ${per(r)}`).join(' · ')})`);
console.log(bad ? `\nFALLOS: ${bad}` : '\nRESULT: OK'); process.exit(bad ? 1 : 0);
