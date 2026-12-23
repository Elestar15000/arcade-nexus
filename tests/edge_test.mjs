// El Edge (packages/edge) con el Core de verdad detrás (backend/worker.js sobre el GitHub en memoria), como en
// producción: Pages Functions → Service Binding → Core.   node tests/edge_test.mjs
import { handleApp, parseCookies } from '../packages/edge/index.mjs';
import { APP } from '../packages/contracts/app.mjs';
import { validate } from '../packages/contracts/schema.mjs';
import worker, { setSystem } from '../backend/worker.js';
import { installFakeGitHub } from '../tools/dev/memory-github.mjs';

const gh = installFakeGitHub();
const pdoc = (lname, f) => gh.readJson(`players/${gh.readJson(`indexes/names/${lname.slice(0, 2)}/${lname}.json`).id}/${f}.json`);
let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const coreEnv = { GITHUB_TOKEN: 't', GITHUB_REPO: 'o/r', GITHUB_BRANCH: 'main', SESSION_SECRET: 'secreto-de-prueba', ALLOWED_ORIGIN: '', ADMIN_USERS: 'Jefe' };
let coreCalls = [];
const CORE = { fetch: (r) => { coreCalls.push(new URL(r.url).pathname); return worker.fetch(r, coreEnv); } };
const SITE = 'https://arcade.pages.dev';
const quiet = { error() {}, warn() {} };

/** Navegador mínimo: guarda las cookies que pone el Edge y las manda; recuerda el token anti-CSRF de las respuestas. */
function browser(env = { CORE }, opts = {}) {
    const jar = {};
    let csrf = '';
    let ipn = Math.floor(Math.random() * 200);
    return {
        jar,
        get csrf() { return csrf; },
        async call(method, path, body, { origin = SITE, headers = {}, sendCsrf = true, ip } = {}) {
            // Lo que manda un navegador al pedir algo a su propio sitio (headers puede quitarlo con null)
            const h = new Headers({ 'Content-Type': 'application/json', 'CF-Connecting-IP': ip || `10.0.${ipn}.${Math.floor(Math.random() * 250)}`, 'Sec-Fetch-Site': 'same-origin' });
            for (const [k, v] of Object.entries(headers)) { if (v === null) h.delete(k); else h.set(k, v); }
            if (origin) h.set('Origin', origin);
            if (sendCsrf && csrf) h.set('X-CSRF-Token', csrf);
            const c = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
            if (c) h.set('Cookie', c);
            const res = await handleApp(new Request(SITE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), env, { log: quiet, ...opts });
            const t = res.headers.get('X-CSRF-Token'); if (t) csrf = t;
            const set = res.headers.getSetCookie();
            for (const line of set) { const [kv] = line.split(';'); const [k, v] = kv.split('='); if (/Max-Age=0/.test(line)) delete jar[k]; else jar[k] = v; }
            const text = await res.text();
            let json = null; try { json = JSON.parse(text); } catch (e) { /* binario */ }
            return { status: res.status, json, text, set, headers: res.headers };
        }
    };
}
const valid = (key, json) => validate(APP[key].response, json).length === 0;

// ── Fuera del navegador (curl, scripts): nada salvo iniciar la sesión de navegador ──
{
    const C = browser();
    const curl = { origin: null, headers: { 'Sec-Fetch-Site': null } };
    let x = await C.call('GET', '/app/leaderboard', undefined, curl);
    ok(x.status === 403 && x.json.code === 'origin', 'curl a /app/leaderboard (sin sesión de navegador) → 403');
    x = await C.call('POST', '/app/login', { name: 'x', password: 'y' }, curl);
    ok(x.status === 403 && x.json.code === 'origin', 'curl a /app/login → 403');
    x = await C.call('GET', '/app/session', undefined, curl);
    ok(x.status === 403, 'curl a /app/session → 403');
    x = await C.call('GET', '/app/csrf', undefined, curl);
    ok(x.status === 200 && C.jar.nx_csrf, 'GET /app/csrf inicia la sesión de navegador (cookie nx_csrf)');
    x = await C.call('GET', '/app/leaderboard', undefined, curl);
    ok(x.status === 200, 'un navegador sin Sec-Fetch-Site (antiguo) con la cookie de /app/csrf sí entra');
}

// ── Cookies y CSRF ──
const A = browser();
let r = await A.call('GET', '/app/health', undefined, { origin: null });
ok(r.status === 200 && r.json.ok && A.csrf.length === 48, 'GET de la propia web (sin Origin) responde y entrega el token anti-CSRF en X-CSRF-Token');
const csrfCookie = r.set.find((c) => c.startsWith('nx_csrf='));
ok(csrfCookie && /HttpOnly/.test(csrfCookie) && /SameSite=Strict/.test(csrfCookie) && /Secure/.test(csrfCookie) && /Path=\/app/.test(csrfCookie), 'cookie nx_csrf: HttpOnly; Secure; SameSite=Strict; Path=/app');
ok(r.headers.get('Cache-Control') === 'no-store' && r.headers.get('X-Content-Type-Options') === 'nosniff', 'respuestas sin caché y con nosniff');

const reg = { name: 'Ana_01', password: 'secreta1', avatar: 'nx-nexo', color: '#00b894' };
coreCalls = [];
r = await A.call('POST', '/app/register', reg, { origin: null });
ok(r.status === 403 && r.json.code === 'origin', 'POST sin Origin (curl, scripts) → 403 origin');
r = await A.call('POST', '/app/register', reg, { origin: 'https://malo.example' });
ok(r.status === 403 && r.json.code === 'origin', 'POST desde otro origen → 403 origin');
r = await A.call('GET', '/app/session', undefined, { origin: null, headers: { 'Sec-Fetch-Site': 'cross-site' } });
ok(r.status === 403 && r.json.code === 'origin', 'GET pedido desde otro sitio (Sec-Fetch-Site: cross-site) → 403');
r = await A.call('POST', '/app/register', reg, { sendCsrf: false });
ok(r.status === 403 && r.json.code === 'csrf', 'POST sin el token anti-CSRF → 403 csrf');
r = await A.call('POST', '/app/register', reg, { headers: { 'X-CSRF-Token': 'f'.repeat(48) }, sendCsrf: false });
ok(r.status === 403 && r.json.code === 'csrf', 'token anti-CSRF que no coincide con la cookie → 403 csrf');
ok(coreCalls.length === 0, 'nada de eso llega al Core');

// ── Registro: la sesión va a la cookie, nunca al cuerpo ──
r = await A.call('POST', '/app/register', { ...reg, admin: true, tokenVersion: 99, hash: 'x' });
ok(r.status === 201 && r.json.user.name === 'Ana_01' && !('token' in r.json) && valid('POST /app/register', r.json), 'registro: respuesta del contrato público, sin token');
const sess = r.set.find((c) => c.startsWith('nx_session='));
ok(sess && /HttpOnly/.test(sess) && /SameSite=Strict/.test(sess) && /Secure/.test(sess) && /Max-Age=2592000/.test(sess), 'cookie nx_session: HttpOnly; Secure; SameSite=Strict; 30 días');
const acc = pdoc('ana_01', 'account');
ok(acc.tokenVersion === 1 && !acc.admin && acc.hash !== 'x', 'los campos que el contrato no declara se descartan (admin, tokenVersion, hash)');
r = await A.call('GET', '/app/session');
ok(r.status === 200 && r.json.user.name === 'Ana_01' && !('token' in r.json) && valid('GET /app/session', r.json), 'GET /app/session con la cookie');
ok(!/"token"/.test(r.text), 'ninguna respuesta lleva el token');

// ── Comandos: sólo los del contrato ──
coreCalls = [];
for (const [m, p] of [['GET', '/app/admin/overview'], ['POST', '/app/admin/rewards'], ['GET', '/app/../api/session'], ['GET', '/app/nada'], ['PUT', '/app/login']]) {
    r = await A.call(m, p, m === 'GET' ? undefined : {});
    ok((r.status === 404 || r.status === 405) && r.json.code === 'unknown_command', `${m} ${p} → ${r.status} unknown_command`);
}
ok(coreCalls.length === 0, 'las rutas que no están en el contrato no llegan al Core (tampoco las de administración)');
r = await A.call('POST', '/app/register', { name: 'a b', password: 'x' });
ok(r.status === 400 && r.json.code === 'bad_command' && coreCalls.length === 0, 'un comando que no cumple su esquema → 400 bad_command sin llamar al Core');
r = await A.call('PUT', '/app/state', { settings: { tema: 'neon' }, xp: { level: 99, xp: 1, total: 1e6 }, stats: { snake: { bestScore: 1e9 } }, user: { admin: true } });
ok(r.status === 200 && valid('PUT /app/state', r.json) && pdoc('ana_01', 'settings').tema === 'neon' && pdoc('ana_01', 'progress').xp.total === 0,
    'guardar el estado con la cookie: XP y estadísticas que no declara el comando se descartan (sólo los calcula el servidor)');
r = await A.call('PUT', '/app/data', { data: { xp: { level: 99 } } });
ok(r.status === 410 && r.json.code === 'outdated', 'PUT /app/data (web antigua) → 410 outdated: «recarga la página»');
r = await A.call('PUT', '/app/state', 'x'.repeat(10));
ok(r.status === 400 && r.json.code === 'bad_command', 'cuerpo que no es un objeto → 400');
r = await A.call('PUT', '/app/state', { saves: { big: 'x'.repeat(320 * 1024) } });
ok(r.status === 413 && r.json.code === 'too_large', 'cuerpo demasiado grande → 413 too_large');

// ── Sin sesión ──
const B = browser();
await B.call('GET', '/app/csrf');
r = await B.call('GET', '/app/session');
ok(r.status === 401 && r.json.code === 'unauthorized', 'sin cookie de sesión → 401 unauthorized (sin llamar al Core)');
B.jar.nx_session = 'falsa.firma';
r = await B.call('GET', '/app/session');
ok(r.status === 401 && r.json.code === 'unauthorized' && !B.jar.nx_session, 'cookie de sesión no válida → 401 y el Edge la borra');
r = await B.call('POST', '/app/login', { name: 'ana_01', password: 'mala' });
ok(r.status === 401 && r.json.code === 'unauthorized' && r.json.error === 'Contraseña incorrecta.', 'login erróneo: código público y el mensaje para el jugador');
r = await B.call('POST', '/app/login', { name: 'ana_01', password: 'secreta1' });
ok(r.status === 200 && B.jar.nx_session && !('token' in r.json) && valid('POST /app/login', r.json), 'login correcto: cookie y sin token en el cuerpo');

// ── Contraseña nueva: la cookie se renueva ──
const before = B.jar.nx_session;
r = await B.call('POST', '/app/password', { current: 'secreta1', next: 'nueva-clave' });
ok(r.status === 200 && r.json.ok === true && Object.keys(r.json).length === 1 && B.jar.nx_session && B.jar.nx_session !== before, 'cambiar la contraseña: { ok } y cookie renovada');
r = await A.call('GET', '/app/session');
ok(r.status === 401 && !A.jar.nx_session, 'la sesión del otro navegador queda cerrada (versión de token)');

// ── Rotación: una sesión de más de un día recibe cookie nueva al consultarla ──
const t0 = B.jar.nx_session;
setSystem({ now: () => Date.now() + 2 * 24 * 3600e3 });
r = await B.call('GET', '/app/session');
ok(r.status === 200 && B.jar.nx_session && B.jar.nx_session !== t0 && !('token' in r.json), 'sesión de más de un día: token rotado (sólo en la cookie)');
const t1 = B.jar.nx_session;
r = await B.call('GET', '/app/session');
ok(B.jar.nx_session === t1, 'recién rotada: no se vuelve a rotar');
setSystem();

// ── Cerrar sesión ──
r = await B.call('POST', '/app/logout', {});
ok(r.status === 200 && r.json.ok && !B.jar.nx_session && r.set.some((c) => /^nx_session=;.*Max-Age=0/.test(c)), 'logout borra la cookie de sesión');
r = await B.call('POST', '/app/logout', {}, { origin: 'https://malo.example' });
ok(r.status === 403, 'logout desde otro origen → 403 (nadie puede cerrarte la sesión desde fuera)');

// ── Turnstile ──
{
    let asked = null, answer = false;
    const fakeFetch = async (u, init) => { asked = { u, secret: init.body.get('secret'), response: init.body.get('response') }; return new Response(JSON.stringify({ success: answer })); };
    const T = browser({ CORE, TURNSTILE_SECRET: 'secreto-ts' }, { fetch: fakeFetch });
    await T.call('GET', '/app/csrf');
    r = await T.call('POST', '/app/login', { name: 'ana_01', password: 'nueva-clave' });
    ok(r.status === 403 && r.json.code === 'turnstile' && asked === null, 'con Turnstile configurado, sin su token → 403 turnstile');
    r = await T.call('POST', '/app/login', { name: 'ana_01', password: 'nueva-clave', turnstile: 'tok-malo' });
    ok(r.status === 403 && r.json.code === 'turnstile' && asked.secret === 'secreto-ts' && asked.response === 'tok-malo' && /siteverify/.test(asked.u), 'token de Turnstile rechazado por Cloudflare → 403');
    answer = true;
    r = await T.call('POST', '/app/login', { name: 'ana_01', password: 'nueva-clave', turnstile: 'tok-bueno' });
    ok(r.status === 200 && T.jar.nx_session, 'token de Turnstile válido → entra');
    r = await T.call('GET', '/app/leaderboard');
    ok(r.status === 200, 'los comandos sin Turnstile no lo piden');
}

// ── Errores opacos ──
{
    const broken = { fetch: async () => new Response(JSON.stringify({ error: 'GitHub 502 en backend/worker.js: at gh (worker.js:160)', stack: 'Error\n at x' }), { status: 502 }) };
    const E = browser({ CORE: broken });
    const logs = [];
    r = await E.call('GET', '/app/leaderboard', undefined, { origin: null });
    ok(r.status === 503 && r.json.code === 'unavailable' && !/github|worker|stack/i.test(r.text), 'un 5xx del Core sale como 503 unavailable, sin detalle interno');
    const thrower = { fetch: async () => { throw new Error('fallo interno en el binding'); } };
    const F = browser({ CORE: thrower }, { log: { error: (...a) => logs.push(a.join(' ')), warn() {} } });
    r = await F.call('GET', '/app/status');
    ok(r.status === 503 && r.json.code === 'unavailable' && !/binding/.test(r.text) && logs.some((l) => /binding/.test(l)), 'una excepción: respuesta opaca y detalle sólo en el log');
    const leaky = { fetch: async () => new Response(JSON.stringify({ error: 'Fallo en tools/dev/server.mjs', code: 'interno_x' }), { status: 400 }) };
    const G = browser({ CORE: leaky });
    r = await G.call('GET', '/app/status');
    ok(r.status === 400 && r.json.code === 'bad_request' && !/server\.mjs|interno/.test(r.text), 'código no público y mensaje con nombres internos → código y mensaje genéricos');
    const susp = { fetch: async () => new Response(JSON.stringify({ error: 'Cuenta suspendida.', code: 'suspended', reason: 'Trampas', until: 5, secreto: 1 }), { status: 403 }) };
    r = await browser({ CORE: susp }).call('GET', '/app/status');
    ok(r.json.code === 'suspended' && r.json.reason === 'Trampas' && r.json.until === 5 && !('secreto' in r.json), 'suspensión: sólo los campos públicos (motivo y hasta cuándo)');
    r = await browser({}).call('GET', '/app/status');
    ok(r.status === 503 && r.json.code === 'unavailable', 'sin Service Binding configurado → 503 unavailable');
}

// ── Límite de peticiones ──
{
    const L = browser();
    let last;
    for (let i = 0; i < 305; i++) last = await L.call('GET', '/app/csrf', undefined, { ip: '9.9.9.9' });
    ok(last.status === 429 && last.json.code === 'rate_limited', 'más de 300 peticiones por minuto desde una IP → 429');
}

// ── Recursos fuera del contrato JSON ──
r = await A.call('GET', '/app/avatars/nx-nexo.png', undefined, { origin: null });
ok(r.status === 404, 'PNG de icono: el Edge lo pide al Core (404 si no hay imagen subida)');
r = await A.call('GET', '/app/packimg/pk-nada.webp', undefined, { origin: null });
ok(r.status === 404, 'foto de paquete: el Edge la pide al Core (404 si no hay foto)');
r = await A.call('GET', '/app/rt', undefined, { origin: SITE });
ok(r.status === 400 && r.json.code === 'bad_command', '/app/rt sin WebSocket → 400');
r = await A.call('GET', '/app/rt', undefined, { origin: 'https://malo.example', headers: { Upgrade: 'websocket' } });
ok(r.status === 403 && r.json.code === 'origin', '/app/rt desde otro origen → 403');
r = await A.call('GET', '/app/rt', undefined, { origin: SITE, headers: { Upgrade: 'websocket' } });
ok(r.status === 404 && coreCalls.includes('/rt'), '/app/rt del propio sitio → al retransmisor del Core');

// ── Prefijo (servidor de desarrollo: /sb/<id>/app) ──
{
    const res = await handleApp(new Request('http://127.0.0.1:8787/sb/t1/app/csrf', { headers: { 'CF-Connecting-IP': '1.2.3.4', 'Sec-Fetch-Site': 'same-origin' } }), { CORE }, { log: quiet });
    const c = res.headers.getSetCookie()[0];
    ok(/Path=\/sb\/t1\/app/.test(c) && !/Secure/.test(c), 'con prefijo: cookies limitadas a /sb/<id>/app; sin Secure en http (sólo local)');
}
ok(Object.keys(parseCookies('a=1; b = 2 ; c=x%20y')).join() === 'a,b,c' && parseCookies('c=x%20y').c === 'x y', 'lectura de cookies');

gh.restore();
console.log(bad ? `\nFALLOS: ${bad}` : '\nRESULT: OK');
process.exit(bad ? 1 : 0);
