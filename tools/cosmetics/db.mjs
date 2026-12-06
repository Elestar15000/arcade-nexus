// Cosméticos en la base de datos (repo de datos, carpeta cosmetics/):
//   cosmetics/catalog.json      todos los cosméticos (ficha: tipo, nombre, precio, estilo…) y los retirados
//   cosmetics/svg/<id>.svg      dibujo de cada prenda y cúpula de Nexito
//
// Uso (desde la carpeta de la web):
//   node tools/cosmetics/db.mjs pull <repo de datos>   → copia de respaldo de la web (assets/cosmetics/catalog.js)
//                                                         y bloque de respaldo del Worker, desde la base de datos
//   node tools/cosmetics/db.mjs push <repo de datos>   → escribe en la base de datos la copia de la web
//                                                         (sólo para el primer volcado; luego usa el panel)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const BACKUP = path.join(ROOT, 'assets/cosmetics/catalog.js');

/** Copia de respaldo de la web → { v, updatedAt, items, retired, svg }. */
export function readBackup(file = BACKUP) {
    const ctx = { window: {} };
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), ctx);
    return ctx.window.NEXUS_COSMETICS;
}

/** Texto de la copia de respaldo. */
export function backupText(bundle) {
    return `/* ============================================================
   NEXUS ARCADE · assets/cosmetics/catalog.js — COPIA DE RESPALDO
   La fuente de los cosméticos es la BASE DE DATOS (repo de datos:
   cosmetics/catalog.json + cosmetics/svg/*.svg), que el Worker sirve
   en GET /api/cosmetics. La web sólo usa esta copia sin servidor o
   hasta que llega la de la base de datos.
   Se regenera con: node tools/cosmetics/db.mjs pull <repo de datos>
   ============================================================ */
window.NEXUS_COSMETICS = ${JSON.stringify(bundle)};
`;
}

/** Lee la carpeta cosmetics/ de un repo de datos → bundle. */
export function readDb(dataRepo) {
    const dir = path.join(dataRepo, 'cosmetics');
    const cat = JSON.parse(fs.readFileSync(path.join(dir, 'catalog.json'), 'utf8'));
    const svg = {};
    for (const it of cat.items) {
        const f = path.join(dir, 'svg', `${it.id}.svg`);
        if (fs.existsSync(f)) svg[it.id] = fs.readFileSync(f, 'utf8');
    }
    return { v: 2, updatedAt: cat.updatedAt || 0, items: cat.items, retired: cat.retired || {}, svg };
}

/** Escribe un bundle como archivos de la base de datos (catalog.json y svg/). */
export function writeDb(dataRepo, bundle, by = 'web') {
    const dir = path.join(dataRepo, 'cosmetics');
    fs.mkdirSync(path.join(dir, 'svg'), { recursive: true });
    const items = bundle.items.map((it) => (bundle.svg[it.id] ? { ...it, svg: `svg/${it.id}.svg` } : it));
    const catalog = { v: 2, updatedAt: Date.now(), by, items, retired: bundle.retired || {} };
    fs.writeFileSync(path.join(dir, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
    for (const [id, text] of Object.entries(bundle.svg)) fs.writeFileSync(path.join(dir, 'svg', `${id}.svg`), text);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
    const [cmd, repo] = process.argv.slice(2);
    if (!['pull', 'push'].includes(cmd) || !repo) { console.error('Uso: node tools/cosmetics/db.mjs pull|push <carpeta del repo de datos>'); process.exit(1); }
    if (cmd === 'pull') {
        const b = readDb(path.resolve(repo));
        fs.mkdirSync(path.dirname(BACKUP), { recursive: true });
        fs.writeFileSync(BACKUP, backupText(b));
        console.log(`Copia de respaldo actualizada: ${b.items.length} cosméticos, ${Object.keys(b.svg).length} SVG.`);
        const { execFileSync } = await import('node:child_process');
        execFileSync(process.execPath, [path.join(ROOT, 'tools/cosmetics/sync.mjs')], { stdio: 'inherit' });
    } else {
        const b = readBackup();
        writeDb(path.resolve(repo), b);
        console.log(`Base de datos: ${b.items.length} cosméticos y ${Object.keys(b.svg).length} SVG escritos en ${path.join(repo, 'cosmetics')}. Haz commit y push.`);
    }
}
