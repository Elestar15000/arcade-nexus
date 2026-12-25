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

/** Datos de cada partida (event.extra) y acumulados (stats.extra) que usa el código de cada juego: los ofrece el editor
 *  de logros del panel. Se buscan en los archivos de la carpeta del juego (heurística: el panel deja escribir otros). */
function extraKeys() {
    const cat = fs.readFileSync(path.join(ROOT, 'src/games/catalog.js'), 'utf8');
    const dirs = {};
    for (const m of cat.matchAll(/^import \* as (\w+) from '\.\/([\w-]+)\/[\w-]+\.js';$/gm)) dirs[m[1]] = m[2];
    const scan = (dir) => {
        const ev = new Set(), st = new Set(), d = path.join(ROOT, 'src/games', dir);
        for (const f of fs.readdirSync(d).filter((x) => x.endsWith('.js'))) {
            const s = fs.readFileSync(path.join(d, f), 'utf8');
            for (const m of s.matchAll(/\b(?:e|ev|event|c\.event)\.extra\.(\w+)/g)) ev.add(m[1]);
            for (const m of s.matchAll(/extra:\s*\{([^{}]*)\}/g)) for (const k of m[1].matchAll(/(?:^|,)\s*(\w+)\s*(?::|,|$)/g)) ev.add(k[1]);
            for (const m of s.matchAll(/\)\.extra\.(\w+)|gs\.extra\.(\w+)|\bex\.(\w+)\s*=/g)) st.add(m[1] || m[2] || m[3]);
        }
        return { ev: [...ev].sort(), st: [...st].sort() };
    };
    const byDir = {};
    for (const dir of new Set(Object.values(dirs))) byDir[dir] = scan(dir);
    return byDir;
}

export async function build() {
    const N = await loadWeb();
    const keys = extraKeys();
    const dirOf = (g) => { for (const [dir] of Object.entries(keys)) if (fs.existsSync(path.join(ROOT, 'src/games', dir, 'meta.js')) && fs.readFileSync(path.join(ROOT, 'src/games', dir, 'meta.js'), 'utf8').includes(`id: '${g}'`)) return dir;
        for (const [dir] of Object.entries(keys)) { const f = path.join(ROOT, 'src/games', dir); if (fs.readdirSync(f).some((x) => /^meta.*\.js$/.test(x) && fs.readFileSync(path.join(f, x), 'utf8').includes(`id: '${g}'`))) return dir; }
        return null; };
    const C = N.games.collections;
    // El emoji de la ficha (en Node el registro lo cambia por un icono): se lee del archivo meta del juego
    const emojiOf = (dir, id) => {
        if (!dir) return '🎮';
        const d = path.join(ROOT, 'src/games', dir);
        for (const f of fs.readdirSync(d).filter((x) => /^meta.*\.js$/.test(x))) {
            const t = fs.readFileSync(path.join(d, f), 'utf8'), i = t.indexOf(`id: '${id}'`);
            if (i < 0) continue;
            const m = t.slice(i, i + 600).match(/emoji: '([^']+)'/);
            if (m) return m[1];
        }
        return '🎮';
    };
    const games = {};
    for (const g of N.games.registry.available().slice().sort((a, b) => (a.id < b.id ? -1 : 1))) {
        const modes = Array.isArray(g.modes) && g.modes.length ? g.modes : [];
        const dir = dirOf(g.id), k = dir ? keys[dir] : { ev: [], st: [] };
        games[g.id] = { name: String(g.name || g.id), ...(modes.length ? { modes: modes.map((m) => String(m.id || m)).filter(Boolean) } : {}),
            emoji: emojiOf(dir, g.id), col: C && C.of(g.id) ? C.of(g.id).id || '' : '', ...(modes.length ? { modeNames: Object.fromEntries(modes.map((m) => [String(m.id || m), String(m.label || m.id || m)])) } : {}),
            ...(k.ev.length ? { extra: k.ev } : {}), ...(k.st.length ? { statExtra: k.st } : {}) };
    }
    const collections = C ? C.list.map((c) => ({ id: c.id, name: c.name, emoji: c.emoji })) : [];
    const achievements = {};
    const A = N.services.achievements;
    for (const a of A.all().slice().sort((x, y) => (x.id < y.id ? -1 : 1))) {
        const l = A.ladderOf ? A.ladderOf(a.id) : null;
        achievements[a.id] = { game: a.game, rarity: a.rarity, ...(a.window ? { window: { from: a.window.from, to: a.window.to, ...(a.window.event ? { event: a.window.event } : {}) } } : {}), ...(a.hidden ? { hidden: true } : {}),
            name: String(a.name || a.id), desc: String(a.desc || ''), icon: String(a.icon || '🏅'), ...(a.hint ? { hint: String(a.hint) } : {}), ...(a.reward ? { reward: a.reward } : {}),
            ...(a.meta ? { meta: true } : {}), ...(a.progress ? { counter: true } : {}), ...(l ? { ladder: l.ladder.name } : {}) };
    }
    const line = (o) => JSON.stringify(o);
    return `/* NEXUS ARCADE · packages/domain/catalog.mjs  — GENERADO por  node tools/build/web-catalog.mjs  (no editar a mano)
   Juegos y logros que define la web, como datos para el servidor (fase 4): qué juegos existen y qué logros hay, con su
   rareza (la XP, los Rombos y los puntos que dan: achievements.mjs → RARITY) y su ventana si son de evento. También lo
   que necesita el editor de logros del panel: nombre, icono y modos de cada juego, sus datos de partida (extra) y las
   colecciones; y el texto de cada logro del código (para volcarlos a la base de datos y editarlos). */

/** id → { name, modes?, emoji, col, modeNames?, extra? (datos de una partida), statExtra? (acumulados) } */
export const GAMES = {
${Object.entries(games).map(([id, g]) => `    ${line(id)}: ${line(g)}`).join(',\n')}
};

/** Colecciones de juegos: [{ id, name, emoji }] */
export const COLLECTIONS = ${line(collections)};

/** id → { game, rarity, window?, hidden?, name, desc, icon, hint?, reward?, meta?, counter?, ladder? } */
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
        console.log(`packages/domain/catalog.mjs: ${n(/"emoji":/g)} juegos, ${n(/"rarity":/g)} logros`);
    }
}
