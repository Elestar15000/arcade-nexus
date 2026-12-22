// Genera packages/domain/catalog.mjs: los juegos y los logros que define la web, como DATOS para el servidor.
// El servidor no ejecuta el código de los juegos, pero necesita saber qué juegos existen y qué logros hay (y su rareza:
// la XP que dan) para validar los comandos game.finish y achievements (fase 4).
//   node tools/build/web-catalog.mjs           escribe el archivo
//   node tools/build/web-catalog.mjs --check   falla si no está al día (CI)
// Importa los módulos de la web (src/main.js, hasta games/catalog.js) en Node con un navegador «de mentira» (no se pinta
// nada: sólo se registran las fichas de los juegos y los logros; el código de los juegos no se carga).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT = path.join(ROOT, 'packages/domain/catalog.mjs');

/** Un objeto que acepta cualquier cosa (propiedades, llamadas, new): hace de DOM, audio, canvas… */
const ANY = new Proxy(function () {}, {
    get(t, p) { if (p === Symbol.toPrimitive) return () => ''; if (p === 'then') return undefined; return ANY; },
    apply() { return ANY; }, construct() { return ANY; }
});

/** Módulos que importa src/main.js, en orden (hasta el catálogo de juegos: el arranque de la interfaz no hace falta). */
export function webModules() {
    const main = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
    const list = [...main.matchAll(/^import '([^']+)';$/gm)].map((m) => path.join(ROOT, 'src', m[1]));
    const end = list.findIndex((f) => f.endsWith(path.join('games', 'catalog.js')));
    if (end < 0) throw new Error('src/main.js no importa games/catalog.js');
    return list.slice(0, end + 1);
}

let loaded = null;
/** Carga la web (módulos ES) en Node con un navegador «de mentira» y devuelve su registro Nexus. */
export function loadWeb() {
    if (loaded) return loaded;
    const mem = {};
    const storage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
    const win = {
        document: new Proxy({}, { get: () => ANY }), navigator: { userAgent: 'node', language: 'es' },
        location: { href: 'http://local/', origin: 'http://local', hash: '', search: '', pathname: '/' },
        NEXUS_CONFIG: { APP_URL: '' },
        addEventListener() {}, removeEventListener() {}, setInterval: () => 0, clearInterval() {},
        requestAnimationFrame: () => 0, cancelAnimationFrame() {}, getComputedStyle: () => ANY,
        matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
        localStorage: storage, sessionStorage: storage, Image: function () { return ANY; }, HTMLElement: function () {},
        fetch: async () => { throw new Error('sin red'); }
    };
    win.window = globalThis; win.self = globalThis;
    for (const [k, v] of Object.entries(win)) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
    const quiet = console.log, warn = console.warn;
    console.log = () => {}; console.warn = () => {};
    loaded = (async () => {
        try {
            let N = null;
            for (const f of webModules()) { const m = await import(pathToFileURL(f).href); if (m.Nexus) N = m.Nexus; }
            return N || (await import(pathToFileURL(path.join(ROOT, 'src/core/namespace.js')).href)).Nexus;
        } finally { console.log = quiet; console.warn = warn; }
    })();
    return loaded;
}

export async function build() {
    const N = await loadWeb();
    const games = {};
    for (const g of N.games.registry.available().slice().sort((a, b) => (a.id < b.id ? -1 : 1))) {
        games[g.id] = { name: String(g.name || g.id), ...(Array.isArray(g.modes) && g.modes.length ? { modes: g.modes.map((m) => String(m.id || m)).filter(Boolean) } : {}) };
    }
    const achievements = {};
    for (const a of N.services.achievements.all().slice().sort((x, y) => (x.id < y.id ? -1 : 1))) {
        achievements[a.id] = { game: a.game, rarity: a.rarity, ...(a.window ? { window: { from: a.window.from, to: a.window.to } } : {}), ...(a.hidden ? { hidden: true } : {}) };
    }
    const line = (o) => JSON.stringify(o);
    return `/* NEXUS ARCADE · packages/domain/catalog.mjs  — GENERADO por  node tools/build/web-catalog.mjs  (no editar a mano)
   Juegos y logros que define la web, como datos para el servidor (fase 4): qué juegos existen y qué logros hay, con su
   rareza (la XP, los Rombos y los puntos que dan: achievements.mjs → RARITY) y su ventana si son de evento. */

/** id → { name, modes? } */
export const GAMES = {
${Object.entries(games).map(([id, g]) => `    ${line(id)}: ${line(g)}`).join(',\n')}
};

/** id → { game, rarity, window?, hidden? } */
export const ACHIEVEMENTS = {
${Object.entries(achievements).map(([id, a]) => `    ${line(id)}: ${line(a)}`).join(',\n')}
};
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const text = await build();
    if (process.argv.includes('--check')) {
        const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
        if (cur !== text) { console.error('FAIL packages/domain/catalog.mjs no está al día: ejecuta  node tools/build/web-catalog.mjs'); process.exit(1); }
        console.log('PASS packages/domain/catalog.mjs al día\n\nRESULT: OK');
    } else {
        fs.writeFileSync(OUT, text);
        const n = (re) => (text.match(re) || []).length;
        console.log(`packages/domain/catalog.mjs: ${n(/"name":/g)} juegos, ${n(/"rarity":/g)} logros`);
    }
}
