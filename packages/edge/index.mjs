/* ============================================================
   NEXUS ARCADE · packages/edge/index.mjs
   El Edge (BFF): la ÚNICA puerta pública del backend. Se sirve en el mismo origen que la web
   (Cloudflare Pages Functions: functions/app/[[path]].js) y atiende /app/*. No tiene reglas de
   negocio: filtra, traduce y pasa cada comando al Core (backend/worker.js), que no tiene ruta
   pública y sólo se alcanza por el Service Binding env.CORE.

   Cadena de filtros (Cadena de responsabilidad), en orden:
     1. ruta: sólo los comandos del contrato público (packages/contracts/app.mjs)
     2. mismo origen: la petición la hace la propia web en un navegador (Sec-Fetch-Site: same-origin, o la cookie
        nx_csrf en navegadores que no mandan esa cabecera) y lo que cambia algo trae Origin = el del sitio.
        Un curl o un script sin esa sesión de navegador → 403 (salvo GET /app/csrf, que la inicia).
     3. anti-CSRF de doble envío: cookie nx_csrf (HttpOnly) = cabecera X-CSRF-Token
     4. límite de peticiones por IP y por sesión
     5. tamaño y JSON; esquema del comando (los campos que no declara se descartan)
     6. Turnstile (anti-bots) en registro, inicio de sesión y recuperación, si TURNSTILE_SECRET está configurado
   Sesión: cookie nx_session (HttpOnly; Secure; SameSite=Strict) con el token del Core; el navegador nunca lo ve.
   Errores opacos: sólo códigos públicos (PUBLIC_CODES); el detalle de los 5xx va al log, no a la respuesta.

   Variables (env): CORE (Service Binding al Core), TURNSTILE_SECRET (opcional, secret de Pages).
   ============================================================ */
import { APP, PUBLIC_CODES, ERROR_EXTRAS, codeForStatus } from '../contracts/app.mjs';
import { validate, prune } from '../contracts/schema.mjs';

export const SESSION_COOKIE = 'nx_session';
export const CSRF_COOKIE = 'nx_csrf';
export const CSRF_HEADER = 'X-CSRF-Token';
const SESSION_MAX_AGE = 30 * 24 * 3600;           // = TOKEN_TTL del Core
const MAX_BODY = 300 * 1024;
const LIMITS = { ip: [300, 60e3], session: [180, 60e3], auth: [30, 60e3] };       // [peticiones, ventana ms]
const CORE_ORIGIN = 'https://core.internal';      // el host da igual: el Service Binding no sale a Internet
const TURNSTILE_VERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

// ── Utilidades ──────────────────────────────────────────────
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const randomToken = () => { const a = new Uint8Array(24); crypto.getRandomValues(a); return hex(a); };
function sameString(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || !a.length) return false;
    let d = 0;
    for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
}
export function parseCookies(header) {
    const out = {};
    for (const part of String(header || '').split(';')) {
        const i = part.indexOf('=');
        if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    }
    return out;
}
function cookie(name, value, { path, maxAge, secure }) {
    return `${name}=${encodeURIComponent(value)}; Path=${path}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}; Max-Age=${maxAge}`;
}

// Límite de peticiones en memoria (por instancia; las reglas de Cloudflare pueden reforzarlo)
const buckets = new Map();
function limited(key, [max, windowMs], now) {
    const b = buckets.get(key);
    if (!b || now - b.start > windowMs) { buckets.set(key, { start: now, n: 1 }); if (buckets.size > 20000) buckets.clear(); return false; }
    return ++b.n > max;
}

/** Respuesta de error pública: { error, code } (+ los extras permitidos para ese código). */
function publicError(status, code, message, extra = {}) {
    const body = { error: message || PUBLIC_CODES[code] || PUBLIC_CODES.unavailable, code };
    for (const k of ERROR_EXTRAS[code] || []) if (extra[k] !== undefined) body[k] = extra[k];
    return { status, body };
}

/** Traductor de errores del Core → error público (nunca trazas ni nombres internos). */
export function translateError(status, json, log = console) {
    if (status >= 500 && !(status === 503 && json && json.code === 'maintenance')) {
        log.error('[edge] error del núcleo', status, json && (json.error || json.message));
        return publicError(503, 'unavailable');
    }
    const known = json && typeof json.code === 'string' && Object.prototype.hasOwnProperty.call(PUBLIC_CODES, json.code) ? json.code : null;
    const code = known || codeForStatus(status);
    // Los 4xx del Core ya traen un mensaje para el jugador; se recorta por si acaso
    const msg = json && typeof json.error === 'string' && json.error.length <= 300 && !/(worker|github|stack|\.js\b|\.mjs\b|node_modules|at \w+ \()/i.test(json.error) ? json.error : '';
    return publicError(status === 503 ? 503 : status, code, msg || PUBLIC_CODES[code] || '', json || {});
}

async function verifyTurnstile(env, token, ip, fetchImpl) {
    if (!env.TURNSTILE_SECRET) return true;                  // sin configurar (desarrollo, pruebas): no se exige
    if (typeof token !== 'string' || !token) return false;
    try {
        const form = new FormData();
        form.append('secret', env.TURNSTILE_SECRET); form.append('response', token);
        if (ip) form.append('remoteip', ip);
        const r = await fetchImpl(TURNSTILE_VERIFY, { method: 'POST', body: form });
        const j = await r.json();
        return !!(j && j.success);
    } catch (e) { return false; }
}

/**
 * Atiende una petición a /app/*. La ruta puede llevar un prefijo (p. ej. /sb/<id>/app/… en el servidor de
 * desarrollo): las cookies se limitan a ese prefijo + /app.
 * opts: { now(), fetch (para Turnstile), log }
 */
export async function handleApp(request, env, opts = {}) {
    const now = (opts.now || Date.now)(), log = opts.log || console, fetchImpl = opts.fetch || fetch;
    const url = new URL(request.url);
    const at = url.pathname.indexOf('/app/');
    const base = (at >= 0 ? url.pathname.slice(0, at) : url.pathname.replace(/\/app\/?$/, '')) + '/app';
    const sub = at >= 0 ? url.pathname.slice(at + 4) : '/';
    const method = request.method.toUpperCase();
    const secure = url.protocol === 'https:';
    const cookies = parseCookies(request.headers.get('Cookie'));
    const ip = request.headers.get('CF-Connecting-IP') || 'local';
    const origin = request.headers.get('Origin');
    const fetchSite = request.headers.get('Sec-Fetch-Site');
    const setCookies = [];
    let csrf = cookies[CSRF_COOKIE], newCsrf = false, trusted = false;     // trusted: pasó el filtro de origen
    if (!csrf || !/^[0-9a-f]{48}$/.test(csrf)) { csrf = randomToken(); newCsrf = true; }

    const reply = (status, body, extraHeaders = {}) => {
        const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'same-origin', ...extraHeaders });
        // El token anti-CSRF sólo se entrega a quien pasó el filtro de origen (a un curl rechazado, nada)
        if (trusted) { h.set(CSRF_HEADER, csrf); if (newCsrf) h.append('Set-Cookie', cookie(CSRF_COOKIE, csrf, { path: base, maxAge: SESSION_MAX_AGE, secure })); }
        for (const c of setCookies) h.append('Set-Cookie', c);
        return new Response(body === null ? null : JSON.stringify(body), { status, headers: h });
    };
    const fail = (e) => reply(e.status, e.body);
    const core = (path, init) => {
        if (!env.CORE || typeof env.CORE.fetch !== 'function') throw Object.assign(new Error('Sin Service Binding CORE'), { edge: publicError(503, 'unavailable') });
        return env.CORE.fetch(new Request(CORE_ORIGIN + path, init));
    };
    const coreHeaders = () => {
        const h = new Headers({ 'Content-Type': 'application/json', 'CF-Connecting-IP': ip });
        if (cookies[SESSION_COOKIE]) h.set('Authorization', 'Bearer ' + cookies[SESSION_COOKIE]);
        return h;
    };
    // Un navegador moderno dice si la petición viene de otro sitio: fuera siempre
    const crossSite = (origin && origin !== url.origin) || fetchSite === 'cross-site';
    // ¿La hace la propia web en un navegador? (los que no mandan Sec-Fetch-Site ya tienen la cookie de /app/csrf)
    const fromSite = fetchSite ? fetchSite === 'same-origin' : !!cookies[CSRF_COOKIE];

    try {
        // ── Binarios fuera del contrato JSON ──
        if (sub === '/rt') {
            // Retransmisor del multijugador (WebSocket): mismo origen obligatorio
            if (request.headers.get('Upgrade') !== 'websocket') return fail(publicError(400, 'bad_command'));
            if (!origin || crossSite || !fromSite) return fail(publicError(403, 'origin'));
            if (limited('rt:' + ip, LIMITS.auth, now)) return fail(publicError(429, 'rate_limited'));
            const h = new Headers(request.headers);
            h.delete('Cookie'); h.delete('Origin');
            return await core('/rt', { method: 'GET', headers: h });
        }
        // Imágenes de Nexito (prendas y cúpulas) subidas desde el panel
        const nx = sub.match(/^\/nximg\/(nx-[a-z0-9-]{1,60})\.webp$/);
        if (nx && method === 'GET') {
            if (crossSite && fetchSite !== 'same-site') return fail(publicError(403, 'origin'));
            const r = await core(`/api/nximg/${nx[1]}.webp` + url.search, { method: 'GET', headers: { 'CF-Connecting-IP': ip } });
            const h = new Headers({ 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream', 'Cache-Control': r.headers.get('Cache-Control') || 'no-store', 'X-Content-Type-Options': 'nosniff' });
            return new Response(r.body, { status: r.ok ? 200 : 404, headers: h });
        }
        // Fotos de fondo de los paquetes de la Tienda
        const pk = sub.match(/^\/packimg\/([a-z0-9-]{2,40})\.webp$/);
        if (pk && method === 'GET') {
            if (crossSite && fetchSite !== 'same-site') return fail(publicError(403, 'origin'));
            const r = await core(`/api/packimg/${pk[1]}.webp` + url.search, { method: 'GET', headers: { 'CF-Connecting-IP': ip } });
            const h = new Headers({ 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream', 'Cache-Control': r.headers.get('Cache-Control') || 'no-store', 'X-Content-Type-Options': 'nosniff' });
            return new Response(r.body, { status: r.ok ? 200 : 404, headers: h });
        }
        const av = sub.match(/^\/avatars\/([a-z]{2}-[a-z0-9-]{2,24})\.png$/);
        if (av && method === 'GET') {
            if (crossSite && fetchSite !== 'same-site') return fail(publicError(403, 'origin'));
            const r = await core(`/api/avatars/${av[1]}.png` + url.search, { method: 'GET', headers: { 'CF-Connecting-IP': ip } });
            const h = new Headers({ 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream', 'Cache-Control': r.headers.get('Cache-Control') || 'no-store', 'X-Content-Type-Options': 'nosniff' });
            return new Response(r.body, { status: r.ok ? 200 : 404, headers: h });
        }

        // 1. Sólo comandos del contrato
        const key = `${method} /app${sub}`;
        const cmd = APP[key];
        if (!cmd) return fail(publicError(Object.keys(APP).some((k) => k.endsWith(` /app${sub}`)) ? 405 : 404, 'unknown_command'));
        const mutating = method !== 'GET' && method !== 'HEAD';

        // 2. Mismo origen y sesión de navegador
        if (crossSite || (mutating && !origin) || (!fromSite && key !== 'GET /app/csrf')) return fail(publicError(403, 'origin'));
        trusted = true;
        // 3. Anti-CSRF (doble envío): sólo vale si la cookie ya venía en la petición
        if (mutating && !(cookies[CSRF_COOKIE] && sameString(cookies[CSRF_COOKIE], request.headers.get(CSRF_HEADER) || ''))) return fail(publicError(403, 'csrf'));
        // 4. Límite de peticiones
        if (limited('ip:' + ip, LIMITS.ip, now) || (cookies[SESSION_COOKIE] && limited('s:' + cookies[SESSION_COOKIE].slice(-24), LIMITS.session, now))
            || (cmd.turnstile && limited('auth:' + ip, LIMITS.auth, now))) return fail(publicError(429, 'rate_limited'));

        // Comandos del propio Edge
        if (key === 'GET /app/csrf') return reply(200, { ok: true });
        if (key === 'POST /app/logout') {
            setCookies.push(cookie(SESSION_COOKIE, '', { path: base, maxAge: 0, secure }));
            return reply(200, { ok: true });
        }
        if (cmd.auth && !cookies[SESSION_COOKIE]) return fail(publicError(401, 'unauthorized'));

        // 5. Tamaño, JSON y esquema
        let body;
        if (mutating) {
            const text = await request.text();
            if (text.length > MAX_BODY) return fail(publicError(413, 'too_large'));
            try { body = text ? JSON.parse(text) : {}; } catch (e) { return fail(publicError(400, 'bad_command')); }
            if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(publicError(400, 'bad_command'));
            body = prune(cmd.request, body);
            const problems = validate(cmd.request || { type: 'object' }, body);
            if (problems.length) { log.warn('[edge] comando no válido', key, problems.slice(0, 3).join('; ')); return fail(publicError(400, 'bad_command')); }
            // 6. Turnstile
            if (cmd.turnstile) {
                if (!(await verifyTurnstile(env, body.turnstile, ip, fetchImpl))) return fail(publicError(403, 'turnstile'));
                delete body.turnstile;
            }
        }

        // Al Core
        const [, corePath] = cmd.core.split(' ');
        const r = await core(corePath + (method === 'GET' ? url.search : ''), { method, headers: coreHeaders(), body: mutating ? JSON.stringify(body) : undefined });
        let json = null;
        try { json = await r.json(); } catch (e) { /* sin cuerpo */ }
        if (!r.ok) {
            if (r.status === 401 && cookies[SESSION_COOKIE]) setCookies.push(cookie(SESSION_COOKIE, '', { path: base, maxAge: 0, secure }));
            return fail(translateError(r.status, json, log));
        }
        if (!json || typeof json !== 'object') return fail(translateError(502, null, log));
        // La sesión nunca llega al navegador: va a la cookie
        if (typeof json.token === 'string') {
            setCookies.push(cookie(SESSION_COOKIE, json.token, { path: base, maxAge: SESSION_MAX_AGE, secure }));
            delete json.token;
            if (key === 'POST /app/password') json = { ok: true };
        }
        const keep = {};
        const cc = r.headers.get('Cache-Control');
        if (cc && !mutating && !cmd.auth) keep['Cache-Control'] = cc;      // catálogo, ranking: su caché pública
        const date = r.headers.get('Date');
        if (date) keep.Date = date;
        return reply(r.status, json, keep);
    } catch (e) {
        if (e && e.edge) return fail(e.edge);
        log.error('[edge] fallo inesperado', e && e.stack || e);
        return fail(publicError(503, 'unavailable'));
    }
}
