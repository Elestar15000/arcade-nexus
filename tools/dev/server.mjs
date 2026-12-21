// Servidor de desarrollo: como Cloudflare Pages en producción, pero en local y con una base de datos en memoria:
//   · la web (estática) con las cabeceras de seguridad de _headers (CSP incluida);
//   · /app/* → el Edge DE VERDAD (packages/edge), que pasa los comandos al Core DE VERDAD (backend/worker.js)
//     por un «Service Binding» en memoria. El Core no tiene ninguna ruta propia aquí, igual que en producción.
//   node tools/dev/server.mjs [--port 8787] [--site _site] [--tests]
// Abre http://127.0.0.1:8787/. Con --site sirve el sitio construido (node tools/build/site.mjs) en vez del código.
//
// Sesiones aisladas (para las pruebas): todo lo que va a /sb/<id>/… usa una base de datos y una instancia del
// Core propias (el resto, la sesión «dev»): la web en /sb/<id>/ y sus comandos en /sb/<id>/app/*. Cada sesión empieza
// con el catálogo de cosméticos de respaldo de la web y los iconos de serie (avatars/catalog.json).
//   POST /sb/<id>/__dev/admin   { path, method?, body? }  acción de administración (como el panel de escritorio)
//   POST /sb/<id>/__dev/clock   { at: ms | 'AAAA-MM-DDTHH:MM' | null }  fija el reloj del Worker (null = el real)
// Las rutas /__dev/* sólo existen aquí: el Worker desplegado no las tiene.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { installMemoryGitHub } from './memory-github.mjs';
import { handleApp } from '../../packages/edge/index.mjs';
import { readBackup } from '../cosmetics/db.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const WORKER = pathToFileURL(path.join(ROOT, 'backend/worker.js')).href;
const ADMINS = 'Jefe,Admin';
const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
const PORT = Number(arg('port', process.env.PORT || 8787));
const QUIET = process.argv.includes('--quiet');
const SITE = path.resolve(ROOT, arg('site', '.'));          // raíz de lo estático (el código o _site)

// Cabeceras de seguridad de _headers (la parte «/*»). En local se permiten además los brokers MQTT de prueba (ws://127.0.0.1).
const SECURITY = (() => {
    const out = {};
    const file = fs.existsSync(path.join(SITE, '_headers')) ? path.join(SITE, '_headers') : path.join(ROOT, '_headers');
    let on = false;
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
        if (/^\S/.test(line)) { on = line.trim() === '/*'; continue; }
        const m = on && line.match(/^\s+([A-Za-z-]+):\s*(.+)$/);
        if (m) out[m[1]] = m[2].trim();
    }
    if (out['Content-Security-Policy']) out['Content-Security-Policy'] = out['Content-Security-Policy'].replace(/connect-src ([^;]+)/, 'connect-src $1 ws://127.0.0.1:* ws://localhost:*');
    // --tests: Playwright evalúa texto en la página para esperar condiciones (wait_for_function): se le permite eval
    // (sólo aquí; el sitio publicado no lo permite)
    if (process.argv.includes('--tests') && out['Content-Security-Policy']) out['Content-Security-Policy'] = out['Content-Security-Policy'].replace("script-src 'self'", "script-src 'self' 'unsafe-eval'");
    return out;
})();

installMemoryGitHub();
const backup = readBackup();
// Iconos de serie: la base de datos es su única fuente (como en producción tras volcarlos desde el panel)
const avatarsSeed = (() => {
    const ctx = { window: { Nexus: { data: {} } } }; ctx.Nexus = ctx.window.Nexus;
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'assets/avatars/manifest.js'), 'utf8'), ctx);
    const M = ctx.window.Nexus.data.avatars;
    return { default: M.default, collections: M.collections.filter((c) => c.id !== 'recompensas'),
        avatars: M.avatars.filter((a) => a.collection !== 'recompensas').map((a) => ({ id: a.id, collection: a.collection, name: a.name, tags: a.tags || [] })), retired: {} };
})();
const sandboxes = new Map();   // id -> Promise<{ mod, env, ip }>
let seq = 0;

function sandbox(id) {
    if (!sandboxes.has(id)) sandboxes.set(id, (async () => {
        // Una instancia del módulo por sesión (?sb=…): cachés, límites y reloj del Worker no se mezclan
        const mod = await import(WORKER + '?sb=' + encodeURIComponent(id));
        const env = { GITHUB_TOKEN: 'dev', GITHUB_REPO: 'dev/' + id, GITHUB_BRANCH: 'main', SESSION_SECRET: 'dev-secret-' + id, ALLOWED_ORIGIN: '*', ADMIN_USERS: ADMINS };
        await mod.localAdmin(env, 'dev', '/api/admin/catalog', 'POST', { seed: true, catalog: { items: backup.items, retired: backup.retired }, svg: backup.svg });
        await mod.localAdmin(env, 'dev', '/api/admin/avatars', 'POST', { seed: true, catalog: avatarsSeed });
        return { mod, env, ip: `10.${(++seq >> 8) & 255}.${seq & 255}.1` };
    })());
    return sandboxes.get(id);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
    '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.txt': 'text/plain; charset=utf-8' };

async function readBody(req) { const chunks = []; for await (const c of req) chunks.push(c); return Buffer.concat(chunks); }
const sendJson = (res, status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };

/** /app/* de una sesión: el Edge con el Core de esa sesión como Service Binding (en memoria). */
async function app(req, res, sb) {
    const { mod, env, ip } = await sandbox(sb);
    const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await readBody(req);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string' && !['host', 'connection', 'content-length'].includes(k)) headers.set(k, v);
    headers.set('CF-Connecting-IP', ip);
    const origin = `http://${req.headers.host}`;
    const CORE = { fetch: (r) => mod.default.fetch(r, env) };
    const r = await handleApp(new Request(origin + req.url, { method: req.method, headers, body }), { CORE }, { log: QUIET ? { error() {}, warn() {} } : console });
    const out = {};
    r.headers.forEach((v, k) => { if (k !== 'set-cookie') out[k] = v; });
    const cookies = typeof r.headers.getSetCookie === 'function' ? r.headers.getSetCookie() : [];
    if (cookies.length) out['set-cookie'] = cookies;
    res.writeHead(r.status, out);
    res.end(Buffer.from(await r.arrayBuffer()));
}

async function devAction(req, res, sb, action) {
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' }); return res.end(); }
    const { mod, env } = await sandbox(sb);
    let b = {}; try { b = JSON.parse((await readBody(req)).toString('utf8') || '{}'); } catch (e) { return sendJson(res, 400, { error: 'JSON no válido.' }); }
    if (action === 'admin') {
        try {
            const url = new URL('http://dev.local' + String(b.path || ''));
            const [status, obj] = await mod.localAdmin(env, 'Jefe', url.pathname, String(b.method || 'POST').toUpperCase(), b.body || {}, url);
            return sendJson(res, status, obj);
        } catch (e) { return sendJson(res, e.status || 500, { error: e.message }); }
    }
    if (action === 'clock') {
        if (b.at === null || b.at === undefined) mod.setSystem();
        else { const base = typeof b.at === 'number' ? b.at : Date.parse(b.at), start = Date.now(); mod.setSystem({ now: () => base + (Date.now() - start) }); }
        return sendJson(res, 200, { ok: true });
    }
    return sendJson(res, 404, { error: 'Acción de desarrollo desconocida.' });
}

function serveStatic(req, res, urlPath) {
    let rel = decodeURIComponent(urlPath.split('?')[0]);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.join(SITE, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(SITE) || /[/\\]\.(git|github)[/\\]/.test(file)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('No encontrado'); }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...SECURITY });
        res.end(data);
    });
}

const server = http.createServer(async (req, res) => {
    try {
        const u = new URL(req.url, 'http://dev.local');
        let sb = 'dev', p = u.pathname;
        const m = p.match(/^\/sb\/([A-Za-z0-9_-]{1,64})(\/.*)$/);
        if (m) { sb = m[1]; p = m[2]; }
        if (p.startsWith('/app/')) return await app(req, res, sb);
        const d = p.match(/^\/__dev\/(admin|clock)$/);
        if (d) return await devAction(req, res, sb, d[1]);
        if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
        return serveStatic(req, res, p);
    } catch (e) {
        if (!QUIET) console.error(e);
        if (!res.headersSent) sendJson(res, 500, { error: 'Error del servidor de desarrollo: ' + e.message });
        else res.end();
    }
});
server.listen(PORT, '127.0.0.1', () => {
    const { port } = server.address();
    console.log(`READY http://127.0.0.1:${port}`);
    if (!QUIET) console.log('Nexus Arcade (desarrollo): abre la dirección de arriba. Cuentas administradoras: ' + ADMINS + '. Ctrl+C para salir.');
});
