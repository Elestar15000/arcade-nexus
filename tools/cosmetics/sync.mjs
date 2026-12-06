// Bloque de RESPALDO del Worker (id → tipo y precio, los que se ganan jugando, retirados y ruleta),
// sacado de la copia de respaldo de la web (assets/cosmetics/catalog.js). El Worker usa la base de datos
// (cosmetics/catalog.json); este bloque sólo cuenta si el repo de datos aún no tiene catálogo.
// Además comprueba que los premios que da el código (logros, rangos, rachas…) existen y se marcan «earn».
//   node tools/cosmetics/sync.mjs          → reescribe el bloque @cosmetics del Worker
//   node tools/cosmetics/sync.mjs --check  → sólo comprueba que está al día (sale con 1 si no)
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readBackup } from './db.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/** Ids que el código entrega como premio y que deben estar en el catálogo marcados como «earn». */
export function prizeIds() {
    const src = read('src/services/rewards.js');
    const R = vm.runInNewContext('(' + src.match(/const RANK_REWARDS = (\{[\s\S]*?\});/)[1] + ')');
    const ids = new Set(Object.values(R).flat());
    const text = [read('src/services/achievements.js'), read('src/services/pet.js'), src].join('\n');
    for (const m of text.matchAll(/'((?:fr|bn|nx|t)-[a-z0-9-]+|av:rw-[a-z0-9-]+)'/g)) ids.add(m[1]);
    return ids;
}

export function build() {
    const b = readBackup();
    const catalog = {}, earn = [];
    for (const c of b.items) { catalog[c.id] = [c.kind, c.price || 0]; if (c.earn || (!c.price && c.roulette)) earn.push(c.id); }
    const src = read('src/services/rewards.js');
    return `// @cosmetics-begin
const COSMETICS = ${JSON.stringify(catalog)};
const EARNABLE = new Set(${JSON.stringify(earn.sort())});
const RETIRED_COSMETICS = ${JSON.stringify(b.retired || {})};
const ROULETTE_TITLES = ${JSON.stringify(b.items.filter((c) => c.roulette).map((c) => c.id))};
const DAILY_ROMBOS = ${Number((src.match(/const DAILY_CAP = (\d+)/) || [])[1]) || 3000};
// @cosmetics-end`;
}

/** Premios del código que no están en el catálogo o no se marcan como «earn». */
export function problems() {
    const b = readBackup(), by = new Map(b.items.map((c) => [c.id, c])), out = [];
    for (const id of prizeIds()) {
        if (b.retired && b.retired[id] !== undefined) continue;
        const c = by.get(id);
        if (!c) out.push(`${id}: el código lo da como premio pero no está en el catálogo`);
        else if (!c.earn && !c.roulette && c.price) out.push(`${id}: es un premio, márcalo como «earn» (se gana jugando)`);
    }
    return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const file = path.join(ROOT, 'backend/worker.js');
    const text = fs.readFileSync(file, 'utf8'), block = build();
    const cur = (text.match(/\/\/ @cosmetics-begin[\s\S]*?\/\/ @cosmetics-end/) || [''])[0];
    for (const p of problems()) console.warn('⚠ ' + p);
    if (process.argv.includes('--check')) {
        if (cur !== block) { console.error('El catálogo del Worker no está al día: node tools/cosmetics/sync.mjs'); process.exit(1); }
        console.log('Catálogo del Worker al día'); process.exit(0);
    }
    if (!cur) { console.error('Falta el bloque // @cosmetics-begin … // @cosmetics-end en backend/worker.js'); process.exit(1); }
    fs.writeFileSync(file, text.replace(cur, block));
    console.log(`Worker actualizado: ${Object.keys(JSON.parse(block.match(/COSMETICS = (\{.*\});/)[1])).length} cosméticos`);
}
