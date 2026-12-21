// Genera packages/domain/catalog.mjs: los juegos y los logros que define la web, como DATOS para el servidor.
// El servidor no ejecuta el código de los juegos, pero necesita saber qué juegos existen y qué logros hay (y su rareza:
// la XP que dan) para validar los comandos game.finish y achievements (fase 4).
//   node tools/build/web-catalog.mjs           escribe el archivo
//   node tools/build/web-catalog.mjs --check   falla si no está al día (CI)
// Carga los <script> de index.html en una caja de arena de Node con un navegador «de mentira» (no se pinta nada:
// sólo se registran juegos y logros).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT = path.join(ROOT, 'packages/domain/catalog.mjs');

/** Un objeto que acepta cualquier cosa (propiedades, llamadas, new): hace de DOM, audio, canvas… */
const ANY = new Proxy(function () {}, {
    get(t, p) { if (p === Symbol.toPrimitive) return () => ''; if (p === 'then') return undefined; return ANY; },
    apply() { return ANY; }, construct() { return ANY; }
});

export function loadWeb() {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const files = [...html.matchAll(/<script src="((?:src|assets)\/[^"?]+\.js)"><\/script>/g)].map((m) => m[1])
        .filter((f) => f !== 'src/app.js');                     // el arranque de la interfaz no hace falta
    const mem = {};
    const storage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
    const win = {
        document: new Proxy({}, { get: () => ANY }), navigator: { userAgent: 'node', language: 'es' },
        location: { href: 'http://local/', origin: 'http://local', hash: '', search: '', pathname: '/' },
        NEXUS_CONFIG: { APP_URL: '' },
        addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {},
        requestAnimationFrame: () => 0, cancelAnimationFrame() {}, getComputedStyle: () => ANY,
        matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
        localStorage: storage, sessionStorage: storage, Image: function () { return ANY; }, Event: function () {}, CustomEvent: function () {},
        HTMLElement: function () {}, fetch: async () => { throw new Error('sin red'); }, crypto: globalThis.crypto, performance: globalThis.performance,
        console: { log() {}, info() {}, warn() {}, error() {} }
    };
    for (const k of ['Math', 'Date', 'JSON', 'Promise', 'Map', 'Set', 'WeakMap', 'URL', 'TextEncoder', 'TextDecoder', 'Intl', 'Array', 'Object', 'Number', 'String',
        'RegExp', 'Error', 'Symbol', 'parseInt', 'parseFloat', 'isNaN', 'isFinite', 'Uint8Array', 'Uint16Array', 'Uint32Array', 'Int8Array', 'Int16Array', 'Int32Array',
        'Float32Array', 'Float64Array', 'ArrayBuffer', 'DataView', 'Proxy', 'Reflect', 'encodeURIComponent', 'decodeURIComponent', 'btoa', 'atob', 'structuredClone']) win[k] = globalThis[k];
    win.window = win; win.self = win; win.globalThis = win;
    const ctx = vm.createContext(win);
    for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
    return ctx.Nexus;
}

export function build() {
    const N = loadWeb();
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
    const text = build();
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
