// Prueba de contrato: la API pública del Worker cumple packages/contracts/api.mjs.
//   node tests/contract_test.mjs
// Recorre cada ruta pública con una petición válida (y alguna inválida) contra un GitHub falso en memoria,
// y comprueba que todas las rutas públicas del Worker están descritas en el contrato.
import fs from 'node:fs';
import { installFakeGitHub } from '../tools/dev/memory-github.mjs';
import worker, { localAdmin, setSystem } from '../backend/worker.js';
import { readBackup } from '../tools/cosmetics/db.mjs';
import { API, ERROR, contractOf } from '../packages/contracts/api.mjs';
import { validate } from '../packages/contracts/schema.mjs';

installFakeGitHub();
setSystem({ now: () => Date.parse('2026-12-02T10:00:00Z') + (Date.now() % 1000) });   // reloj fijo: la ruleta de diciembre está abierta

const env = { GITHUB_TOKEN: 't', GITHUB_REPO: 'o/r', GITHUB_BRANCH: 'main', SESSION_SECRET: 'secreto-de-prueba', ALLOWED_ORIGIN: 'https://yo.github.io', ADMIN_USERS: 'Jefe' };
let bad = 0, ip = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const seen = new Set();

/** Llama a la ruta y valida petición y respuesta contra el contrato. */
async function hit(method, path, body, token, expect = 'ok') {
    const key = `${method} ${path.split('?')[0]}`, c = contractOf(method, path.split('?')[0]);
    if (!c) { ok(false, `${key}: no está en el contrato`); return {}; }
    seen.add(key);
    if (body && c.request && expect === 'ok') { const e = validate(c.request, body); ok(!e.length, `${key}: la petición de la prueba cumple el contrato ${e.join('; ')}`); }
    const headers = { 'Content-Type': 'application/json', Origin: 'https://yo.github.io', 'CF-Connecting-IP': '10.0.0.' + (++ip % 250) };
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await worker.fetch(new Request('https://api.test' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
    const json = await res.json().catch(() => null);
    if (expect === 'ok') {
        const e = res.status < 300 ? validate(c.response, json) : ['estado ' + res.status + ' ' + JSON.stringify(json)];
        ok(!e.length, `${key} → ${res.status} cumple el contrato ${e.slice(0, 3).join('; ')}`);
    } else {
        const e = validate(ERROR, json);
        ok(res.status === expect && !e.length, `${key} con datos no válidos → ${res.status} (${expect}) y error con forma { error } ${e.join('; ')}`);
    }
    return json || {};
}

// Catálogo en la base de datos (como tras el volcado desde el panel)
const B = readBackup();
await localAdmin(env, 'Jefe', '/api/admin/catalog', 'POST', { seed: true, catalog: { items: B.items, retired: B.retired }, svg: B.svg });

await hit('GET', '/api/health');
await hit('GET', '/api/status');
await hit('GET', '/api/cosmetics');
const reg = await hit('POST', '/api/register', { name: 'Contrato', password: 'secreta1', avatar: 'fa-fox', color: '#00b894' });
await hit('POST', '/api/register', { name: 'a b', password: 'secreta1' }, null, 400);
const t = reg.token;
await hit('POST', '/api/login', { name: 'contrato', password: 'secreta1' });
await hit('POST', '/api/login', { name: 'contrato', password: 'mal' }, null, 401);
await hit('GET', '/api/session', null, t);
await hit('GET', '/api/session', null, null, 401);
await hit('GET', '/api/notices', null, t);
await hit('POST', '/api/notices/ack', { ids: [] }, t);
await hit('PATCH', '/api/profile', { avatar: 'fa-panda' }, t);
const tk = await hit('POST', '/api/game/start', { game: 'snake' }, t);
await hit('POST', '/api/game/start', { game: 'no-existe' }, t, 400);
await hit('POST', '/api/game/finish', { ticket: tk.ticket, mode: 'classic', tz: 60, result: { won: false, endless: true, score: 120, time: 30 }, achievements: ['first_game'] }, t);
await hit('POST', '/api/game/finish', { ticket: 'x'.repeat(30), mode: 'classic', result: { score: 1, time: 1 } }, t, 400);
await hit('POST', '/api/achievements', { ids: ['games_10', 'no_existe'] }, t);
await hit('PUT', '/api/state', { settings: { 'audio.volume': 0.5 }, saves: {}, rewards: {} }, t);
await hit('POST', '/api/progress/reset', {}, t);
await hit('PUT', '/api/data', { data: reg.data }, t, 410);
await hit('GET', '/api/leaderboard');
await hit('POST', '/api/roulette/spin', { id: 'titulos-2026-12' }, t);
await hit('POST', '/api/roulette/spin', { id: 'no-existe' }, t, 404);
const rc = await hit('POST', '/api/recovery', { password: 'secreta1' }, t);
await hit('POST', '/api/recover', { name: 'Contrato', code: rc.recoveryCode, password: 'nueva123' });
const t2 = (await hit('POST', '/api/login', { name: 'contrato', password: 'nueva123' })).token;
const t3 = (await hit('POST', '/api/password', { current: 'nueva123', next: 'otra1234' }, t2)).token;
await hit('DELETE', '/api/account', { password: 'otra1234' }, t3);

// Cobertura: todas las rutas públicas del Worker están en el contrato, y no sobra ninguna
const src = fs.readFileSync(new URL('../backend/worker.js', import.meta.url), 'utf8');
const routes = new Set([...src.matchAll(/pathname === '(\/api\/[a-z/-]+)' && method === '([A-Z]+)'/g)]
    .map((m) => `${m[2]} ${m[1]}`).filter((k) => !k.includes('/api/admin/')));
const missing = [...routes].filter((k) => !API[k]);
ok(!missing.length, 'todas las rutas públicas del Worker están en el contrato ' + missing.join(', '));
const stale = Object.keys(API).filter((k) => !routes.has(k) && k !== 'GET /api/cosmetics');
ok(!stale.length, 'el contrato no describe rutas que ya no existen ' + stale.join(', '));
const untested = Object.keys(API).filter((k) => !seen.has(k));
ok(!untested.length, 'la prueba recorre todas las rutas del contrato ' + untested.join(', '));

setSystem();
console.log(bad ? `\nFALLOS: ${bad}` : '\nRESULT: OK'); process.exit(bad ? 1 : 0);
