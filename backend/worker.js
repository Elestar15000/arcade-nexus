/* ============================================================
   NEXUS ARCADE · backend/worker.js
   API de cuentas y rankings para Cloudflare Workers.
   Persiste en un repo PRIVADO de GitHub (Contents API):
     users/<nombre-minúsculas>/       UNA CARPETA POR USUARIO:
         account.json                 perfil + credenciales (hash PBKDF2, sal, versión de token, código de recuperación)
         progress.json                XP, nivel, racha de días, tiempo jugado, última modificación
         stats.json                   estadísticas por juego y modo
         achievements.json            logros desbloqueados (id → fecha)
         history.json                 últimas partidas
         settings.json                ajustes del usuario
         saves.json                   partidas en curso (Wordle, Pasapalabra…)
         wallet.json                  Rombos (saldo, ganado, gastado, movimientos, registro de control)
         cosmetics.json               cosméticos propios (fecha y origen), equipados y retirados
         streak.json                  Nexito y su racha
         rewards.json                 el resto: misiones, temporada, escaparate…
     leaderboard.json                 resumen público de cada jugador
     catalog.json                     cambios del catálogo de cosméticos hechos desde el panel
                                      (precios, nombres, novedades, retirados): ver sanitizeCatalog
     admin.json                       estado de administración: mantenimiento, cuentas
                                      suspendidas, pop-ups enviados y registro de acciones
   Sólo se reescriben los archivos que cambian (se compara el sha de Git).
   Sólo WebCrypto + fetch, sin dependencias.
   Variables: GITHUB_REPO ("owner/repo"), GITHUB_BRANCH, ALLOWED_ORIGIN,
              ADMIN_USERS (cuentas administradoras, separadas por comas)
   Secrets:   GITHUB_TOKEN, SESSION_SECRET
   Administración: NO hay panel en la web. Se gestiona con el panel de escritorio
   (nexus-admin), que ejecuta este archivo en local sobre una copia del repo de datos.
   ============================================================ */

const PBKDF2_ITER = 100000;          // máximo permitido en Workers
const TOKEN_TTL = 30 * 24 * 3600 * 1000;
const MAX_DATA_BYTES = 256 * 1024;
const LB_TTL = 20000;
const ADMIN_FILE = 'admin.json';
const ADMIN_CACHE_MS = 15000;
const MSG_KINDS = ['info', 'warn', 'alert'];
const RESERVED = ['admin', 'root', 'nexus', 'system', 'invitado', 'guest', 'null', 'undefined'];
const NAME_RE = /^[A-Za-z0-9_-]{3,16}$/;

// ── Avatares (copia de assets/avatars/manifest.js; la regenera  node tools/avatars/export.mjs --sync) ──
// @avatars-begin
const AVATAR_IDS = new Set(['nx-nexo', 'nx-gamepad', 'nx-crown', 'nx-gem', 'nx-star', 'nx-bolt', 'ar-joystick', 'ar-invader', 'ar-robot', 'ar-rocket', 'ar-snake', 'ar-blocks', 'ca-joker', 'ca-sota', 'ca-copas', 'ca-ace', 'ca-shark', 'ca-bluff', 'me-brain', 'me-owl', 'me-sphinx', 'me-wordsmith', 'me-archer', 'me-puzzle', 'es-knight', 'es-queen', 'es-captain', 'es-dragon', 'es-lion', 'es-paddle', 'mi-detective', 'mi-explorer', 'mi-alchemist', 'mi-astronaut', 'mi-pharaoh', 'mi-octopus', 'fa-fox', 'fa-panda', 'fa-frog', 'fa-unicorn', 'fa-phoenix', 'fa-axolotl', 'rw-nexo-gold', 'rw-pad-gold', 'rw-detective-gold', 'rw-crown-neon', 'rw-phoenix-gold', 'rw-legend', 'rw-ghost', 'rw-xmas', 'rw-nexito']);
const AVATAR_DEFAULT = 'nx-nexo';
const AVATAR_LEGACY = {"🎮": "nx-gamepad", "🕹": "ar-joystick", "👾": "ar-invader", "🤖": "ar-robot", "🦊": "fa-fox", "🐱": "mi-detective", "🐼": "fa-panda", "🦁": "es-lion", "🐸": "fa-frog", "🐙": "mi-octopus", "🦄": "fa-unicorn", "🐲": "es-dragon", "🚀": "ar-rocket", "⚡": "nx-bolt", "🔥": "fa-phoenix", "💎": "nx-gem", "🎯": "me-archer", "🧠": "me-brain", "👑": "nx-crown", "🌟": "nx-star"};
// @avatars-end
/** Id de avatar válido para cualquier valor: id del catálogo, emoji de la versión anterior o nada. */
function avatarId(v) {
    const def = AV.db && AV.default ? AV.default : AVATAR_DEFAULT;
    if (typeof v !== 'string') return def;
    if (AV.db) {
        // Iconos de la base de datos (avatars/catalog.json) + los de recompensa (rw-*, catálogo de cosméticos)
        if (AV.ids.has(v) || CAT.avatars.has(v) || (v.startsWith('rw-') && AVATAR_IDS.has(v))) return v;
        if (AV.retired[v] && AV.ids.has(AV.retired[v])) return AV.retired[v];
    } else if (AVATAR_IDS.has(v) || CAT.avatars.has(v)) return v;
    return AVATAR_LEGACY[v.replace(/[\uFE0F\u{1F3FB}-\u{1F3FF}]/gu, '')] || def;
}
const KEY_RE = /^[a-z0-9_-]{1,24}$/;
const enc = new TextEncoder(), dec = new TextDecoder();

class HttpError extends Error {
    constructor(status, message, extra) { super(message); this.status = status; this.extra = extra || null; }
}
/** El archivo cambió en GitHub desde que lo leímos. `current` = su sha real si GitHub lo dice. */
class Conflict extends Error { constructor(current) { super('conflict'); this.current = current || null; } }

// ── Utilidades ──────────────────────────────────────────────
const toB64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const b64url = (bytes) => toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s) => fromB64(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clampInt = (v, max) => { v = Math.floor(Number(v)); return Number.isFinite(v) && v > 0 ? Math.min(v, max) : 0; };

function timingSafeEqual(a, b) {
    if (a.length !== b.length) return false;
    let d = 0;
    for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
    return d === 0;
}

async function pbkdf2(password, saltBytes) {
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations: PBKDF2_ITER }, key, 256));
}
const FAKE_SALT = new Uint8Array(16);
async function checkPassword(rec, password) {
    const salt = rec ? unhex(rec.salt) : FAKE_SALT;    // hashea igualmente si el usuario no existe
    const got = await pbkdf2(String(password || ''), salt);
    return !!rec && timingSafeEqual(got, unhex(rec.hash));
}
const unhex = (h) => Uint8Array.from(h.match(/../g) || [], (x) => parseInt(x, 16));
async function newCredentials(password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    return { salt: hex(salt), hash: hex(await pbkdf2(password, salt)) };
}

// ── Recuperación de contraseña (sin correo) ────────────────
// · Código de recuperación: 16 caracteres (≈80 bits) que el jugador recibe al crear la cuenta (o en Perfil) y guarda.
//   Sólo se guarda su hash (PBKDF2, como la contraseña). Al usarlo se cambia por uno nuevo.
// · Código temporal: lo genera un administrador desde el panel (8 caracteres, válido 24 h, un solo uso) para quien
//   no tenga o haya perdido su código de recuperación.
const RC_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';     // sin 0/O/1/I para que no se confundan al copiarlo
const RESET_TTL = 24 * 3600 * 1000;
function randomCode(len) {
    const b = crypto.getRandomValues(new Uint8Array(len));
    return Array.from(b, (x) => RC_ALPHA[x & 31]).join('').match(/.{4}/g).join('-');
}
const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 32);
/** Nuevo código de recuperación: { code (se enseña una vez), rec (lo que se guarda en account.json) }. */
async function newRecovery() {
    const code = randomCode(16);
    return { code, rec: { ...(await newCredentials(normCode(code))), at: Date.now() } };
}

// ── Tokens (HMAC-SHA256) ────────────────────────────────────
async function hmacKey(env) {
    if (!env.SESSION_SECRET) throw new HttpError(500, 'Servidor mal configurado.');
    return crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}
async function signToken(env, rec) {
    const body = { u: rec.id, n: rec.name.toLowerCase(), v: rec.tokenVersion, exp: Date.now() + TOKEN_TTL };
    const payload = b64url(enc.encode(JSON.stringify(body)));
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(env), enc.encode(payload)));
    return payload + '.' + b64url(sig);
}
async function readToken(env, request) {
    const m = /^Bearer (.+)$/.exec(request.headers.get('Authorization') || '');
    const bad = new HttpError(401, 'Sesión no válida o caducada.');
    if (!m) throw bad;
    const [payload, sig] = m[1].split('.');
    if (!payload || !sig) throw bad;
    try {
        const expect = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(env), enc.encode(payload)));
        if (!timingSafeEqual(expect, unb64url(sig))) throw bad;
        const p = JSON.parse(dec.decode(unb64url(payload)));
        if (!p || typeof p.n !== 'string' || !(p.exp > Date.now())) throw bad;
        return p;
    } catch (e) { throw e instanceof HttpError ? e : bad; }
}

// ── GitHub Contents API ─────────────────────────────────────
function ghUrl(env, path) {
    return `https://api.github.com/repos/${env.GITHUB_REPO}/contents/${path}`;
}
const GH_HEADERS = (env) => ({
    Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json',
    'User-Agent': 'nexus-arcade-api', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json', 'Cache-Control': 'no-cache'
});
async function gh(env, method, path, body) {
    let res;
    try {
        // Las lecturas llevan un parámetro único para que ninguna caché intermedia devuelva una versión vieja
        res = await fetch(ghUrl(env, path) + (method === 'GET' ? `?ref=${encodeURIComponent(env.GITHUB_BRANCH || 'main')}&_=${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` : ''), {
            method, headers: GH_HEADERS(env), body: body ? JSON.stringify(body) : undefined
        });
    } catch (e) { throw new HttpError(502, 'No se pudo contactar con el almacenamiento.'); }
    return res;
}
/** Contenido exacto de un blob por su sha (inmutable: nunca devuelve una versión desfasada). */
async function getBlobText(env, sha) {
    let res;
    try { res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/git/blobs/${sha}`, { headers: GH_HEADERS(env) }); }
    catch (e) { throw new HttpError(502, 'No se pudo contactar con el almacenamiento.'); }
    if (!res.ok) return null;
    try { const b = await res.json(); return dec.decode(fromB64(String(b.content).replace(/\s/g, ''))); }
    catch (e) { throw storageError(); }
}
async function getBlob(env, sha) {
    let res;
    try { res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/git/blobs/${sha}`, { headers: GH_HEADERS(env) }); }
    catch (e) { throw new HttpError(502, 'No se pudo contactar con el almacenamiento.'); }
    if (!res.ok) return null;
    try { const b = await res.json(); return JSON.parse(dec.decode(fromB64(String(b.content).replace(/\s/g, '')))); }
    catch (e) { throw storageError(); }
}

/*
 * GitHub tarda un poco en reflejar una escritura en las lecturas de /contents (réplicas): durante ese rato el
 * listado y el archivo siguen dando el sha ANTERIOR, y escribir con él devuelve 409. Por eso se recuerda, por
 * ruta, el sha que sustituyó a cada uno (lo sabemos por nuestras escrituras o porque el 409 dice cuál es el real)
 * y, si una lectura devuelve el viejo, se usa el nuevo y su contenido se pide por blob, que siempre es exacto.
 */
const shaHints = new Map();          // ruta → { prev, sha, at }
const HINT_MS = 10 * 60 * 1000;
function hintSha(path, prev, sha) {
    if (!sha || prev === sha) return;
    shaHints.set(path, { prev: prev || null, sha, at: Date.now() });
    if (shaHints.size > 2000) shaHints.delete(shaHints.keys().next().value);
}
/** sha vigente de una ruta dado el que devolvió GitHub (corrige lecturas desfasadas). */
function freshSha(path, listed) {
    const h = shaHints.get(path);
    if (!h) return listed;
    if (Date.now() - h.at > HINT_MS || listed === h.sha) { shaHints.delete(path); return listed; }
    return listed === h.prev || (!listed && !h.prev) ? h.sha : listed;
}
const storageError = () => new HttpError(502, 'El almacenamiento no responde correctamente. Inténtalo de nuevo.');

/** @returns {{json:any, sha:string}|null} */
async function getFile(env, path) {
    const res = await gh(env, 'GET', path);
    if (res.status !== 404 && !res.ok) throw storageError();
    let f = null;
    if (res.status !== 404) {
        try { const x = await res.json(); f = { json: JSON.parse(dec.decode(fromB64(String(x.content).replace(/\s/g, '')))), sha: x.sha }; }
        catch (e) { throw storageError(); }
    }
    const sha = freshSha(path, f ? f.sha : null);
    if (sha && (!f || sha !== f.sha)) { const json = await getBlob(env, sha); if (json !== null) return { json, sha }; }
    return f;
}
/** Lista los archivos de una carpeta del repo → [{name, sha}] o null si no existe. */
async function listDir(env, path) {
    const res = await gh(env, 'GET', path);
    if (res.status === 404) return null;
    if (!res.ok) throw storageError();
    try {
        const arr = await res.json();
        return Array.isArray(arr) ? arr.filter((x) => x.type === 'file').map((x) => ({ name: x.name, sha: x.sha })) : null;
    } catch (e) { throw storageError(); }
}
/** Subcarpetas de una carpeta del repo → [nombre] ([] si no existe). */
async function listDirs(env, path) {
    const res = await gh(env, 'GET', path);
    if (res.status === 404) return [];
    if (!res.ok) throw storageError();
    try { const arr = await res.json(); return Array.isArray(arr) ? arr.filter((x) => x.type === 'dir').map((x) => x.name) : []; }
    catch (e) { throw storageError(); }
}
/** Crea (sha=null) o actualiza. Lanza Conflict si el sha no coincide / ya existe. */
const serialize = (obj) => JSON.stringify(obj, null, 2) + '\n';
/** sha de blob de Git (el que devuelve GitHub) de un texto: permite saber si un archivo cambió sin leerlo. */
async function blobSha(text) { return blobShaBytes(enc.encode(text)); }
async function blobShaBytes(body) {
    const head = enc.encode(`blob ${body.length}\0`);
    const all = new Uint8Array(head.length + body.length); all.set(head); all.set(body, head.length);
    return hex(new Uint8Array(await crypto.subtle.digest('SHA-1', all)));
}
async function putFile(env, path, obj, sha, message) { return putText(env, path, serialize(obj), sha, message); }
async function putText(env, path, text, sha, message) { return putB64(env, path, toB64(enc.encode(text)), sha, message); }
async function putB64(env, path, content, sha, message) {
    const body = { message, content, branch: env.GITHUB_BRANCH || 'main' };
    if (sha) body.sha = sha;
    const res = await gh(env, 'PUT', path, body);
    if (res.status === 409 || res.status === 422 || (sha && res.status === 404)) {
        // GitHub suele decir el sha real: «is at <real> but expected <el nuestro>»
        let current = null;
        try { const m = String((await res.json()).message || '').match(/\b[0-9a-f]{40}\b/g) || []; current = m.find((x) => x !== sha) || null; } catch (e) { /* sin cuerpo */ }
        if (current) hintSha(path, sha, current);
        throw new Conflict(current);
    }
    if (!res.ok) throw storageError();
    let out;
    try { out = (await res.json()).content.sha; } catch (e) { throw storageError(); }
    hintSha(path, sha, out);
    return out;
}
/** Espera creciente entre reintentos por conflicto (≈ 0,15 s · 0,3 · 0,6 · 1,2 · 2,4), lo que tarda GitHub en ponerse al día. */
const backoff = (attempt) => sleep(150 * 2 ** attempt + Math.random() * 120);
async function deleteFile(env, path, sha, message) {
    const res = await gh(env, 'DELETE', path, { message, sha, branch: env.GITHUB_BRANCH || 'main' });
    if (res.status === 409 || res.status === 422) throw new Conflict();
    if (!res.ok && res.status !== 404) throw storageError();
}

// ── Saneado de datos y resumen del ranking ──────────────────
/** Copia JSON plano: sólo tipos primitivos/arrays/objetos, con límites de profundidad y longitud. */
function plain(v, depth = 0) {
    if (v === null || typeof v === 'boolean') return v;
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    if (typeof v === 'string') return v.slice(0, 2000);
    if (depth > 8) return null;
    if (Array.isArray(v)) return v.slice(0, 1000).map((x) => plain(x, depth + 1));
    if (typeof v === 'object') {
        const out = {};
        for (const k of Object.keys(v).slice(0, 500)) {
            if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
            out[k.slice(0, 200)] = plain(v[k], depth + 1);
        }
        return out;
    }
    return null;
}
const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);

function sanitizeData(d) {
    if (!isObj(d) || !isObj(d.xp) || !isObj(d.stats)) throw new HttpError(400, 'Datos de juego no válidos.');
    return {
        v: clampInt(d.v, 99) || 2,
        xp: { level: clampInt(d.xp.level, 999) || 1, xp: clampInt(d.xp.xp, 1e12), total: clampInt(d.xp.total, 1e12) },
        stats: plain(d.stats),
        history: Array.isArray(d.history) ? plain(d.history.slice(0, 100)) : [],
        achievements: isObj(d.achievements) ? plain(d.achievements) : {},
        settings: isObj(d.settings) ? plain(d.settings) : {},
        meta: isObj(d.meta) ? plain(d.meta) : {},
        saves: isObj(d.saves) ? plain(d.saves) : {},
        rewards: isObj(d.rewards) ? sanitizeRewards(d.rewards) : {}
    };
}

// ── Recompensas (Rombos, misiones, temporada, cosméticos) ─
// Se acotan tipos y tamaños; después controlRewards() compara con lo guardado (ver más abajo)
const ACH_RE = /^[a-z0-9_]{1,32}$/;
const MAX_ROMBOS = 10000000;
function sanitizeRewards(r) {
    const out = plain(r);
    out.rombos = clampInt(r.rombos, MAX_ROMBOS);
    out.earned = Math.max(out.rombos, clampInt(r.earned, MAX_ROMBOS * 10));
    if (r.spent !== undefined) out.spent = clampInt(r.spent, MAX_ROMBOS * 10);
    out.points = clampInt(r.points, 1e7);
    const cos = isObj(r.cosmetics) ? r.cosmetics : {};
    const owned = (Array.isArray(cos.owned) ? cos.owned : []).filter((x) => typeof x === 'string' && COSMETIC_RE.test(x)).slice(0, 400);
    const eq = {};
    for (const [k, v] of Object.entries(isObj(cos.equipped) ? cos.equipped : {}).slice(0, 20)) if (KEY_RE.test(k) && (v === '' || (typeof v === 'string' && owned.includes(v)))) eq[k] = v;
    const via = {};
    for (const [k, v] of Object.entries(isObj(cos.via) ? cos.via : {}).slice(0, 400)) if (owned.includes(k) && typeof v === 'string') via[k] = v.slice(0, 12);
    out.cosmetics = { owned: [...new Set(owned)], equipped: eq, via };
    delete out.srv; delete out.audit;   // campos del servidor: el cliente no los decide
    out.showcase = (Array.isArray(r.showcase) ? r.showcase : []).filter((x) => typeof x === 'string' && ACH_RE.test(x)).slice(0, 3);
    out.tracked = typeof r.tracked === 'string' && ACH_RE.test(r.tracked) ? r.tracked : '';
    const s = isObj(r.season) ? r.season : {};
    out.season = { id: clampInt(s.id, 9999), played: clampInt(s.played, 1e6) };
    out.roulette = rouletteOf(r.roulette);
    delete out.roulettes;               // giros de las ruletas: sólo los escribe el servidor
    out.news = (Array.isArray(r.news) ? r.news : []).filter((x) => typeof x === 'string' && ACH_RE.test(x.replace(/-/g, '_'))).slice(-20);
    if (Array.isArray(out.log)) out.log = out.log.slice(0, 30);
    if (isObj(r.pet)) out.pet = sanitizePet(r.pet, out.cosmetics.owned);
    return out;
}

// ── Nexito (mascota de racha) ─────────────────────────────
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const day = (v) => (typeof v === 'string' && DAY_RE.test(v) ? v : '');
const daysSince = (k) => (k ? Math.floor((Date.now() - Date.parse(k + 'T00:00:00Z')) / 864e5) + 2 : 0);
function sanitizePet(p) {
    const out = plain(p);
    const n = isObj(p.needs) ? p.needs : {};
    const pct = (v) => Math.max(0, Math.min(100, Number(v) || 0));
    out.needs = { food: pct(n.food), fun: pct(n.fun), rest: pct(n.rest) };
    out.name = typeof p.name === 'string' ? p.name.slice(0, 16) : 'Nexito';
    out.born = day(p.born);
    // Días cuidados: nunca más que los días desde que nació (+1 de margen por husos horarios)
    const maxDays = out.born ? Math.max(1, daysSince(out.born)) : 4000;
    out.caredDays = Math.min(clampInt(p.caredDays, 4000), maxDays);
    const now = Date.now();
    for (const k of ['tick', 'lastPlay', 'sessionStart', 'tiredAt', 'restedUntil', 'happyUntil', 'wokeUntil']) {
        // Sin fechas en el futuro: el reloj del dispositivo no adelanta a Nexito
        const v = Number(p[k]) || 0; out[k] = Math.max(0, Math.min(v, now + (k.endsWith('Until') ? 25 * 36e5 : 10 * 60e3)));
    }
    const s = isObj(p.streak) ? p.streak : {};
    out.streak = {
        count: Math.min(clampInt(s.count, 4000), out.caredDays), best: Math.min(clampInt(s.best, 4000), Math.max(out.caredDays, clampInt(s.best, 4000))),
        last: day(s.last), shields: Math.min(3, clampInt(s.shields, 3)), shieldWeek: day(s.shieldWeek),
        shieldLog: (Array.isArray(s.shieldLog) ? s.shieldLog : []).map(day).filter(Boolean).slice(0, 10),
        danger: day(s.danger), rescueUsed: day(s.rescueUsed),
        milestones: (Array.isArray(s.milestones) ? s.milestones : []).map(x => clampInt(x, 4000)).filter(Boolean).slice(0, 20)
    };
    out.streak.best = Math.max(out.streak.best, out.streak.count);
    const f = isObj(p.food) ? p.food : {};
    out.food = {};
    for (const k of ['galleta', 'bocadillo', 'tarta', 'banquete', 'helado', 'pizza']) out.food[k] = Math.min(99, clampInt(f[k], 99));
    const v = isObj(p.vacation) ? p.vacation : {};
    out.vacation = { from: day(v.from), to: day(v.to), year: /^\d{4}$/.test(v.year || '') ? v.year : '', used: Math.min(14, clampInt(v.used, 14)) };
    const st = isObj(p.stats) ? p.stats : {};
    out.stats = { fed: clampInt(st.fed, 1e6), nightFeeds: clampInt(st.nightFeeds, 1e6), wakes: clampInt(st.wakes, 1e6), pokes: clampInt(st.pokes, 1e7) };
    return out;
}
// ── Control de Rombos, cosméticos y racha ────────────────────
// Catálogo copiado de src/services/rewards.js (lo regenera  node tools/cosmetics/sync.mjs).
// @cosmetics-begin
const COSMETICS = {"fr-silver":["frame",400],"fr-gold":["frame",700],"fr-neon":["frame",600],"fr-diamond":["frame",900],"fr-fire":["frame",800],"fr-mastery":["frame",0],"fr-legend":["frame",0],"fr-nexito":["frame",0],"t-estratega":["title",250],"t-muy-bueno":["title",0],"t-domao":["title",0],"t-criminal":["title",0],"t-este-tio":["title",0],"bn-galaxia":["banner",350],"bn-arcade":["banner",350],"bn-oro":["banner",500],"bn-aurora":["banner",450],"bn-atardecer":["banner",400],"bn-oceano":["banner",400],"bn-navidad":["banner",450],"bn-comunidad":["banner",0],"av:rw-pad-gold":["avatar",800],"av:rw-detective-gold":["avatar",800],"av:rw-phoenix-gold":["avatar",1200],"av:rw-crown-neon":["avatar",0],"av:rw-nexo-gold":["avatar",1500],"av:rw-legend":["avatar",0],"av:rw-ghost":["avatar",0],"av:rw-xmas":["avatar",0],"av:rw-nexito":["avatar",0],"nx-gorra":["pet-hat",400],"nx-auriculares":["pet-hat",500],"nx-copa":["pet-hat",600],"nx-corona":["pet-hat",900],"nx-gorro-navidad":["pet-hat",500],"nx-gorro-lana":["pet-hat",350],"nx-reno":["pet-hat",0],"nx-bruja":["pet-hat",500],"nx-vaquero":["pet-hat",450],"nx-chef":["pet-hat",400],"nx-fiesta":["pet-hat",300],"nx-flores":["pet-hat",450],"nx-pirata":["pet-hat",600],"nx-boina":["pet-hat",300],"nx-aureola":["pet-hat",0],"nx-gafas-sol":["pet-glasses",400],"nx-gafas-pixel":["pet-glasses",600],"nx-gafas-redondas":["pet-glasses",350],"nx-gafas-corazon":["pet-glasses",400],"nx-gafas-3d":["pet-glasses",350],"nx-gafas-esqui":["pet-glasses",450],"nx-monoculo":["pet-glasses",500],"nx-parche":["pet-glasses",300],"nx-bigote":["pet-glasses",250],"nx-bufanda":["pet-scarf",0],"nx-pajarita":["pet-scarf",350],"nx-capa":["pet-scarf",800],"nx-jersey-navidad":["pet-scarf",600],"nx-bufanda-navidad":["pet-scarf",400],"nx-corbata":["pet-scarf",300],"nx-collar-flores":["pet-scarf",350],"nx-medalla":["pet-scarf",500],"nx-bandana":["pet-scarf",300],"nx-capa-mago":["pet-scarf",800],"nx-cupula-navidad":["pet-dome",1500],"nx-cupula-estrellas":["pet-dome",0],"nx-cupula-neon":["pet-dome",600],"nx-cupula-oro":["pet-dome",900],"nx-cupula-arcade":["pet-dome",900],"nx-cupula-oceano":["pet-dome",1000],"nx-cupula-espacio":["pet-dome",1000],"nx-cupula-jardin":["pet-dome",800],"nx-cupula-playa":["pet-dome",800],"nx-cupula-halloween":["pet-dome",1000],"nx-cupula-leyenda":["pet-dome",0]};
const EARNABLE = new Set(["av:rw-crown-neon","av:rw-ghost","av:rw-legend","av:rw-nexito","av:rw-xmas","bn-arcade","bn-comunidad","fr-gold","fr-legend","fr-mastery","fr-nexito","fr-silver","nx-aureola","nx-bufanda","nx-cupula-espacio","nx-cupula-estrellas","nx-cupula-leyenda","nx-reno","t-criminal","t-domao","t-este-tio","t-muy-bueno"]);
const RETIRED_COSMETICS = {"nx-base-oro":"nx-cupula-oro","nx-base-arcade":"nx-cupula-arcade","nx-base-leyenda":"nx-cupula-leyenda","th-oro":1200,"th-nocturno":1200,"pt-rombos":600,"pt-estrellas":900,"sk-snake-gold":500,"sk-snake-ice":500,"sk-snake-lava":500,"sk-cards-indigo":400,"sk-cards-gold":400,"sk-cards-xmas":400,"sk-chess-wood":500,"sk-chess-ocean":500,"sk-tetris-pastel":500,"sk-tetris-neon":500,"t-pixel":250,"t-tahur":250,"t-cerebro":250,"t-campeon":0,"t-explorador":0,"t-coleccionista":0,"t-kamikaze":0,"t-insomne":0,"t-maratoniano":0,"t-buscador":0,"t-cazafantasmas":0,"t-leyenda":0,"t-veterano":0,"t-inseparables":0};
const ROULETTE_TITLES = ["t-muy-bueno","t-domao","t-criminal","t-este-tio"];
const DAILY_ROMBOS = 3000;
// @cosmetics-end
const COSMETIC_RE = /^(?:fr|t|th|pt|bn|sk|nx|av:rw)-[a-z0-9-]{1,40}$/;
/** [tipo, precio] de un cosmético del catálogo (con los cambios de catalog.json), o null. */
function cosmeticInfo(id) {
    return typeof id === 'string' && Object.prototype.hasOwnProperty.call(CAT.info, id) ? CAT.info[id] : null;
}

// ── Cosméticos: BASE DE DATOS (repo de datos, carpeta cosmetics/) ──────
/*
 * Todos los cosméticos viven en el repo de datos, UN ARCHIVO POR TIPO (v3):
 *   cosmetics/frames.json · titles.json · banners.json (fondos de perfil) · avatars.json (iconos de recompensa)
 *   cosmetics/pet-hats.json · pet-glasses.json · pet-scarves.json · pet-domes.json
 *        { v: 3, kind, updatedAt, by, items: [ficha…] }
 *   cosmetics/retired.json   { v: 3, updatedAt, by, retired: { id: sustituto | Rombos } }
 *   cosmetics/svg/<id>.svg   dibujo de cada prenda y cúpula de Nexito, e icono de cada título
 * Ficha: { id, kind, name, desc, price, shop?:false (oculto en la tienda), exclusive?:true (exclusivo: nunca a la
 *          venta; sólo lo da el equipo o una ruleta), earn?:true (se gana jugando), icon, tone, colors (títulos) ·
 *          css (marcos y fondos) · svg:"svg/<id>.svg" (Nexito y el icono de los títulos) · dome { glass[4], base[5] } (cúpulas) · image (+ fit) }
 * Lo que tiene y lleva puesto cada jugador está en users/<nombre>/cosmetics.json (owned, equipped).
 * El Worker mira el listado de cosmetics/ (caché de 60 s) y sólo descarga los archivos que cambiaron.
 * Formatos anteriores que aún se leen: cosmetics/catalog.json (v2, todo junto: el panel lo divide al arrancar) y,
 * sin nada en la base de datos, el bloque @cosmetics de arriba con los cambios del catalog.json antiguo de la raíz.
 */
const CATALOG_DIR = 'cosmetics';
const CATALOG_FILE = 'cosmetics/catalog.json';
const KIND_FILES = { frame: 'frames', title: 'titles', banner: 'banners', avatar: 'avatars', 'pet-hat': 'pet-hats', 'pet-glasses': 'pet-glasses', 'pet-scarf': 'pet-scarves', 'pet-dome': 'pet-domes' };
const RETIRED_NAME = 'retired.json';
const CATALOG_NAMES = [...Object.values(KIND_FILES).map((n) => n + '.json'), RETIRED_NAME];
const SVG_DIR = 'cosmetics/svg';
const LEGACY_CATALOG = 'catalog.json';
const CATALOG_TTL = 60000;
const CATALOG_KINDS = { frame: 'fr-', title: 't-', banner: 'bn-', avatar: 'av:rw-', 'pet-hat': 'nx-', 'pet-glasses': 'nx-', 'pet-scarf': 'nx-', 'pet-dome': 'nx-' };
const TITLE_TONES = ['oro', 'azul', 'menta', 'fuego', 'violeta'];
const BANNER_PATTERNS = ['linear', 'radial', 'aurora'];
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const ICON_RE = /^[a-zA-Z][a-zA-Z0-9]{1,30}$/;
const IMAGE_RE = /^(?:data:image\/(?:png|webp|jpeg|gif);base64,[A-Za-z0-9+/]+=*|https:\/\/[A-Za-z0-9._~:/?#@!$&()*+,;=%-]{4,400})$/;
const MAX_IMAGE = 200000;
const MAX_SVG = 200000;
const MAX_TITLE_SVG = 12000;     // icono de un título (se pinta en línea en cada insignia)
const CATALOG_MAX_ITEMS = 400;
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// ── Saneado de SVG y CSS (lo que llega a la web desde la base de datos) ──
const SVG_TAGS = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'defs', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'text', 'tspan', 'image', 'use', 'pattern', 'title', 'desc']);
const SVG_ATTRS = new Set(['xmlns', 'viewbox', 'id', 'class', 'style', 'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'dx', 'dy', 'fx', 'fy', 'fr', 'width', 'height', 'points', 'transform', 'fill', 'opacity', 'offset', 'clip-path', 'clip-rule', 'mask', 'href', 'xlink:href', 'xmlns:xlink', 'gradientunits', 'gradienttransform', 'spreadmethod', 'patternunits', 'patterntransform', 'preserveaspectratio', 'text-anchor', 'dominant-baseline', 'letter-spacing', 'pathlength', 'visibility', 'display', 'filter', 'mix-blend-mode', 'paint-order', 'vector-effect', 'shape-rendering', 'focusable', 'aria-hidden', 'role']);
const SAFE_URL = /url\(\s*(?!#)[^)]*\)/i;
/** null si el SVG es válido; si no, el motivo. Sólo dibujo: nada de scripts, eventos ni enlaces externos. */
function svgProblem(text) {
    if (typeof text !== 'string' || !text.trim()) return 'vacío';
    if (text.length > MAX_SVG) return 'demasiado grande';
    const s = text.replace(/<\?xml[^>]*\?>/, '').replace(/<!--[\s\S]*?-->/g, '');
    if (/<!|<\?/.test(s)) return 'DOCTYPE, CDATA o instrucciones no permitidas';
    if (!/^\s*<svg\b/i.test(s)) return 'debe empezar por <svg>';
    const tagRe = /<\/?([A-Za-z][\w:.-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*\/?>/g;
    let pos = 0, m;
    while ((m = tagRe.exec(s))) {
        if (s.slice(pos, m.index).includes('<')) return 'etiqueta mal formada';
        pos = tagRe.lastIndex;
        const tag = m[1].toLowerCase();
        if (!SVG_TAGS.has(tag)) return `elemento no permitido: <${m[1]}>`;
        const attrRe = /([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;
        let a;
        while ((a = attrRe.exec(m[2] || ''))) {
            const name = a[1].toLowerCase(), v = a[2] !== undefined ? a[2] : a[3] || '';
            if (!(SVG_ATTRS.has(name) || /^(stroke|fill|font|stop|marker)(-[a-z]+)*$/.test(name) || /^data-[a-z0-9-]+$/.test(name))) return `atributo no permitido: ${a[1]}`;
            if (/[<]|javascript:|expression\(|@import/i.test(v)) return `valor no permitido en ${a[1]}`;
            if ((name === 'href' || name === 'xlink:href') && !(v.startsWith('#') || /^data:image\/(?:png|webp|jpeg|gif);base64,[A-Za-z0-9+/]+=*$/.test(v))) return 'enlace no permitido (sólo #id o imágenes data:)';
            if (SAFE_URL.test(v)) return `url() no permitida en ${a[1]} (sólo url(#id))`;
        }
    }
    if (s.slice(pos).includes('<')) return 'etiqueta mal formada';
    return null;
}
/** null si el CSS de un marco o fondo es válido: sólo reglas para su propia clase. */
function cssProblem(css, id, kind) {
    if (typeof css !== 'string' || !css.trim()) return 'vacío';
    if (css.length > 6000) return 'demasiado largo';
    if (/[<\\@]|javascript:|expression\(|behavior|-moz-binding/i.test(css)) return 'contiene algo no permitido (<, @, \\, javascript…)';
    if (/url\(\s*(?!["']?(?:#|data:image\/))/i.test(css)) return 'url() sólo puede ser #id o una imagen data:';
    const token = kind === 'frame' ? `.frame-${id}` : `.b-${id}`;
    const tokenRe = new RegExp(token.replace(/[.]/g, '\\.') + '(?![a-z0-9-])');
    const rules = css.split('}').map((r) => r.trim()).filter(Boolean);
    for (const r of rules) {
        const i = r.indexOf('{');
        if (i < 1 || r.indexOf('{', i + 1) >= 0) return 'reglas mal formadas';
        for (const sel of r.slice(0, i).split(',')) if (!tokenRe.test(sel)) return `cada selector debe incluir ${token}`;
    }
    return null;
}

/**
 * Catálogo saneado. prev: catálogo anterior (no se puede borrar nada que exista: se retira) o lista de ids
 * conocidos. svgIds: ids que tienen SVG. Devuelve { catalog, errors }.
 */
function sanitizeCatalog(j, { prev = null, svgIds = null } = {}) {
    j = isObj(j) ? j : {};
    const errors = [], items = [], seen = new Set();
    const prevKinds = new Map();
    if (prev && Array.isArray(prev.items)) for (const x of prev.items) prevKinds.set(x.id, x.kind);
    else if (prev && isObj(prev)) for (const [id, info] of Object.entries(prev)) prevKinds.set(id, info[0]);
    const inItems = Array.isArray(j.items) ? j.items.slice(0, CATALOG_MAX_ITEMS) : [];
    for (const x0 of inItems) {
        const x = isObj(x0) ? x0 : {}, id = String(x.id || ''), kind = x.kind;
        const bad = (msg) => errors.push(`${id || '(sin id)'}: ${msg}`);
        if (!CATALOG_KINDS[kind]) { bad('tipo no válido'); continue; }
        if (!COSMETIC_RE.test(id) || !id.startsWith(CATALOG_KINDS[kind])) { bad(`el id debe empezar por ${CATALOG_KINDS[kind]}`); continue; }
        if (seen.has(id)) { bad('repetido'); continue; }
        if (prevKinds.has(id) && prevKinds.get(id) !== kind) { bad('no se puede cambiar el tipo'); continue; }
        seen.add(id);
        const o = { id, kind, name: cleanText(x.name, 40), desc: cleanText(x.desc, 160), price: Math.min(100000, clampInt(x.price, 100000)) };
        if (!o.name) { bad('falta el nombre'); continue; }
        if (x.exclusive === true) o.exclusive = true;          // exclusivo: nunca a la venta (sí en ruletas)
        else if (x.shop === false) o.shop = false;              // oculto en la tienda
        if (x.earn === true) o.earn = true;
        if (x.roulette === true && kind === 'title') o.roulette = true;   // sólo catálogos v2 (antes de las ruletas configurables)
        const colors = Array.isArray(x.colors) ? x.colors.filter((c) => typeof c === 'string' && HEX_RE.test(c)).slice(0, 5) : [];
        const hasSvg = svgIds ? svgIds.has(id) : x.svg === `svg/${id}.svg`;
        if (kind === 'title') {
            if (hasSvg) o.svg = `svg/${id}.svg`;                 // icono propio (cosmetics/svg/<id>.svg)
            else if (typeof x.icon === 'string' && ICON_RE.test(x.icon)) o.icon = x.icon;   // títulos antiguos: icono de serie
            if (TITLE_TONES.includes(x.tone)) o.tone = x.tone;
            if (colors.length >= 2) o.colors = colors.slice(0, 2);
        }
        if (kind === 'frame' || kind === 'banner') {
            if (typeof x.css === 'string' && x.css.trim()) { const p = cssProblem(x.css, id, kind); if (p) { bad('CSS: ' + p); continue; } o.css = x.css.trim(); }
            if (colors.length) o.colors = colors.slice(0, 3);
            if (kind === 'banner' && BANNER_PATTERNS.includes(x.pattern)) o.pattern = x.pattern;
            if (!o.css && colors.length < (kind === 'frame' ? 3 : 2)) { bad('falta el estilo (CSS o colores)'); continue; }
        }
        if (kind === 'pet-dome') {
            const d = isObj(x.dome) ? x.dome : {};
            const glass = Array.isArray(d.glass) ? d.glass.filter((c) => HEX_RE.test(c)) : [], base = Array.isArray(d.base) ? d.base.filter((c) => HEX_RE.test(c)) : [];
            if (glass.length === 4 && base.length === 5) o.dome = { glass, base };
            else if (colors.length >= 5) o.dome = { glass: [colors[0], colors[0], colors[1], colors[1]], base: [colors[2], colors[3], colors[4], colors[4], colors[2]] };
            else { bad('faltan los colores de la cúpula'); continue; }
        }
        if (typeof x.image === 'string' && x.image) {
            if (x.image.length > MAX_IMAGE || !IMAGE_RE.test(x.image)) { bad('imagen no válida o demasiado grande'); continue; }
            o.image = x.image;
        }
        if (/^pet-/.test(kind)) {
            if (hasSvg) o.svg = `svg/${id}.svg`;
            if (kind !== 'pet-dome' && !o.svg && !o.image) { bad('falta el dibujo (SVG o imagen)'); continue; }
            if (isObj(x.fit) && o.image) o.fit = { x: Math.max(-60, Math.min(60, Number(x.fit.x) || 0)), y: Math.max(-60, Math.min(60, Number(x.fit.y) || 0)), s: Math.max(.3, Math.min(3, Number(x.fit.s) || 1)) };
        }
        if (kind === 'avatar' && !o.image && !AVATAR_IDS.has(id.slice(3))) { bad('falta la imagen del icono'); continue; }
        items.push(o);
    }
    const retired = {}, inRet = isObj(j.retired) ? j.retired : {};
    for (const id of Object.keys(inRet).slice(0, 600)) {
        const v = inRet[id];
        if (!COSMETIC_RE.test(id) && !/^(th|sk|pt)-[a-z0-9-]{1,40}$/.test(id)) continue;
        if (seen.has(id)) { errors.push(`${id}: está retirado y a la vez en el catálogo`); continue; }
        if (typeof v === 'string') { if (seen.has(v)) retired[id] = v; else errors.push(`${id}: el sustituto ${v} no existe`); }
        else retired[id] = Math.min(100000, clampInt(v, 100000));
    }
    for (const id of prevKinds.keys()) if (!seen.has(id) && retired[id] === undefined) errors.push(`${id}: no se puede borrar un cosmético que ya existe; retíralo (reembolso o sustituto)`);
    return { catalog: { v: 2, updatedAt: clampInt(j.updatedAt, 1e13), by: cleanText(j.by, 24), items, retired }, errors };
}

/** Catálogo antiguo (catalog.json de la raíz: sólo cambios sobre el bloque de respaldo). */
function legacyOverlay(j) {
    j = isObj(j) ? j : {};
    const items = {}, retired = {};
    for (const [id, x] of Object.entries(isObj(j.items) ? j.items : {})) {
        if (!isObj(x) || !COSMETIC_RE.test(id)) continue;
        const kind = hasOwn(COSMETICS, id) ? COSMETICS[id][0] : x.kind;
        if (!CATALOG_KINDS[kind] || !id.startsWith(CATALOG_KINDS[kind])) continue;
        items[id] = { ...x, kind };
    }
    for (const [id, v] of Object.entries(isObj(j.retired) ? j.retired : {})) if (COSMETIC_RE.test(id)) retired[id] = typeof v === 'string' ? v : clampInt(v, 100000);
    return { items, retired };
}

/** Tablas del control. v2: catálogo de la base de datos · si no hay, respaldo + cambios antiguos. */
function buildCat(cat, legacy) {
    const info = {}, earn = new Set(), avatars = new Set(), roulette = [], nosale = new Set();
    let retired;
    if (cat) {
        for (const x of cat.items) {
            info[x.id] = [x.kind, x.price || 0];
            if (x.earn || x.roulette) earn.add(x.id);
            if (x.roulette) roulette.push(x.id);
            if (x.exclusive || x.shop === false) nosale.add(x.id);
            if (x.kind === 'avatar' && x.image) avatars.add(x.id.slice(3));
        }
        retired = { ...RETIRED_COSMETICS, ...cat.retired };
    } else {
        Object.assign(info, COSMETICS); EARNABLE.forEach((id) => earn.add(id)); roulette.push(...ROULETTE_TITLES);
        retired = { ...RETIRED_COSMETICS };
        for (const [id, x] of Object.entries((legacy && legacy.items) || {})) {
            info[id] = [x.kind, x.price !== undefined ? clampInt(x.price, 100000) : (hasOwn(COSMETICS, id) ? COSMETICS[id][1] : 0)];
            if (x.kind === 'avatar' && x.image) avatars.add(id.slice(3));
        }
        Object.assign(retired, (legacy && legacy.retired) || {});
    }
    for (const id of Object.keys(retired)) { delete info[id]; earn.delete(id); nosale.delete(id); }
    return { info, earn, retired, avatars, roulette, nosale, source: cat ? 'db' : 'legacy' };
}
let CAT = buildCat(null, null);
let catalogState = null;       // { at, sha (firma), cat, fmt: 'v3'|'v2'|'legacy', parts: { archivo: { sha, json } } }
/**
 * Lee el catálogo de la base de datos (como mucho cada 60 s). v3: un listado de cosmetics/ y sólo se descargan
 * (por blob, exacto) los archivos de tipo cuyo sha cambió. Si falla, sigue con el último bueno.
 */
async function loadCatalog(env, fresh = false) {
    if (!fresh && catalogState && Date.now() - catalogState.at < CATALOG_TTL) return catalogState;
    try {
        const listing = (await listDir(env, CATALOG_DIR)) || [];
        const shas = new Map(listing.map((f) => [f.name, freshSha(`${CATALOG_DIR}/${f.name}`, f.sha)]));
        const names = CATALOG_NAMES.filter((n) => shas.has(n));
        if (names.length) {
            const sig = 'v3:' + (await blobSha(names.map((n) => `${n}:${shas.get(n)}`).join('\n')));
            if (!catalogState || catalogState.sha !== sig) {
                const old = (catalogState && catalogState.parts) || {}, parts = {};
                for (const n of names) {
                    const sha = shas.get(n);
                    parts[n] = old[n] && old[n].sha === sha ? old[n] : { sha, json: await getBlob(env, sha) };
                }
                const merged = { items: [], retired: {}, updatedAt: 0 };
                for (const [kind, base] of Object.entries(KIND_FILES)) {
                    const p = parts[base + '.json'];
                    if (!p || !isObj(p.json)) continue;
                    merged.items.push(...(Array.isArray(p.json.items) ? p.json.items : []).filter((x) => isObj(x) && x.kind === kind));
                    merged.updatedAt = Math.max(merged.updatedAt, clampInt(p.json.updatedAt, 1e13));
                }
                const r = parts[RETIRED_NAME];
                if (r && isObj(r.json) && isObj(r.json.retired)) merged.retired = r.json.retired;
                const cat = sanitizeCatalog(merged).catalog;
                cat.updatedAt = merged.updatedAt;
                CAT = buildCat(cat, null);
                catalogState = { at: Date.now(), sha: sig, cat, fmt: 'v3', parts };
            } else catalogState.at = Date.now();
        } else if (shas.has('catalog.json')) {
            const sha = shas.get('catalog.json');
            if (!catalogState || catalogState.sha !== sha) {
                const cat = sanitizeCatalog(await getBlob(env, sha)).catalog;
                CAT = buildCat(cat, null);
                catalogState = { at: Date.now(), sha, cat, fmt: 'v2', parts: {} };
            } else catalogState.at = Date.now();
        } else {
            const old = await getFile(env, LEGACY_CATALOG);
            const sha = 'legacy:' + (old ? old.sha : '');
            if (!catalogState || catalogState.sha !== sha) CAT = buildCat(null, old ? legacyOverlay(old.json) : null);
            catalogState = { at: Date.now(), sha, cat: null, fmt: 'legacy', parts: {} };
        }
    } catch (e) { if (!catalogState) throw e; catalogState.at = Date.now() - CATALOG_TTL / 2; }
    return catalogState;
}

/**
 * Guarda el catálogo en un archivo por tipo: sólo se reescriben los tipos que cambian (y retired.json).
 * Si aún existe el catalog.json de la v2, se borra (migración). Devuelve los archivos escritos.
 */
async function writeCatalogFiles(env, catalog, by, note) {
    const listing = new Map(((await listDir(env, CATALOG_DIR)) || []).map((f) => [f.name, freshSha(`${CATALOG_DIR}/${f.name}`, f.sha)]));
    const now = Date.now(), written = [];
    const put = async (name, obj, sameAs) => {
        const sha = listing.get(name) || null;
        if (sha) { const cur = await getBlob(env, sha); if (cur && sameAs(cur)) return; }
        try { await putFile(env, `${CATALOG_DIR}/${name}`, obj, sha, `catálogo (${name}): ${note} (${by})`); written.push(name); }
        catch (e) { if (e instanceof Conflict) throw new HttpError(409, 'Otro cambio llegó a la vez: vuelve a guardar.'); throw e; }
    };
    for (const [kind, base] of Object.entries(KIND_FILES)) {
        const items = catalog.items.filter((x) => x.kind === kind);
        await put(base + '.json', { v: 3, kind, updatedAt: now, by, items }, (cur) => JSON.stringify(cur.items || []) === JSON.stringify(items));
    }
    await put(RETIRED_NAME, { v: 3, updatedAt: now, by, retired: catalog.retired }, (cur) => JSON.stringify(cur.retired || {}) === JSON.stringify(catalog.retired));
    if (listing.has('catalog.json')) { await deleteFile(env, CATALOG_FILE, listing.get('catalog.json'), `catálogo: pasa a un archivo por tipo (${by})`); written.push('catalog.json (borrado)'); }
    catalogState = null; bundleState = null;
    await loadCatalog(env, true);
    return written;
}

// ── Iconos de perfil de serie en la BASE DE DATOS (avatars/) ──
/*
 *   avatars/catalog.json   { v: 1, updatedAt, by, default, collections: [{ id, prefix, name, accent, desc }],
 *                            avatars: [{ id, collection, name, tags, hidden?, img? }], retired: { id: id que lo sustituye } }
 *   avatars/img/<id>.png   PNG subido desde el panel (img = su sha). Sin img, la web usa su PNG de assets/avatars.
 * Los de recompensa (rw-*) siguen en el catálogo de cosméticos. Mientras no exista avatars/catalog.json valen los de
 * la web (AVATAR_IDS). Los PNG se sirven en GET /api/avatars/<id>.png?v=<sha> (caché larga).
 */
const AVATARS_FILE = 'avatars/catalog.json';
const AV_IMG_DIR = 'avatars/img';
const AV_ID_RE = /^[a-z]{2}-[a-z0-9-]{2,24}$/;
const AV_IMG_RE = /^data:image\/(png|webp);base64,([A-Za-z0-9+/]+=*)$/;
let AV = { db: false, ids: new Set(), img: {}, retired: {}, default: '' };
let avatarsState = null;
async function loadAvatars(env, fresh = false) {
    if (!fresh && avatarsState && Date.now() - avatarsState.at < CATALOG_TTL) return avatarsState;
    try {
        const f = await getFile(env, AVATARS_FILE);
        if (!avatarsState || (f ? f.sha : null) !== avatarsState.sha) {
            const cat = f ? sanitizeAvatars(f.json).catalog : null;
            AV = cat ? { db: true, ids: new Set(cat.avatars.map((a) => a.id)), img: Object.fromEntries(cat.avatars.filter((a) => a.img).map((a) => [a.id, a.img])), retired: cat.retired, default: cat.default } : { db: false, ids: new Set(), img: {}, retired: {}, default: '' };
            avatarsState = { at: Date.now(), sha: f ? f.sha : null, cat };
        } else avatarsState.at = Date.now();
    } catch (e) { if (!avatarsState) throw e; avatarsState.at = Date.now() - CATALOG_TTL / 2; }
    return avatarsState;
}
/** Catálogo de iconos saneado. prev: el anterior (no se borra ninguno: se retira con un sustituto). */
function sanitizeAvatars(j, { prev = null } = {}) {
    j = isObj(j) ? j : {};
    const errors = [], collections = [], avatars = [], seen = new Set();
    for (const c of Array.isArray(j.collections) ? j.collections.slice(0, 40) : []) {
        if (!isObj(c) || !/^[a-z]{2,16}$/.test(c.id || '') || collections.some((x) => x.id === c.id)) { errors.push(`colección ${c && c.id}: id no válido o repetido`); continue; }
        collections.push({ id: c.id, prefix: /^[a-z]{2}$/.test(c.prefix || '') ? c.prefix : c.id.slice(0, 2), name: cleanText(c.name, 30) || c.id, accent: HEX_RE.test(c.accent || '') ? c.accent : '#FFD43B', desc: cleanText(c.desc, 80) });
    }
    for (const a of Array.isArray(j.avatars) ? j.avatars.slice(0, 600) : []) {
        const id = isObj(a) ? String(a.id || '') : '';
        if (!AV_ID_RE.test(id) || seen.has(id)) { errors.push(`${id || '(sin id)'}: id no válido o repetido`); continue; }
        if (id.startsWith('rw-') || a.collection === 'recompensas') { errors.push(`${id}: los de recompensa van en el catálogo de cosméticos`); continue; }
        if (!collections.some((c) => c.id === a.collection)) { errors.push(`${id}: la colección ${a.collection} no existe`); continue; }
        const name = cleanText(a.name, 30);
        if (!name) { errors.push(`${id}: falta el nombre`); continue; }
        seen.add(id);
        const o = { id, collection: a.collection, name, tags: (Array.isArray(a.tags) ? a.tags : []).map((x) => cleanText(x, 20)).filter(Boolean).slice(0, 8) };
        if (a.hidden === true) o.hidden = true;
        if (typeof a.img === 'string' && /^[0-9a-f]{40}$/.test(a.img)) o.img = a.img;
        avatars.push(o);
    }
    const retired = {};
    for (const [id, v] of Object.entries(isObj(j.retired) ? j.retired : {})) {
        if (!AV_ID_RE.test(id)) continue;
        if (seen.has(id)) { errors.push(`${id}: está retirado y a la vez en la lista`); continue; }
        if (typeof v === 'string' && seen.has(v)) retired[id] = v; else errors.push(`${id}: elige por cuál se cambia`);
    }
    if (prev && Array.isArray(prev.avatars)) for (const a of prev.avatars) if (!seen.has(a.id) && !retired[a.id]) errors.push(`${a.id}: no se puede borrar un icono que ya existe; retíralo (con otro que lo sustituya)`);
    let def = typeof j.default === 'string' ? j.default : '';
    if (!avatars.some((a) => a.id === def && !a.hidden)) { if (avatars.length) errors.push('el icono por defecto tiene que existir y no estar oculto'); def = (avatars.find((a) => !a.hidden) || {}).id || ''; }
    if (!avatars.length) errors.push('no hay ningún icono');
    return { catalog: { v: 1, updatedAt: clampInt(j.updatedAt, 1e13), by: cleanText(j.by, 24), default: def, collections, avatars, retired }, errors };
}
/** PNG de un icono subido desde el panel (bytes + tipo), por su sha. */
const avImgCache = new Map();
async function avatarImage(env, sha) {
    if (avImgCache.has(sha)) return avImgCache.get(sha);
    let res;
    try { res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/git/blobs/${sha}`, { headers: GH_HEADERS(env) }); } catch (e) { return null; }
    if (!res.ok) return null;
    const bytes = fromB64(String((await res.json()).content || '').replace(/\s/g, ''));
    const type = bytes[0] === 0x89 && bytes[1] === 0x50 ? 'image/png' : bytes[8] === 0x57 && bytes[9] === 0x45 ? 'image/webp' : 'application/octet-stream';
    const out = { bytes, type };
    if (avImgCache.size > 80) avImgCache.clear();
    avImgCache.set(sha, out);
    return out;
}

// ── Ruletas de la Tienda (base de datos: shop/roulettes.json) ──
/*
 *   shop/roulettes.json  { v: 1, updatedAt, by, roulettes: [{ id, name, desc, items: [{ id, weight }], cost, spins,
 *                          startsAt, endsAt }] }
 * Cada ruleta mezcla cosméticos de cualquier tipo (también exclusivos). cost: Rombos por giro (0 = gratis);
 * spins: giros por cuenta; startsAt / endsAt: cuándo aparece y desaparece de la tienda (0 = sin límite).
 * El giro lo hace el SERVIDOR (POST /api/roulette/spin): comprueba fechas, giros y saldo, cobra, elige el premio
 * entre los que el jugador aún NO tiene (lo que ya tiene no cuenta) y se lo da. Lo que lleva cada cuenta está en
 * su rewards.json → roulettes: { <id>: { n: giros, got: [premios], at } }.
 * Sin shop/roulettes.json (catálogos v2) vale la Ruleta de títulos de siempre (títulos con roulette:true).
 */
const ROULETTES_FILE = 'shop/roulettes.json';
const RID_RE = /^[a-z0-9-]{2,40}$/;
const LEGACY_RID = 'titulos-2026-12';
const legacyRoulette = (ids) => ({ id: LEGACY_RID, name: 'Ruleta de títulos', desc: 'Un giro gratis por cuenta: te tocará uno de estos títulos exclusivos.', items: ids.map((id) => ({ id, weight: 1 })), cost: 0, spins: 1, startsAt: 0, endsAt: 0 });
/** Ruletas saneadas. known(id): si el cosmético existe (si se pasa, los que no existan son error). */
function sanitizeRoulettes(j, { known = null } = {}) {
    j = isObj(j) ? j : {};
    const errors = [], roulettes = [], seen = new Set();
    for (const r0 of Array.isArray(j.roulettes) ? j.roulettes.slice(0, 60) : []) {
        const r = isObj(r0) ? r0 : {}, id = String(r.id || '');
        const bad = (m) => errors.push(`${id || '(sin id)'}: ${m}`);
        if (!RID_RE.test(id) || seen.has(id)) { bad('id no válido o repetido'); continue; }
        const name = cleanText(r.name, 40);
        if (!name) { bad('falta el nombre'); continue; }
        const items = [], ids = new Set();
        for (const x of Array.isArray(r.items) ? r.items.slice(0, 40) : []) {
            const iid = isObj(x) ? String(x.id || '') : String(x || '');
            if (!COSMETIC_RE.test(iid) || ids.has(iid)) continue;
            if (known && !known(iid)) { bad(`el cosmético ${iid} no existe`); continue; }
            ids.add(iid); items.push({ id: iid, weight: Math.max(1, Math.min(1000, clampInt(isObj(x) ? x.weight : 1, 1000) || 1)) });
        }
        if (!items.length) { bad('elige al menos un premio'); continue; }
        const startsAt = clampInt(r.startsAt, 1e13), endsAt = clampInt(r.endsAt, 1e13);
        if (endsAt && endsAt <= startsAt) { bad('la fecha de fin tiene que ser posterior al inicio'); continue; }
        seen.add(id);
        roulettes.push({ id, name, desc: cleanText(r.desc, 160), items, cost: Math.min(100000, clampInt(r.cost, 100000)), spins: Math.max(1, Math.min(100, clampInt(r.spins, 100) || 1)), startsAt, endsAt });
    }
    return { file: { v: 1, updatedAt: clampInt(j.updatedAt, 1e13), by: cleanText(j.by, 24), roulettes }, errors };
}
let roulettesState = null;     // { at, sha, list, db }
/** Ruletas vigentes en la base de datos (caché de 60 s) o la de títulos de siempre si aún no hay archivo. */
async function loadRoulettes(env, fresh = false) {
    if (!fresh && roulettesState && Date.now() - roulettesState.at < CATALOG_TTL && roulettesState.cat === CAT) return roulettesState;
    try {
        const f = await getFile(env, ROULETTES_FILE);
        const all = f ? sanitizeRoulettes(f.json).file : null;
        // Sólo premios que existen en el catálogo
        const list = (all ? all.roulettes : CAT.roulette.length ? [legacyRoulette(CAT.roulette)] : [])
            .map((r) => ({ ...r, items: r.items.filter((x) => cosmeticInfo(x.id)) })).filter((r) => r.items.length);
        roulettesState = { at: Date.now(), sha: f ? f.sha : null, list, all, db: !!f, cat: CAT, prizes: new Set(list.flatMap((r) => r.items.map((x) => x.id))) };
    } catch (e) { if (!roulettesState) throw e; roulettesState.at = Date.now() - CATALOG_TTL / 2; }
    return roulettesState;
}
/** Estado de las ruletas de una cuenta ({ id: { n, got, at } }), con el giro de la ruleta de títulos antigua. */
function rouletteSpins(rw) {
    const out = {};
    for (const [id, v] of Object.entries(isObj(rw && rw.roulettes) ? rw.roulettes : {}).slice(0, 200)) {
        if (!RID_RE.test(id) || !isObj(v)) continue;
        out[id] = { n: Math.min(100, clampInt(v.n, 100)), got: (Array.isArray(v.got) ? v.got : []).filter((x) => typeof x === 'string' && COSMETIC_RE.test(x)).slice(0, 100), at: clampInt(v.at, 1e13) };
    }
    const old = rw && isObj(rw.roulette) && typeof rw.roulette.id === 'string' ? rw.roulette : null;
    if (old && !out[LEGACY_RID]) out[LEGACY_RID] = { n: 1, got: [old.id], at: clampInt(old.at, 1e13) };
    return out;
}
const secureRandom = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; };
/** Un giro (lo hace el servidor). Cobra, da el premio y lo apunta. Devuelve { id, name }. */
function spinRoulette(rw, ro, now = Date.now(), rand = secureRandom) {
    if (ro.startsAt && now < ro.startsAt) throw new HttpError(409, 'Esta ruleta aún no ha empezado.');
    if (ro.endsAt && now >= ro.endsAt) throw new HttpError(409, 'Esta ruleta ya ha terminado.');
    rw.earned = clampInt(rw.earned, 1e9); rw.rombos = clampInt(rw.rombos, 1e9);
    rw.spent = rw.spent !== undefined ? clampInt(rw.spent, 1e9) : Math.max(0, rw.earned - rw.rombos);
    rw.rombos = Math.max(0, rw.earned - rw.spent);
    const c = rw.cosmetics = isObj(rw.cosmetics) ? rw.cosmetics : { owned: [], equipped: {} };
    c.owned = Array.isArray(c.owned) ? c.owned : []; c.equipped = isObj(c.equipped) ? c.equipped : {};
    c.acquired = isObj(c.acquired) ? c.acquired : {}; c.revoked = Array.isArray(c.revoked) ? c.revoked : [];
    const spins = rw.roulettes = rouletteSpins(rw);
    const st = spins[ro.id] || { n: 0, got: [], at: 0 };
    if (st.n >= ro.spins) throw new HttpError(409, ro.spins === 1 ? 'Ya has girado esta ruleta.' : `Ya has usado tus ${ro.spins} giros de esta ruleta.`);
    // Lo que ya tienes no cuenta para el giro
    const pool = ro.items.filter((x) => cosmeticInfo(x.id) && !c.owned.includes(x.id));
    if (!pool.length) throw new HttpError(409, 'Ya tienes todos los premios de esta ruleta.');
    if (ro.cost > rw.rombos) throw new HttpError(400, `Te faltan ${ro.cost - rw.rombos} Rombos para girar.`);
    const total = pool.reduce((n, x) => n + x.weight, 0);
    let t = rand() * total, pick = pool[pool.length - 1];
    for (const x of pool) { if (t < x.weight) { pick = x; break; } t -= x.weight; }
    if (ro.cost) {
        rw.spent += ro.cost; rw.rombos = rw.earned - rw.spent;
        rw.log = [{ at: now, n: -ro.cost, why: `Ruleta: ${ro.name}`.slice(0, 60) }].concat(Array.isArray(rw.log) ? rw.log : []).slice(0, 30);
    }
    c.owned.push(pick.id);
    c.acquired[pick.id] = { at: now, via: 'roulette' };
    c.revoked = c.revoked.filter((x) => x !== pick.id);
    if (isObj(c.via)) delete c.via[pick.id];
    spins[ro.id] = { n: st.n + 1, got: st.got.concat(pick.id).slice(-100), at: now };
    return { id: pick.id };
}

/** Títulos con roulette:true (catálogos v2): pasan a la Ruleta de títulos de shop/roulettes.json como exclusivos. */
function legacyRouletteItems(items) {
    const ids = [];
    for (const x of items) if (x.roulette) { ids.push(x.id); delete x.roulette; delete x.earn; delete x.shop; x.exclusive = true; }
    return ids;
}
/** Quita de las ruletas los premios que ya no existen en el catálogo. */
async function pruneRoulettes(env, by) {
    const f = await getFile(env, ROULETTES_FILE);
    if (!f) { roulettesState = null; return; }
    const file = sanitizeRoulettes(f.json).file;
    let changed = false;
    for (const r of file.roulettes) { const n = r.items.length; r.items = r.items.filter((x) => cosmeticInfo(x.id)); if (r.items.length !== n) changed = true; }
    if (changed) {
        file.roulettes = file.roulettes.filter((r) => r.items.length);
        file.updatedAt = Date.now(); file.by = by;
        await putFile(env, ROULETTES_FILE, file, f.sha, `ruletas: sin los cosméticos que ya no existen (${by})`);
    }
    roulettesState = null;
}
/** Quita un cosmético eliminado de una cuenta y le devuelve su precio actual (sin pasar por el control: lo decide el administrador). */
function removeCosmetic(r, it, by, now = Date.now()) {
    r.earned = clampInt(r.earned, 1e9); r.rombos = clampInt(r.rombos, 1e9);
    r.spent = r.spent !== undefined ? clampInt(r.spent, 1e9) : Math.max(0, r.earned - r.rombos);
    const c = r.cosmetics = isObj(r.cosmetics) ? r.cosmetics : { owned: [], equipped: {} };
    c.owned = (Array.isArray(c.owned) ? c.owned : []).filter((x) => x !== it.id);
    c.equipped = isObj(c.equipped) ? c.equipped : {};
    for (const k of Object.keys(c.equipped)) if (c.equipped[k] === it.id) c.equipped[k] = '';
    if (isObj(c.acquired)) delete c.acquired[it.id];
    if (isObj(c.via)) delete c.via[it.id];
    if (Array.isArray(c.revoked)) c.revoked = c.revoked.filter((x) => x !== it.id);
    const price = it.price || 0;
    if (price) {
        r.earned += price; r.rombos = r.earned - r.spent;
        r.log = [{ at: now, n: price, why: `Reembolso: ${it.name}`.slice(0, 60) }].concat(Array.isArray(r.log) ? r.log : []).slice(0, 30);
    }
    r.audit = [{ at: now, by, what: `cosmético eliminado ${it.id}${price ? ` · +${price} Rombos` : ''}` }].concat(Array.isArray(r.audit) ? r.audit : []).slice(0, AUDIT_MAX);
}

// ── Banners de la página de Inicio (base de datos: banners/) ──
/*
 *   banners/index.json        { v: 1, updatedAt, by, banners: [{ id, on }] }   (orden del carrusel)
 *   banners/<id>.html|.css|.svg   contenido de cada diapositiva (lo único que se edita en el panel)
 * El HTML admite marcadores {{…}} que rellena la web (reto de hoy, último juego, ruleta…; ver src/ui/banners.js).
 * El CSS se limita solo a su banner (la web antepone .nh-bn-<id> a cada selector). Todo se sanea al guardar.
 */
const BANNERS_DIR = 'banners';
const BANNER_ID_RE = /^[a-z0-9-]{2,24}$/;
const BANNER_KEYS = new Set(['saludo', 'jugador', 'decoracion', 'logo3d', 'svg',
    'reto.titulo', 'reto.texto', 'reto.enlace', 'reto.ficha', 'reto.emoji', 'reto.nombre',
    'juego.nombre', 'juego.texto', 'juego.enlace', 'juego.ficha', 'juego.emoji', 'juego.etiqueta', 'juego.boton',
    'ruleta.nombre', 'ruleta.descripcion', 'ruleta.texto', 'ruleta.coste', 'ruleta.tiradas', 'ruleta.premios', 'ruleta.premio', 'ruleta.boton', 'ruleta.termina']);
const BANNER_FLAGS = new Set(['ruleta.girada', 'ruleta.completada', 'ruleta.gratis']);
const BANNER_TAGS = new Set(['div', 'span', 'p', 'b', 'strong', 'i', 'em', 'small', 'h2', 'h3', 'h4', 'a', 'br', 'ul', 'ol', 'li', 'img', 'mark', 'u', 's', 'sup', 'sub', 'hr']);
/** null si el HTML de un banner es válido. Sin scripts, eventos, iframes ni enlaces fuera de la web. */
function bannerHtmlProblem(html) {
    if (typeof html !== 'string' || !html.trim()) return 'vacío';
    if (html.length > 20000) return 'demasiado largo';
    // Marcadores: sólo los conocidos; bloques {{#x}}…{{/x}} y {{^x}}…{{/x}} bien cerrados
    const stack = [];
    for (const m of html.matchAll(/\{\{\s*([#^/]?)\s*([a-z0-9.:A-Z-]+)\s*\}\}/g)) {
        const [, op, key] = m;
        if (op) {
            if (!BANNER_FLAGS.has(key)) return `bloque desconocido: {{${op}${key}}}`;
            if (op === '/') { if (stack.pop() !== key) return `bloque mal cerrado: {{/${key}}}`; } else stack.push(key);
        } else if (!BANNER_KEYS.has(key) && !/^icono\.[a-zA-Z][a-zA-Z0-9]{1,30}$/.test(key)) return `marcador desconocido: {{${key}}}`;
    }
    if (stack.length) return `falta cerrar {{/${stack.pop()}}}`;
    const s = html.replace(/\{\{[^}]*\}\}/g, 'x').replace(/<!--[\s\S]*?-->/g, '');
    if (/<!|<\?|\{\{|\}\}/.test(s)) return 'contenido no permitido';
    const tagRe = /<\/?([A-Za-z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*\/?>/g;
    let pos = 0, m;
    while ((m = tagRe.exec(s))) {
        if (s.slice(pos, m.index).includes('<')) return 'etiqueta mal formada';
        pos = tagRe.lastIndex;
        const tag = m[1].toLowerCase();
        if (!BANNER_TAGS.has(tag)) return `etiqueta no permitida: <${m[1]}>`;
        const attrRe = /([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;
        let a;
        while ((a = attrRe.exec(m[2] || ''))) {
            const name = a[1].toLowerCase(), v = a[2] !== undefined ? a[2] : a[3] || '';
            if (/^on/.test(name)) return `atributo no permitido: ${a[1]}`;
            if (!(['class', 'style', 'href', 'title', 'alt', 'src', 'role', 'width', 'height', 'loading'].includes(name) || /^(aria|data)-[a-z0-9-]+$/.test(name))) return `atributo no permitido: ${a[1]}`;
            if (/[<]|javascript:|expression\(|@import|url\(/i.test(v)) return `valor no permitido en ${a[1]}`;
            if (name === 'href' && !/^(#(\/[A-Za-z0-9/_.-]*)?|x)$/.test(v)) return 'los enlaces sólo pueden ir a páginas de la web (#/…)';
            if (name === 'src' && !/^data:image\/(?:png|webp|jpeg|gif);base64,[A-Za-z0-9+/]+=*$/.test(v)) return 'las imágenes tienen que ir incrustadas (data:image)';
            if (name === 'style' && !/^(\s*--[a-z0-9-]+\s*:\s*[^;{}<>]*;?\s*)*$/.test(v)) return 'style sólo admite variables (--color: …); el resto va en el CSS';
        }
    }
    if (s.slice(pos).includes('<')) return 'etiqueta mal formada';
    return null;
}
/** null si el CSS de un banner es válido (después se limita solo a su banner). */
function bannerCssProblem(css) {
    if (typeof css !== 'string' || !css.trim()) return null;
    if (css.length > 12000) return 'demasiado largo';
    if (/[<\\@]|javascript:|expression\(|behavior|-moz-binding/i.test(css)) return 'contiene algo no permitido (<, @, \\, javascript…)';
    if (/url\(\s*(?!["']?(?:#|data:image\/))/i.test(css)) return 'url() sólo puede ser #id o una imagen data:';
    const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const r of body.split('}').map((x) => x.trim()).filter(Boolean)) {
        const i = r.indexOf('{');
        if (i < 1 || r.indexOf('{', i + 1) >= 0) return 'reglas mal formadas';
    }
    return null;
}
let bannersState = null;       // { at, sig, list: [{ id, on, html, css, svg }] }
/** Banners de la base de datos (sólo los lee el panel al regenerar bundle.json). null si aún no hay. */
async function loadBanners(env) {
    const listing = await listDir(env, BANNERS_DIR);
    if (!listing || !listing.some((f) => f.name === 'index.json')) { bannersState = null; return null; }
    const shas = new Map(listing.map((f) => [f.name, freshSha(`${BANNERS_DIR}/${f.name}`, f.sha)]));
    const idx = await getBlob(env, shas.get('index.json'));
    const list = [];
    for (const b of isObj(idx) && Array.isArray(idx.banners) ? idx.banners : []) {
        if (!isObj(b) || !BANNER_ID_RE.test(b.id || '') || list.some((x) => x.id === b.id)) continue;
        const text = async (ext) => (shas.has(`${b.id}.${ext}`) ? (await getBlobText(env, shas.get(`${b.id}.${ext}`))) || '' : '');
        const o = { id: b.id, on: b.on !== false, html: await text('html'), css: await text('css'), svg: await text('svg') };
        if (bannerHtmlProblem(o.html) || bannerCssProblem(o.css) || (o.svg.trim() && svgProblem(o.svg))) continue;
        list.push(o);
    }
    const sig = await blobSha([...shas].filter(([n]) => n === 'index.json' || /\.(html|css|svg)$/.test(n)).map(([n, s]) => `${n}:${s}`).sort().join('\n'));
    bannersState = { at: Date.now(), sig, list };
    return bannersState;
}

// ── Catálogo completo para la web (fichas + dibujos SVG + iconos + ruletas + banners) ──
/*
 * cosmetics/bundle.json = todo lo que la web necesita en un solo archivo (lo escribe el panel al guardar; no se edita
 * a mano). Así servir /api/cosmetics cuesta 1-2 lecturas a GitHub y no una por archivo (Cloudflare limita las
 * subpeticiones). src = firmas de lo que se usó (catálogo, iconos, ruletas y banners): si alguna cambia, se rehace.
 * La web manda ?v=<versión que ya tiene>: si no ha cambiado se responde { unchanged: true } (unos bytes).
 */
const BUNDLE_FILE = 'cosmetics/bundle.json';
let bundleState = null;        // { at, key, json }
/** { v, version, updatedAt, items, retired, svg, avatars?, roulettes?, banners? } o null si aún no hay catálogo. */
async function cosmeticsBundle(env, fresh = false) {
    const st = await loadCatalog(env, fresh);
    if (!st.cat) return null;
    if (!fresh && bundleState && bundleState.cat === st.sha && Date.now() - bundleState.at < CATALOG_TTL) return bundleState.json;
    const f = await getFile(env, BUNDLE_FILE);
    const b = f && isObj(f.json) ? f.json : {};
    const wanted = new Set(st.cat.items.filter((x) => x.svg).map((x) => x.id));
    const svg = {};
    for (const [id, text] of Object.entries(isObj(b.svg) ? b.svg : {})) if (wanted.has(id) && typeof text === 'string' && !svgProblem(text)) svg[id] = text;
    const version = `${st.sha.replace(/^v3:/, '').slice(0, 12)}.${f ? f.sha.slice(0, 12) : 'x'}`;
    const json = { v: 3, version, updatedAt: st.cat.updatedAt, items: st.cat.items, retired: st.cat.retired, svg,
        ...(isObj(b.avatars) ? { avatars: b.avatars } : {}), ...(Array.isArray(b.roulettes) ? { roulettes: b.roulettes } : {}), ...(Array.isArray(b.banners) ? { banners: b.banners } : {}) };
    bundleState = { at: Date.now(), cat: st.sha, json };
    return json;
}
/** Firmas de lo que entra en bundle.json (para saber si está al día). */
async function bundleSources(env) {
    const [cat, av, ro] = await Promise.all([loadCatalog(env, true), loadAvatars(env, true), loadRoulettes(env, true)]);
    const bn = await loadBanners(env);
    return { cat: cat.sha, av: av.sha || '', ro: ro.sha || '', bn: bn ? bn.sig : '' };
}
/** Rehace bundle.json con el catálogo, sus dibujos, los iconos de serie, las ruletas y los banners. */
async function writeBundle(env, by) {
    const st = await loadCatalog(env, true);
    if (!st.cat) return false;
    const files = new Map(((await listDir(env, SVG_DIR)) || []).filter((f) => f.name.endsWith('.svg')).map((f) => [f.name.slice(0, -4), f.sha]));
    const svg = await currentSvgs(env, st.cat.items.filter((x) => x.svg && files.has(x.id)).map((x) => x.id), files);
    for (const [id, text] of Object.entries(svg)) if (svgProblem(text)) delete svg[id];
    const src = await bundleSources(env);
    const avatars = avatarsState && avatarsState.cat;
    const ro = roulettesState && roulettesState.all;
    const bn = bannersState ? bannersState.list : null;
    const text = serialize({ v: 3, src, updatedAt: st.cat.updatedAt, items: st.cat.items, retired: st.cat.retired, svg,
        ...(avatars ? { avatars: { default: avatars.default, collections: avatars.collections, avatars: avatars.avatars } } : {}),
        ...(ro ? { roulettes: ro.roulettes.map((r) => ({ ...r, items: r.items.filter((x) => cosmeticInfo(x.id)) })).filter((r) => r.items.length) } : (roulettesState && roulettesState.list.length ? { roulettes: roulettesState.list } : {})),
        ...(bn ? { banners: bn } : {}) });
    for (let attempt = 0; attempt < 5; attempt++) {
        const cur = ((await listDir(env, CATALOG_DIR)) || []).find((x) => x.name === 'bundle.json');
        try { await putText(env, BUNDLE_FILE, text, cur ? freshSha(BUNDLE_FILE, cur.sha) : null, `catálogo para la web (${by})`); break; }
        catch (e) { if (!(e instanceof Conflict) || attempt === 4) throw e; await backoff(attempt); }
    }
    bundleState = null;
    return true;
}
/** Dibujos actuales: los del bundle si coinciden con su .svg y, si no, leídos de cosmetics/svg/ (sólo panel). */
async function currentSvgs(env, ids, files) {
    const f = await getFile(env, BUNDLE_FILE), out = {};
    const have = f && isObj(f.json) && isObj(f.json.svg) ? f.json.svg : {};
    for (const id of ids) {
        if (typeof have[id] === 'string' && files.get(id) && files.get(id) === await blobSha(have[id])) out[id] = have[id];
        else if (files.has(id)) { const text = await getBlobText(env, files.get(id)); if (text) out[id] = text; }
    }
    return out;
}

/** Giro guardado de la Ruleta de títulos antigua ({ at, id }) o null (se conserva tal cual: lo migra rouletteSpins). */
function rouletteOf(v) {
    return isObj(v) && typeof v.id === 'string' && COSMETIC_RE.test(v.id) ? { at: clampInt(v.at, 1e13), id: v.id } : null;
}

const utcDay = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
const dayNum = (k) => (DAY_RE.test(k || '') ? Math.floor(Date.parse(k + 'T00:00:00Z') / 864e5) : null);
const AUDIT_MAX = 60;

/**
 * Compara lo que manda el cliente (next) con lo guardado (prev) y deja sólo lo que se puede justificar:
 *   · Rombos: lo ganado y lo gastado nunca bajan; lo ganado sube como mucho el doble del tope diario por día (UTC)
 *     más los reembolsos de cosméticos retirados; el saldo es siempre ganado − gastado.
 *   · Cosméticos: sólo ids del catálogo; los de pago nuevos tienen que estar pagados (lo gastado sube al menos su
 *     precio) salvo que también sean premios; lo retirado por un administrador sólo vuelve comprándolo;
 *     nunca se pierden cosméticos (se une con lo guardado); lo equipado tiene que ser propio y del tipo correcto.
 *   · Racha de Nexito: la racha y los días cuidados suben como mucho un día por cada día que avanza «último día»,
 *     que no puede estar en el futuro.
 * Devuelve { rewards, notes } (notes = correcciones hechas, que se apuntan en el registro de control).
 */
function controlRewards(prev, next, now = Date.now()) {
    const notes = [], today = utcDay(now);
    const p = isObj(prev) ? prev : {}, n = isObj(next) ? next : {};
    if (!Object.keys(n).length) return { rewards: p, notes };   // el cliente no manda recompensas: se queda lo guardado
    const fresh = p.earned === undefined && p.rombos === undefined;   // primera vez que el servidor ve recompensas
    const out = { ...n };

    // ── Cosméticos retirados que tenía guardados: se convierten o se reembolsan (como hace el cliente) ──
    const pc = isObj(p.cosmetics) ? p.cosmetics : {}, nc = isObj(n.cosmetics) ? n.cosmetics : {};
    const prevOwnedRaw = Array.isArray(pc.owned) ? pc.owned.filter((x) => typeof x === 'string') : [];
    let refund = 0;
    const converted = [];
    for (const id of prevOwnedRaw) {
        const to = CAT.retired[id];
        if (typeof to === 'number') refund += to; else if (typeof to === 'string') converted.push(to);
    }

    // ── Rombos ──
    const pEarned = clampInt(p.earned, 1e9), pRombos = clampInt(p.rombos, 1e9);
    const pSpent = p.spent !== undefined ? clampInt(p.spent, 1e9) : Math.max(0, pEarned - pRombos);
    let nEarned = clampInt(n.earned, 1e9);
    let nSpent = n.spent !== undefined ? clampInt(n.spent, 1e9) : Math.max(0, nEarned - clampInt(n.rombos, 1e9));
    const srv = isObj(p.srv) && p.srv.day === today ? { day: today, earned: clampInt(p.srv.earned, 1e9) } : { day: today, earned: 0 };
    let earned, spent;
    if (fresh) { earned = nEarned; spent = Math.min(nSpent, nEarned); }
    else {
        let gain = Math.max(0, nEarned - pEarned);
        const allow = Math.max(0, 2 * DAILY_ROMBOS - srv.earned) + refund;
        if (gain > allow) { notes.push(`Rombos ganados recortados: +${gain} → +${allow}`); gain = allow; }
        srv.earned += gain;
        earned = pEarned + gain;
        if (nSpent < pSpent) nSpent = pSpent;      // lo gastado nunca baja (p. ej. datos de otro dispositivo)
        spent = nSpent;
    }
    if (spent > earned) { notes.push(`Gasto mayor que lo ganado (${spent} > ${earned})`); spent = earned; }
    out.earned = earned; out.spent = spent; out.rombos = earned - spent; out.srv = srv;

    // ── Cosméticos ──
    const acquired = isObj(pc.acquired) ? { ...pc.acquired } : {};
    const revoked = new Set(Array.isArray(pc.revoked) ? pc.revoked.filter((x) => typeof x === 'string') : []);
    const owned = [];
    const have = new Set();
    const keep = (id, via) => { if (have.has(id) || !cosmeticInfo(id)) return; have.add(id); owned.push(id); if (!acquired[id]) acquired[id] = { at: now, via }; };
    for (const id of prevOwnedRaw) if (CAT.retired[id] === undefined) keep(id, 'migrated');
    for (const id of converted) keep(id, 'migrated');
    let paid = fresh ? Infinity : Math.max(0, spent - pSpent);
    const via = isObj(nc.via) ? nc.via : {};
    // Ruletas: los giros los hace y los apunta el servidor (POST /api/roulette/spin); el cliente no los decide
    out.roulette = rouletteOf(p.roulette);
    out.roulettes = rouletteSpins(p);
    const prizes = roulettesState ? roulettesState.prizes : new Set(CAT.roulette);
    for (const id of Array.isArray(nc.owned) ? nc.owned : []) {
        if (have.has(id) || typeof id !== 'string') continue;
        const info = cosmeticInfo(id);
        if (!info) continue;
        if (fresh && !revoked.has(id) && !CAT.roulette.includes(id)) { keep(id, 'migrated'); continue; }
        // Los premios de ruleta sólo llegan girando (o comprándolos, si además están a la venta)
        const mustPay = revoked.has(id) || via[id] === 'shop' || !CAT.earn.has(id) || prizes.has(id);
        if (!mustPay) { keep(id, 'earned'); continue; }
        if (info[1] > 0 && !CAT.nosale.has(id) && paid >= info[1]) { paid -= info[1]; revoked.delete(id); keep(id, 'shop'); continue; }
        notes.push(prizes.has(id) ? `Premio de ruleta no justificado: ${id}` : `Cosmético sin pagar descartado: ${id}`);
    }
    const eq = {};
    const neq = isObj(nc.equipped) ? nc.equipped : {};
    for (const [k, v] of Object.entries(neq).slice(0, 20)) {
        if (!KEY_RE.test(k)) continue;
        if (v === '') { eq[k] = ''; continue; }
        const info = cosmeticInfo(v);
        if (info && have.has(v) && info[0] === k && k !== 'avatar') eq[k] = v;
        else notes.push(`Equipado no válido: ${k} = ${String(v).slice(0, 40)}`);
    }
    for (const id of Object.keys(acquired)) if (!have.has(id)) delete acquired[id];
    out.cosmetics = { owned, equipped: eq, via: Object.fromEntries(owned.filter((id) => typeof via[id] === 'string').map((id) => [id, via[id].slice(0, 12)])), acquired, revoked: [...revoked].slice(0, 200) };

    // ── Racha de Nexito ──
    if (isObj(n.pet) && isObj(p.pet) && isObj(p.pet.streak) && !fresh) {
        const ps = p.pet.streak, ns = isObj(n.pet.streak) ? { ...n.pet.streak } : {};
        const pd = dayNum(ps.last), max = dayNum(today) + 1;
        let nd = dayNum(ns.last);
        const pet = { ...n.pet };
        if (nd !== null && nd > max) { notes.push(`Racha con fecha futura (${ns.last})`); ns.last = ps.last || ''; nd = pd; }
        if (pd !== null && (nd === null || nd < pd)) {
            // El cliente trae una racha más antigua que la guardada (otro dispositivo): manda la guardada
            Object.assign(ns, { count: clampInt(ps.count, 4000), last: ps.last, best: Math.max(clampInt(ps.best, 4000), clampInt(ns.best, 4000)) });
            nd = pd;
        }
        const steps = pd === null ? 1 : Math.max(0, nd - pd);
        const capCount = clampInt(ps.count, 4000) + steps;
        if (clampInt(ns.count, 4000) > capCount) { notes.push(`Racha recortada: ${ns.count} → ${capCount}`); ns.count = capCount; }
        const capDays = clampInt(p.pet.caredDays, 4000) + steps;
        if (clampInt(pet.caredDays, 4000) > capDays) { notes.push(`Días cuidados recortados: ${pet.caredDays} → ${capDays}`); pet.caredDays = capDays; }
        ns.best = Math.max(clampInt(ps.best, 4000), Math.min(clampInt(ns.best, 4000), Math.max(clampInt(ps.best, 4000), clampInt(ns.count, 4000))));
        pet.streak = ns;
        out.pet = pet;
    }

    // Registro de control (sólo lo escribe el servidor)
    const audit = Array.isArray(p.audit) ? p.audit.filter(isObj).slice(0, AUDIT_MAX) : [];
    if (notes.length) audit.unshift({ at: now, by: 'control', what: notes.join(' · ').slice(0, 400) });
    out.audit = audit.slice(0, AUDIT_MAX);
    return { rewards: out, notes };
}

const PET_STAGES = [[365, 'legend'], [100, 'gold'], [30, 'pro'], [7, 'nexito'], [3, 'baby'], [0, 'egg']];
const bestTime = (t) => (t === null || t === undefined || !Number.isFinite(Number(t)) || Number(t) < 0 ? null : Math.floor(Number(t)));
const modeStats = (m) => ({ played: clampInt(m && m.played, 1e9), wins: clampInt(m && m.wins, 1e9), bestScore: clampInt(m && m.bestScore, 1e9), bestTime: bestTime(m && m.bestTime) });

function summarize(rec) {
    const d = rec.data, stats = {};
    let played = 0, wins = 0;
    for (const g of Object.keys(d.stats).filter((k) => KEY_RE.test(k) && isObj(d.stats[k])).slice(0, 48)) {
        const gs = d.stats[g], byMode = {};
        for (const m of Object.keys(isObj(gs.byMode) ? gs.byMode : {}).filter((k) => KEY_RE.test(k)).slice(0, 12)) byMode[m] = modeStats(gs.byMode[m]);
        stats[g] = { ...modeStats(gs), bestStreak: clampInt(gs.bestStreak, 1e9), byMode };
        played += stats[g].played; wins += stats[g].wins;
    }
    const rw = isObj(d.rewards) ? d.rewards : {}, eq = isObj(rw.cosmetics) && isObj(rw.cosmetics.equipped) ? rw.cosmetics.equipped : {};
    const season = isObj(rw.season) ? rw.season : {};
    return {
        id: rec.id, name: rec.name, avatar: avatarId(rec.avatar), color: rec.color,
        level: d.xp.level, totalXP: d.xp.total, played, wins,
        achievements: Object.keys(d.achievements).length, stats,
        // Para la rareza real, los puntos de logro, el escaparate y la meta de comunidad
        ach: Object.keys(d.achievements).filter((k) => ACH_RE.test(k)).slice(0, 400),
        points: clampInt(rw.points, 1e7),
        showcase: (Array.isArray(rw.showcase) ? rw.showcase : []).filter((x) => typeof x === 'string' && ACH_RE.test(x)).slice(0, 3),
        title: typeof eq.title === 'string' && COSMETIC_RE.test(eq.title) ? eq.title : '',
        frame: typeof eq.frame === 'string' && COSMETIC_RE.test(eq.frame) ? eq.frame : '',
        banner: typeof eq.banner === 'string' && /^bn-/.test(eq.banner) && COSMETIC_RE.test(eq.banner) ? eq.banner : '',
        season: { id: clampInt(season.id, 9999), played: clampInt(season.played, 1e6) },
        // Nexito: mejor racha, racha actual, fase y sombrero (perfil, ranking de rachas y «visitar»)
        pet: (() => {
            const p = isObj(rw.pet) ? rw.pet : {}, s = isObj(p.streak) ? p.streak : {}, days = clampInt(p.caredDays, 4000);
            const hat = typeof eq['pet-hat'] === 'string' && COSMETIC_RE.test(eq['pet-hat']) ? eq['pet-hat'] : '';
            const dome = typeof eq['pet-dome'] === 'string' && COSMETIC_RE.test(eq['pet-dome']) ? eq['pet-dome'] : '';
            return { name: typeof p.name === 'string' ? p.name.slice(0, 16) : 'Nexito', best: clampInt(s.best, 4000), count: clampInt(s.count, 4000),
                days, stage: PET_STAGES.find(([n]) => days >= n)[1], hat, dome, hidden: !!p.hidden };
        })()
    };
}

// ── Ranking (leaderboard.json) ──────────────────────────────
let lbCache = null;       // { json, sha } última versión conocida (se valida con el sha al escribir)
let lbPublic = null;      // { at, json } caché de lectura pública

async function updateLeaderboard(env, id, summary, label) {
    for (let attempt = 0; attempt < 5; attempt++) {
        try {
            if (!lbCache) lbCache = (await getFile(env, 'leaderboard.json')) || { json: { updatedAt: 0, players: {} }, sha: null };
            const players = { ...lbCache.json.players };
            if (summary) players[id] = summary; else delete players[id];
            if (JSON.stringify(players[id] || null) === JSON.stringify(lbCache.json.players[id] || null)) return;   // sin cambios
            const json = { updatedAt: Date.now(), players };
            const sha = await putFile(env, 'leaderboard.json', json, lbCache.sha, `ranking: ${label}`);
            lbCache = { json, sha }; lbPublic = null;
            return;
        } catch (e) {
            if (!(e instanceof Conflict)) { lbCache = null; console.warn('ranking:', e.message); return; }
            lbCache = null;
            await backoff(attempt);
        }
    }
    console.warn('ranking: demasiados conflictos');
}

// ── Cuentas ─────────────────────────────────────────────────
const publicUser = (r, env) => ({ id: r.id, name: r.name, avatar: avatarId(r.avatar), color: r.color, createdAt: r.createdAt, recovery: !!r.recovery, ...(env && isAdminName(env, r.name) ? { admin: true } : {}) });
const newData = () => ({ v: 2, xp: { level: 1, xp: 0, total: 0 }, stats: {}, history: [], achievements: {}, settings: {},
    meta: { playTime: 0, daysPlayed: 0, dayStreak: 0, bestDayStreak: 0, lastDay: null }, saves: {} });

function cleanProfile(avatar, color) {
    return {
        avatar: avatarId(avatar),
        color: typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color.toLowerCase() : '#6c5ce7'
    };
}
function validateName(name) {
    if (typeof name !== 'string' || !NAME_RE.test(name)) throw new HttpError(400, 'El usuario debe tener 3–16 caracteres: letras, números, guion o guion bajo.');
    if (RESERVED.includes(name.toLowerCase())) throw new HttpError(400, 'Ese nombre está reservado.');
}
function validatePassword(pw) {
    if (typeof pw !== 'string' || pw.length < 6 || pw.length > 64) throw new HttpError(400, 'La contraseña debe tener entre 6 y 64 caracteres.');
}

// ── Carpeta de usuario: users/<nombre>/{account,progress,stats,…}.json ──
// wallet (Rombos), cosmetics (cosméticos) y streak (Nexito y su racha) van antes que rewards: si un guardado se corta a
// medias, al leer mandan sobre los mismos campos que pudiera tener un rewards.json antiguo.
const DATA_FILES = ['progress', 'stats', 'achievements', 'history', 'settings', 'saves', 'wallet', 'cosmetics', 'streak', 'rewards'];
const WALLET_KEYS = ['rombos', 'earned', 'spent', 'day', 'srv', 'log', 'audit'];
const userDir = (lname) => `users/${lname}`;
const filePath = (lname, f) => `${userDir(lname)}/${f}.json`;
const userCache = new Map();     // lname → { archivo: { sha, json } } (se valida con el sha del listado)

function splitData(d, updatedAt) {
    const rw = isObj(d.rewards) ? { ...d.rewards } : {}, wallet = {};
    for (const k of WALLET_KEYS) if (rw[k] !== undefined) { wallet[k] = rw[k]; delete rw[k]; }
    const cosmetics = isObj(rw.cosmetics) ? rw.cosmetics : { owned: [], equipped: {} }, streak = isObj(rw.pet) ? rw.pet : {};
    delete rw.cosmetics; delete rw.pet;
    return { progress: { v: d.v, xp: d.xp, meta: d.meta, updatedAt }, stats: d.stats, achievements: d.achievements,
        history: d.history, settings: d.settings, saves: d.saves, wallet, cosmetics, streak, rewards: rw };
}
function joinData(f) {
    const base = newData(), g = (k) => (f[k] ? f[k].json : undefined), p = isObj(g('progress')) ? g('progress') : {};
    return {
        v: p.v || 2, xp: isObj(p.xp) ? p.xp : base.xp, meta: isObj(p.meta) ? p.meta : base.meta,
        stats: isObj(g('stats')) ? g('stats') : {}, achievements: isObj(g('achievements')) ? g('achievements') : {},
        history: Array.isArray(g('history')) ? g('history') : [], settings: isObj(g('settings')) ? g('settings') : {},
        saves: isObj(g('saves')) ? g('saves') : {},
        rewards: (() => {
            // rewards.json (misiones, temporada…) + wallet.json + cosmetics.json + streak.json (las cuentas antiguas lo tenían todo junto)
            const rw = isObj(g('rewards')) ? { ...g('rewards') } : {}, w = g('wallet'), c = g('cosmetics'), s = g('streak');
            if (isObj(w)) for (const k of WALLET_KEYS) if (w[k] !== undefined) rw[k] = w[k];
            if (isObj(c) && Array.isArray(c.owned)) rw.cosmetics = c;
            if (isObj(s) && Object.keys(s).length) rw.pet = s;
            return rw;
        })()
    };
}

/** Abre la carpeta del usuario (sólo el listado). null si la cuenta no existe. */
async function openUser(env, name) {
    const lname = String(name).toLowerCase();
    if (!NAME_RE.test(lname)) return null;
    const listing = await listDir(env, userDir(lname));
    if (!listing || !listing.some((x) => x.name === 'account.json')) return null;
    const shas = {};
    for (const x of listing) shas[x.name.replace(/\.json$/, '')] = freshSha(filePath(lname, x.name.replace(/\.json$/, '')), x.sha);
    for (const f of ['account', ...DATA_FILES]) if (!shas[f]) { const h = freshSha(filePath(lname, f), null); if (h) shas[f] = h; }   // creado hace un momento
    return { lname, shas, loaded: {}, account: null, data: null, updatedAt: 0 };
}
async function readFiles(env, u, names) {
    const cache = userCache.get(u.lname) || {}, out = {};
    await Promise.all(names.map(async (f) => {
        const sha = u.shas[f];
        if (!sha) return;
        if (cache[f] && cache[f].sha === sha) { out[f] = cache[f]; return; }
        // Por blob: el contenido corresponde exactamente al sha del listado (sin lecturas desfasadas)
        const json = await getBlob(env, sha);
        if (json !== null) { out[f] = { sha, json }; return; }
        const got = await getFile(env, filePath(u.lname, f));
        if (got) out[f] = { sha: got.sha, json: got.json };
    }));
    for (const [f, v] of Object.entries(out)) { u.loaded[f] = serialize(v.json); if (v.sha !== u.shas[f]) u.shas[f] = v.sha; }
    userCache.set(u.lname, { ...cache, ...out });
    if (userCache.size > 300) userCache.delete(userCache.keys().next().value);
    return out;
}
async function loadAccount(env, u) {
    const f = await readFiles(env, u, ['account']);
    if (!f.account) throw storageError();
    u.account = f.account.json; return u;
}
async function loadData(env, u) {
    const f = await readFiles(env, u, ['account', ...DATA_FILES]);
    if (!f.account) throw storageError();
    u.account = f.account.json;
    u.data = joinData(f);
    u.updatedAt = (f.progress && f.progress.json.updatedAt) || u.account.createdAt || 0;
    return u;
}
/** Escribe un archivo sólo si su contenido cambió. Lanza Conflict si alguien lo modificó antes. */
async function writeFile(env, u, name, obj, label) {
    const text = serialize(obj);
    // Sin cambios respecto a lo leído → no se escribe (p. ej. guardar datos no reescribe account.json)
    if (u.shas[name] && (u.loaded && u.loaded[name] === text || u.shas[name] === (await blobSha(text)))) return false;
    const sha = await putFile(env, filePath(u.lname, name), obj, u.shas[name] || null, label);
    u.shas[name] = sha;
    const c = userCache.get(u.lname) || {}; c[name] = { sha, json: obj }; userCache.set(u.lname, c);
    return true;
}
async function saveUser(env, u, label) {
    const parts = { account: u.account, ...splitData(u.data, u.updatedAt) };
    for (const name of ['account', ...DATA_FILES]) await writeFile(env, u, name, parts[name], `${label}: ${u.account.name} (${name})`);
}
async function deleteUser(env, u) {
    // account.json se borra el último: si algo falla a medias, la cuenta sigue existiendo y se puede reintentar
    const order = [...DATA_FILES, 'account'].filter((f) => u.shas[f]);
    for (const f of order) await deleteFile(env, filePath(u.lname, f), u.shas[f], `cuenta eliminada: ${u.lname}/${f}`);
    userCache.delete(u.lname);
}

/** Abre la cuenta del token, aplica fn(u) y guarda los archivos que cambien (reintenta si hay conflicto). */
async function mutateUser(env, tok, fn, label) {
    for (let attempt = 0; attempt < 5; attempt++) {
        const u = await openUser(env, tok.n);
        if (!u) throw new HttpError(401, 'Sesión no válida o caducada.');
        await loadData(env, u);
        checkSession(u, tok);
        const out = await fn(u);
        try {
            if (out && out.remove) await deleteUser(env, u); else await saveUser(env, u, label);
            return { u, out };
        } catch (e) {
            if (!(e instanceof Conflict)) throw e;
            userCache.delete(u.lname);
            await backoff(attempt);
        }
    }
    throw new HttpError(409, 'Conflicto al guardar. Inténtalo de nuevo.', { code: 'conflict' });
}
/** La cuenta del token sigue siendo la misma, no está suspendida y no se cerraron sus sesiones. */
function checkSession(u, tok) {
    if (u.account.id !== tok.u) throw new HttpError(401, 'Sesión no válida o caducada.');
    const s = activeSusp(u.account.suspended);
    if (s) throw suspendedError(s);
    if (u.account.tokenVersion !== tok.v) throw new HttpError(401, 'Sesión no válida o caducada.');
}
const summaryOf = (u) => summarize({ ...u.account, data: u.data });

// ── Administración (admin.json) ─────────────────────────────
const adminNames = (env) => String(env.ADMIN_USERS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const isAdminName = (env, n) => adminNames(env).includes(String(n || '').toLowerCase());
/** Suspensión vigente (las temporales caducan solas). */
const activeSusp = (s) => (isObj(s) && (!s.until || s.until > Date.now()) ? s : null);
const suspendedError = (s) => new HttpError(403, `Tu cuenta está suspendida${s.until ? ' hasta el ' + new Date(s.until).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' }) : ''}${s.reason ? ': ' + s.reason : '.'}`,
    { code: 'suspended', reason: s.reason || '', until: s.until || null });
const maintenanceError = (m) => new HttpError(503, m.message ? `Página en mantenimiento: ${m.message}` : 'La página está en mantenimiento. Vuelve en un rato.', { code: 'maintenance' });
const publicMaint = (m) => ({ on: !!m.on, message: m.message || '', since: m.since || 0 });

function normalizeAdmin(j) {
    j = isObj(j) ? j : {};
    return {
        maintenance: isObj(j.maintenance) ? j.maintenance : { on: false, message: '', since: 0, by: '' },
        suspended: isObj(j.suspended) ? j.suspended : {},
        messages: isObj(j.messages) ? j.messages : {},
        log: Array.isArray(j.log) ? j.log : []
    };
}
let adminCache = null;     // { json, sha, at }
async function readAdmin(env, fresh = false) {
    if (!fresh && adminCache && Date.now() - adminCache.at < ADMIN_CACHE_MS) return adminCache;
    const f = await getFile(env, ADMIN_FILE);
    adminCache = { json: normalizeAdmin(f && f.json), sha: f ? f.sha : null, at: Date.now() };
    return adminCache;
}
/** Lee admin.json, aplica fn(json) y lo guarda (reintenta si alguien lo cambió a la vez). fn → false = sin cambios. */
async function mutateAdmin(env, fn, label) {
    for (let attempt = 0; attempt < 5; attempt++) {
        const st = await readAdmin(env, true);
        const json = JSON.parse(JSON.stringify(st.json));
        const out = await fn(json);
        if (out === false) return st.json;
        try {
            const sha = await putFile(env, ADMIN_FILE, json, st.sha, `admin: ${label}`);
            adminCache = { json, sha, at: Date.now() };
            return json;
        } catch (e) {
            if (!(e instanceof Conflict)) throw e;
            adminCache = null;
            await backoff(attempt);
        }
    }
    throw new HttpError(409, 'Conflicto al guardar. Inténtalo de nuevo.', { code: 'conflict' });
}
const logAction = (json, by, action, target, detail) => {
    json.log.unshift({ at: Date.now(), by, action, target: target || '', detail: detail ? String(detail).slice(0, 300) : '' });
    json.log = json.log.slice(0, 200);
};
/** Abre la cuenta objetivo de una acción de administración (nunca otra cuenta administradora). */
async function targetUser(env, name, allowAdmin = false) {
    const u = await openUser(env, String(name || ''));
    if (!u) throw new HttpError(404, 'No existe esa cuenta.');
    await loadAccount(env, u);
    if (!allowAdmin && isAdminName(env, u.lname)) throw new HttpError(403, 'No se puede aplicar a una cuenta administradora.');
    return u;
}
/** Cambia account.json de una cuenta con reintentos. */
async function mutateAccount(env, name, fn, label, allowAdmin = false) {
    for (let attempt = 0; attempt < 5; attempt++) {
        const u = await targetUser(env, name, allowAdmin);
        fn(u.account);
        try { await writeFile(env, u, 'account', u.account, `${label}: ${u.account.name}`); return u; }
        catch (e) { if (!(e instanceof Conflict)) throw e; userCache.delete(u.lname); await backoff(attempt); }
    }
    throw new HttpError(409, 'Conflicto al guardar. Inténtalo de nuevo.', { code: 'conflict' });
}
/** Abre la cuenta objetivo con todos sus datos, aplica fn(u) y guarda (reintenta si hay conflicto). */
async function mutateTarget(env, name, fn, label, allowAdmin = false) {
    for (let attempt = 0; attempt < 5; attempt++) {
        const u = await targetUser(env, name, allowAdmin);
        await loadData(env, u);
        const out = await fn(u);
        try { await saveUser(env, u, label); return { u, out }; }
        catch (e) { if (!(e instanceof Conflict)) throw e; userCache.delete(u.lname); await backoff(attempt); }
    }
    throw new HttpError(409, 'Conflicto al guardar. Inténtalo de nuevo.', { code: 'conflict' });
}
/** Ficha de Rombos, cosméticos y racha de una cuenta para el panel. */
function rewardsView(rw) {
    const r = isObj(rw) ? rw : {}, c = isObj(r.cosmetics) ? r.cosmetics : {}, acq = isObj(c.acquired) ? c.acquired : {};
    const pet = isObj(r.pet) ? r.pet : {}, s = isObj(pet.streak) ? pet.streak : {};
    const earned = clampInt(r.earned, 1e9), spent = r.spent !== undefined ? clampInt(r.spent, 1e9) : Math.max(0, earned - clampInt(r.rombos, 1e9));
    return {
        rombos: clampInt(r.rombos, 1e9), earned, spent,
        log: Array.isArray(r.log) ? r.log.slice(0, 15) : [], audit: Array.isArray(r.audit) ? r.audit.slice(0, 30) : [],
        owned: (Array.isArray(c.owned) ? c.owned : []).filter((id) => cosmeticInfo(id)).map((id) => ({ id, kind: cosmeticInfo(id)[0], price: cosmeticInfo(id)[1], at: (acq[id] || {}).at || null, via: (acq[id] || {}).via || '' })),
        equipped: isObj(c.equipped) ? c.equipped : {}, revoked: Array.isArray(c.revoked) ? c.revoked : [], roulettes: rouletteSpins(r),
        streak: { name: typeof pet.name === 'string' ? pet.name : 'Nexito', count: clampInt(s.count, 4000), best: clampInt(s.best, 4000), last: day(s.last),
            shields: clampInt(s.shields, 3), caredDays: clampInt(pet.caredDays, 4000), danger: day(s.danger) },
        catalog: Object.keys(CAT.info).length
    };
}
/** Ajuste de un administrador sobre las recompensas guardadas (no pasa por el control: lo decide el administrador). */
function adminRewardsOp(rw, body, by, now = Date.now()) {
    const r = rw, note = cleanText(body.reason, 120);
    r.earned = clampInt(r.earned, 1e9); r.rombos = clampInt(r.rombos, 1e9);
    r.spent = r.spent !== undefined ? clampInt(r.spent, 1e9) : Math.max(0, r.earned - r.rombos);
    r.cosmetics = isObj(r.cosmetics) ? r.cosmetics : { owned: [], equipped: {} };
    const c = r.cosmetics;
    c.owned = Array.isArray(c.owned) ? c.owned : []; c.equipped = isObj(c.equipped) ? c.equipped : {};
    c.acquired = isObj(c.acquired) ? c.acquired : {}; c.revoked = Array.isArray(c.revoked) ? c.revoked : [];
    let what;
    if (body.op === 'rombos') {
        const n = Math.trunc(Number(body.amount) || 0);
        if (!n || Math.abs(n) > 1000000) throw new HttpError(400, 'Indica una cantidad de Rombos (±1 000 000 como mucho).');
        // Sumar cuenta como ganado; quitar, como gastado (nunca por debajo de 0): así el control del servidor lo respeta
        const delta = n > 0 ? n : -Math.min(-n, r.earned - r.spent);
        if (delta > 0) r.earned += delta; else r.spent -= delta;
        r.rombos = r.earned - r.spent;
        what = `${delta >= 0 ? '+' : '−'}${Math.abs(delta)} Rombos`;
        r.log = [{ at: now, n: delta, why: ('Ajuste del administrador' + (note ? ': ' + note : '')).slice(0, 60) }].concat(Array.isArray(r.log) ? r.log : []).slice(0, 30);
    } else if (body.op === 'grant' || body.op === 'revoke') {
        const id = String(body.id || ''), info = cosmeticInfo(id);
        if (!info) throw new HttpError(400, 'Ese cosmético no existe.');
        if (body.op === 'grant') {
            if (!c.owned.includes(id)) c.owned.push(id);
            c.acquired[id] = { at: now, via: 'admin' }; c.revoked = c.revoked.filter((x) => x !== id);
            what = `da ${id}`;
        } else {
            if (!c.owned.includes(id)) throw new HttpError(400, 'La cuenta no tiene ese cosmético.');
            c.owned = c.owned.filter((x) => x !== id); delete c.acquired[id];
            for (const k of Object.keys(c.equipped)) if (c.equipped[k] === id) c.equipped[k] = '';
            if (!c.revoked.includes(id)) c.revoked.push(id);
            what = `retira ${id}`;
        }
    } else if (body.op === 'streak') {
        const pet = isObj(r.pet) ? r.pet : null;
        if (!pet) throw new HttpError(400, 'Esta cuenta todavía no tiene a Nexito.');
        const s = pet.streak = isObj(pet.streak) ? pet.streak : {};
        const parts = [];
        if (body.count !== undefined && body.count !== '') {
            const n = Math.min(4000, clampInt(body.count, 4000));
            s.count = n; s.best = Math.max(clampInt(s.best, 4000), n); s.danger = ''; if (n) s.last = utcDay(now);
            pet.caredDays = Math.max(clampInt(pet.caredDays, 4000), n);
            parts.push(`racha ${n}`);
        }
        if (body.shields !== undefined && body.shields !== '') { s.shields = Math.min(3, clampInt(body.shields, 3)); parts.push(`escudos ${s.shields}`); }
        if (!parts.length) throw new HttpError(400, 'Indica la racha o los escudos.');
        what = parts.join(', ');
    } else throw new HttpError(400, 'Acción desconocida.');
    r.audit = [{ at: now, by, what: what + (note ? ' · ' + note : '') }].concat(Array.isArray(r.audit) ? r.audit : []).slice(0, AUDIT_MAX);
    return what;
}

const cleanText = (v, max) => String(typeof v === 'string' ? v : '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);

/**
 * Acciones de administración. Ya NO hay panel en la web ni rutas /api/admin/* por HTTP: sólo las usa el panel de
 * escritorio (nexus-admin), que ejecuta este archivo en el ordenador del administrador sobre su copia del repo de datos
 * (export localAdmin). by = nombre del administrador.
 */
async function adminOps(env, by, pathname, method, body, url) {
    await Promise.all([loadCatalog(env), loadAvatars(env)]);

    if (pathname === '/api/admin/overview' && method === 'GET') {
        const [dirs, lb, st] = await Promise.all([listDirs(env, 'users'), getFile(env, 'leaderboard.json'), readAdmin(env, true)]);
        const byName = {};
        for (const p of Object.values((lb && lb.json.players) || {})) if (p && p.name) byName[String(p.name).toLowerCase()] = p;
        const msgs = st.json.messages;
        const users = dirs.filter((d) => NAME_RE.test(d)).map((lname) => {
            const p = byName[lname] || {}, list = Array.isArray(msgs[lname]) ? msgs[lname] : [];
            return { lname, name: p.name || lname, avatar: avatarId(p.avatar), color: p.color || '#6c5ce7', level: p.level || 1, totalXP: p.totalXP || 0,
                played: p.played || 0, wins: p.wins || 0, achievements: p.achievements || 0, stats: p.stats || {},
                admin: isAdminName(env, lname), suspended: activeSusp(st.json.suspended[lname]), unread: list.filter((m) => !m.readAt).length };
        });
        const messages = [];
        for (const [to, list] of Object.entries(msgs)) for (const m of Array.isArray(list) ? list : []) messages.push({ to, ...m });
        messages.sort((a, b) => b.at - a.at);
        return [200, { users, maintenance: st.json.maintenance, messages: messages.slice(0, 300), log: st.json.log.slice(0, 120), now: Date.now() }];
    }

    if (pathname === '/api/admin/user' && method === 'GET') {
        const u = await openUser(env, url.searchParams.get('name') || '');
        if (!u) throw new HttpError(404, 'No existe esa cuenta.');
        await loadData(env, u);
        const a = u.account, d = u.data, st = await readAdmin(env);
        return [200, {
            account: { id: a.id, name: a.name, avatar: avatarId(a.avatar), color: a.color, createdAt: a.createdAt, lastLoginAt: a.lastLoginAt || null,
                admin: isAdminName(env, a.name), suspended: activeSusp(a.suspended),
                recovery: a.recovery ? { at: a.recovery.at || null } : null, reset: a.reset && a.reset.exp > Date.now() ? { exp: a.reset.exp, by: a.reset.by || '' } : null },
            updatedAt: u.updatedAt,
            data: { xp: d.xp, meta: d.meta, stats: d.stats, achievements: d.achievements, history: d.history.slice(0, 40) },
            rewards: rewardsView(d.rewards),
            summary: summaryOf(u),
            messages: Array.isArray(st.json.messages[u.lname]) ? st.json.messages[u.lname] : []
        }];
    }

    if (pathname === '/api/admin/rewards' && method === 'POST') {
        // Las cuentas administradoras sólo pueden tocar las suyas propias
        const self = String(body.name || '').toLowerCase() === String(by).toLowerCase();
        const { u, out } = await mutateTarget(env, body.name, (x) => adminRewardsOp(x.data.rewards = isObj(x.data.rewards) ? x.data.rewards : {}, body, by), `recompensas (admin ${by})`, self);
        await updateLeaderboard(env, u.account.id, summaryOf(u), u.account.name);
        await mutateAdmin(env, (j) => logAction(j, by, 'rewards', u.account.name, out), `recompensas ${u.lname}`);
        return [200, { ok: true, rewards: rewardsView(u.data.rewards) }];
    }

    if (pathname === '/api/admin/suspend' && method === 'POST') {
        const days = Math.max(0, Math.min(3650, Number(body.days) || 0));
        const reason = cleanText(body.reason, 200);
        const susp = { at: Date.now(), until: days ? Date.now() + days * 86400000 : null, reason, by };
        // tokenVersion++ cierra al instante todas sus sesiones abiertas
        const u = await mutateAccount(env, body.name, (a) => { a.suspended = susp; a.tokenVersion++; }, 'suspensión');
        await mutateAdmin(env, (j) => { j.suspended[u.lname] = { ...susp, name: u.account.name }; logAction(j, by, 'suspend', u.account.name, (days ? days + ' días' : 'indefinida') + (reason ? ' · ' + reason : '')); }, `suspende ${u.lname}`);
        return [200, { ok: true, suspended: susp }];
    }

    // Código temporal para que un jugador restablezca su contraseña («¿Has olvidado tu contraseña?» en la web)
    if (pathname === '/api/admin/reset-code' && method === 'POST') {
        const code = randomCode(8), exp = Date.now() + RESET_TTL;
        const creds = await newCredentials(normCode(code));
        const u = await mutateAccount(env, body.name, (a) => { a.reset = { ...creds, exp, by, at: Date.now() }; }, 'código temporal de contraseña');
        await mutateAdmin(env, (j) => logAction(j, by, 'reset-code', u.account.name, 'válido 24 h'), `código temporal ${u.lname}`);
        return [200, { ok: true, code, exp }];
    }
    if (pathname === '/api/admin/reset-code/cancel' && method === 'POST') {
        const u = await mutateAccount(env, body.name, (a) => { delete a.reset; }, 'anula código temporal');
        await mutateAdmin(env, (j) => logAction(j, by, 'reset-cancel', u.account.name), `anula código ${u.lname}`);
        return [200, { ok: true }];
    }

    if (pathname === '/api/admin/unsuspend' && method === 'POST') {
        const u = await mutateAccount(env, body.name, (a) => { delete a.suspended; }, 'reactivación');
        await mutateAdmin(env, (j) => { delete j.suspended[u.lname]; logAction(j, by, 'unsuspend', u.account.name); }, `reactiva ${u.lname}`);
        return [200, { ok: true }];
    }

    if (pathname === '/api/admin/delete' && method === 'POST') {
        const u = await targetUser(env, body.name);
        if (String(body.confirm || '').toLowerCase() !== u.lname) throw new HttpError(400, 'Escribe el nombre de la cuenta para confirmar.');
        await deleteUser(env, u);
        await updateLeaderboard(env, u.account.id, null, `baja (admin) ${u.account.name}`);
        await mutateAdmin(env, (j) => { delete j.suspended[u.lname]; delete j.messages[u.lname]; logAction(j, by, 'delete', u.account.name); }, `elimina ${u.lname}`);
        return [200, { ok: true }];
    }

    if (pathname === '/api/admin/message' && method === 'POST') {
        const title = cleanText(body.title, 80), text = cleanText(body.body, 1000);
        const kind = MSG_KINDS.includes(body.kind) ? body.kind : 'info';
        if (!title || !text) throw new HttpError(400, 'Escribe un título y un mensaje.');
        const to = [...new Set((Array.isArray(body.to) ? body.to : []).map((n) => String(n).toLowerCase()))].slice(0, 500);
        if (!to.length) throw new HttpError(400, 'Elige al menos una cuenta.');
        const dirs = new Set(await listDirs(env, 'users'));
        const missing = to.filter((n) => !dirs.has(n));
        if (missing.length) throw new HttpError(400, 'No existen estas cuentas: ' + missing.slice(0, 10).join(', '));
        const msg = { id: crypto.randomUUID(), title, body: text, kind, at: Date.now(), by, readAt: null };
        await mutateAdmin(env, (j) => {
            for (const n of to) j.messages[n] = [...(Array.isArray(j.messages[n]) ? j.messages[n] : []), msg].slice(-30);
            logAction(j, by, 'message', to.length === 1 ? to[0] : `${to.length} cuentas`, title);
        }, `pop-up a ${to.length}`);
        return [200, { ok: true, id: msg.id, sent: to.length }];
    }

    if (pathname === '/api/admin/message/cancel' && method === 'POST') {
        const n = String(body.to || '').toLowerCase();
        await mutateAdmin(env, (j) => {
            const list = Array.isArray(j.messages[n]) ? j.messages[n] : [];
            const next = list.filter((m) => m.id !== body.id);
            if (next.length === list.length) return false;
            if (next.length) j.messages[n] = next; else delete j.messages[n];
            logAction(j, by, 'cancel', n);
        }, `retira pop-up de ${n}`);
        return [200, { ok: true }];
    }

    // ── Base de datos: estado y migraciones (el panel lo mira al arrancar) ──
    if (pathname === '/api/admin/db' && method === 'GET') {
        const st = await loadCatalog(env, true);
        const src = await bundleSources(env);
        const bf = st.cat ? await getFile(env, BUNDLE_FILE) : null;
        return [200, { catalog: st.fmt, avatars: !!(avatarsState && avatarsState.cat), roulettes: !!(roulettesState && roulettesState.db), banners: !!bannersState,
            bundleFresh: !!(bf && isObj(bf.json) && JSON.stringify(bf.json.src) === JSON.stringify(src)) }];
    }
    if (pathname === '/api/admin/catalog/migrate' && method === 'POST') {
        const st = await loadCatalog(env, true);
        if (st.fmt !== 'v2') return [200, { ok: true, migrated: false }];
        const cat = JSON.parse(JSON.stringify(st.cat));
        const ids = legacyRouletteItems(cat.items);
        const written = await writeCatalogFiles(env, cat, by, 'un archivo por tipo de cosmético');
        if (ids.length && !(await getFile(env, ROULETTES_FILE))) {
            await putFile(env, ROULETTES_FILE, { v: 1, updatedAt: Date.now(), by, roulettes: [legacyRoulette(ids)] }, null, `ruletas: la Ruleta de títulos pasa a la base de datos (${by})`);
            written.push('shop/roulettes.json');
        }
        roulettesState = null;
        await writeBundle(env, by);
        await mutateAdmin(env, (j) => logAction(j, by, 'catalog', '', 'catálogo dividido en un archivo por tipo'), 'migración del catálogo');
        return [200, { ok: true, migrated: true, written }];
    }

    // ── Catálogo de cosméticos (base de datos: cosmetics/) ──
    if (pathname === '/api/admin/catalog' && method === 'GET') {
        const st = await loadCatalog(env, true);
        const out = { source: CAT.source, fmt: st.fmt, kinds: CATALOG_KINDS, files: KIND_FILES, tones: TITLE_TONES, patterns: BANNER_PATTERNS };
        if (st.cat) {
            const files = new Map(((await listDir(env, SVG_DIR)) || []).filter((f) => f.name.endsWith('.svg')).map((f) => [f.name.slice(0, -4), f.sha]));
            out.catalog = { items: st.cat.items, retired: st.cat.retired, updatedAt: st.cat.updatedAt };
            out.svg = await currentSvgs(env, st.cat.items.filter((x) => x.svg).map((x) => x.id), files);
        }
        else {
            const old = await getFile(env, LEGACY_CATALOG);
            out.legacy = old ? legacyOverlay(old.json) : { items: {}, retired: {} };
            out.known = Object.fromEntries(Object.entries(CAT.info));
        }
        return [200, out];
    }
    // Cuántas cuentas tienen un cosmético (antes de eliminarlo)
    if (pathname === '/api/admin/catalog/owners' && method === 'GET') {
        const id = String(url.searchParams.get('id') || '');
        const names = [];
        for (const lname of (await listDirs(env, 'users')).filter((n) => NAME_RE.test(n))) {
            const u = await openUser(env, lname);
            if (!u) continue;
            await loadData(env, u);
            const c = isObj(u.data.rewards) && isObj(u.data.rewards.cosmetics) ? u.data.rewards.cosmetics : {};
            if (Array.isArray(c.owned) && c.owned.includes(id)) names.push(u.account.name);
        }
        return [200, { id, count: names.length, names: names.slice(0, 50) }];
    }

    // Iconos de perfil de serie (avatars/)
    if (pathname === '/api/admin/avatars' && method === 'GET') {
        const st = await loadAvatars(env, true);
        return [200, { source: st.cat ? 'db' : 'web', catalog: st.cat, cosmetics: !!(await loadCatalog(env)).cat }];
    }
    if (pathname === '/api/admin/avatars' && method === 'POST') {
        const st = await loadAvatars(env, true);
        const seed = body.seed === true;
        if (!st.cat && !seed) throw new HttpError(409, 'La base de datos aún no tiene los iconos: vuélcalos primero.');
        if (st.cat && seed) throw new HttpError(409, 'Los iconos ya están en la base de datos.');
        const files = new Map(((await listDir(env, AV_IMG_DIR)) || []).map((f) => [f.name.replace(/\.png$/, ''), f.sha]));
        const imgs = isObj(body.images) ? body.images : {};
        const cat0 = isObj(body.catalog) ? body.catalog : {};
        const list = Array.isArray(cat0.avatars) ? cat0.avatars.map((a) => (isObj(a) ? { ...a } : a)) : [];
        const uploads = [];
        for (const a of list) {
            if (!isObj(a) || !AV_ID_RE.test(a.id || '')) continue;
            const v = imgs[a.id];
            if (typeof v === 'string') {
                const m = v.length <= 400000 && AV_IMG_RE.exec(v);
                if (!m) throw new HttpError(400, `Imagen de ${a.id} no válida (PNG o WebP de menos de 300 KB).`);
                const bytes = fromB64(m[2]);
                a.img = await blobShaBytes(bytes);
                uploads.push([a.id, m[2], a.img]);
            } else if (v === null) delete a.img;
            else if (a.img && files.get(a.id) !== a.img) delete a.img;       // sin archivo, sin imagen
        }
        const { catalog, errors } = sanitizeAvatars({ ...cat0, avatars: list }, { prev: st.cat });
        if (errors.length) throw new HttpError(400, 'Iconos no válidos: ' + errors.slice(0, 6).join(' · '));
        catalog.updatedAt = Date.now(); catalog.by = by;
        for (const [id, b64, sha] of uploads) {
            if (files.get(id) === sha) continue;
            try { await putB64(env, `${AV_IMG_DIR}/${id}.png`, b64, files.get(id) || null, `icono ${id}: imagen (${by})`); }
            catch (e) { if (e instanceof Conflict) throw new HttpError(409, 'Otro cambio llegó a la vez: vuelve a guardar.'); throw e; }
        }
        const withImg = new Set(catalog.avatars.filter((a) => a.img).map((a) => a.id));
        for (const [id, sha] of files) if (!withImg.has(id)) await deleteFile(env, `${AV_IMG_DIR}/${id}.png`, sha, `icono ${id}: sin imagen propia (${by})`);
        for (let attempt = 0; attempt < 5; attempt++) {
            const f = await getFile(env, AVATARS_FILE);
            try { await putFile(env, AVATARS_FILE, catalog, f ? f.sha : null, `iconos de perfil: ${cleanText(body.note, 120) || (seed ? 'volcado inicial' : 'cambios')} (${by})`); break; }
            catch (e) { if (!(e instanceof Conflict) || attempt === 4) throw e; await backoff(attempt); }
        }
        avatarsState = null; await loadAvatars(env, true);
        // La web los recibe con el catálogo de cosméticos (bundle.json)
        const bundle = await writeBundle(env, by);
        await mutateAdmin(env, (j) => logAction(j, by, 'avatars', '', cleanText(body.note, 120) || (seed ? 'volcado inicial de iconos' : 'iconos de perfil')), 'iconos');
        return [200, { ok: true, avatars: catalog.avatars.length, images: withImg.size, bundle }];
    }

    // Rehace cosmetics/bundle.json (p. ej. tras editar algo a mano en GitHub)
    if (pathname === '/api/admin/catalog/rebuild' && method === 'POST') {
        const st = await loadCatalog(env, true);
        if (!st.cat) throw new HttpError(409, 'La base de datos aún no tiene el catálogo: vuélcalo primero.');
        await writeBundle(env, by);
        const b = await getFile(env, BUNDLE_FILE);
        return [200, { ok: true, items: st.cat.items.length, svg: Object.keys((b && b.json.svg) || {}).length }];
    }

    if (pathname === '/api/admin/catalog' && method === 'POST') {
        const st = await loadCatalog(env, true);
        const seed = body.seed === true;
        if (!st.cat && !seed) throw new HttpError(409, 'La base de datos aún no tiene el catálogo: vuélcalo primero.');
        if (st.cat && seed) throw new HttpError(409, 'El catálogo ya está en la base de datos.');
        const svgIn = isObj(body.svg) ? body.svg : {};
        const files = new Map(((await listDir(env, SVG_DIR)) || []).filter((f) => f.name.endsWith('.svg')).map((f) => [f.name.slice(0, -4), f.sha]));
        const incoming = Array.isArray(isObj(body.catalog) && body.catalog.items) ? body.catalog.items.map((x) => (isObj(x) ? { ...x } : x)) : [];
        // Volcado inicial desde la copia de la web: la Ruleta de títulos pasa a shop/roulettes.json
        const legacyIds = seed ? legacyRouletteItems(incoming.filter(isObj)) : [];
        const svgIds = new Set(), writes = new Map();
        for (const x of incoming) {
            if (!isObj(x) || !(/^pet-/.test(x.kind) || x.kind === 'title') || typeof x.id !== 'string') continue;
            const v = svgIn[x.id];
            if (typeof v === 'string') {
                const p = x.kind === 'title' && v.length > MAX_TITLE_SVG ? `demasiado grande para un icono de título (máx. ${MAX_TITLE_SVG / 1000} KB)` : svgProblem(v);
                if (p) throw new HttpError(400, `SVG de ${x.id} no válido: ${p}`);
                svgIds.add(x.id); writes.set(x.id, v.trim() + '\n');
            } else if (v !== null && files.has(x.id)) svgIds.add(x.id);
        }
        const { catalog, errors } = sanitizeCatalog({ ...(isObj(body.catalog) ? body.catalog : {}), items: incoming }, { prev: st.cat || CAT.info, svgIds });
        if (errors.length) throw new HttpError(400, 'Catálogo no válido: ' + errors.slice(0, 6).join(' · '));
        for (const x of catalog.items) delete x.roulette;
        if (serialize(catalog).length > 900000) throw new HttpError(413, 'El catálogo es demasiado grande (reduce las imágenes).');
        const note = cleanText(body.note, 160) || (seed ? 'volcado inicial del catálogo' : 'catálogo actualizado');
        // Dibujos: se escriben los nuevos o cambiados y se borran los que ya no se usan
        for (const [id, text] of writes) {
            const cur = files.get(id) || null;
            if (cur && cur === await blobSha(text)) continue;
            try { await putText(env, `${SVG_DIR}/${id}.svg`, text, cur, `cosmético ${id}: dibujo (${by})`); }
            catch (e) { if (e instanceof Conflict) throw new HttpError(409, 'Otro cambio llegó a la vez: vuelve a guardar.'); throw e; }
        }
        for (const [id, sha] of files) if (!svgIds.has(id)) await deleteFile(env, `${SVG_DIR}/${id}.svg`, sha, `cosmético ${id}: sin dibujo (${by})`);
        const written = await writeCatalogFiles(env, catalog, by, note);
        if (seed) {
            const old = await getFile(env, LEGACY_CATALOG);
            if (old) await deleteFile(env, LEGACY_CATALOG, old.sha, `catálogo antiguo: pasa a cosmetics/ (${by})`);
            if (legacyIds.length && !(await getFile(env, ROULETTES_FILE))) await putFile(env, ROULETTES_FILE, { v: 1, updatedAt: Date.now(), by, roulettes: [legacyRoulette(legacyIds)] }, null, `ruletas: Ruleta de títulos (${by})`);
            catalogState = null; await loadCatalog(env, true);
        }
        await pruneRoulettes(env, by);
        await writeBundle(env, by);
        await mutateAdmin(env, (j) => logAction(j, by, 'catalog', '', note), 'catálogo');
        return [200, { ok: true, source: CAT.source, items: catalog.items.length, svg: svgIds.size, files: written }];
    }

    // Eliminar un cosmético para siempre: sale de todas las cuentas con reembolso del PRECIO ACTUAL y un pop-up
    if (pathname === '/api/admin/catalog/delete' && method === 'POST') {
        if (body.confirm !== 'BORRAR') throw new HttpError(400, 'Escribe BORRAR para confirmar.');
        const st = await loadCatalog(env, true);
        if (!st.cat) throw new HttpError(409, 'La base de datos aún no tiene el catálogo.');
        const id = String(body.id || ''), it = st.cat.items.find((x) => x.id === id);
        if (!it) throw new HttpError(404, 'Ese cosmético no está en el catálogo.');
        const price = it.price || 0, now = Date.now(), owners = [];
        for (const lname of (await listDirs(env, 'users')).filter((n) => NAME_RE.test(n))) {
            const u = await openUser(env, lname);
            if (!u) continue;
            await loadData(env, u);
            const c = isObj(u.data.rewards) && isObj(u.data.rewards.cosmetics) ? u.data.rewards.cosmetics : {};
            if (!Array.isArray(c.owned) || !c.owned.includes(id)) continue;
            const { u: done } = await mutateTarget(env, lname, (x) => removeCosmetic(x.data.rewards = isObj(x.data.rewards) ? x.data.rewards : {}, it, by, now), `cosmético eliminado ${id}`, true);
            owners.push(done.lname);
        }
        await writeCatalogFiles(env, { ...st.cat, items: st.cat.items.filter((x) => x.id !== id), retired: { ...st.cat.retired, [id]: 0 } }, by, `elimina ${id}`);
        const svgFile = ((await listDir(env, SVG_DIR)) || []).find((f) => f.name === `${id}.svg`);
        if (svgFile) await deleteFile(env, `${SVG_DIR}/${id}.svg`, svgFile.sha, `cosmético ${id}: eliminado (${by})`);
        await pruneRoulettes(env, by);
        await writeBundle(env, by);
        const text = price ? `Hemos retirado «${it.name}» de la tienda y de tu colección. Te devolvemos su precio: ${price} Rombos.` : `Hemos retirado «${it.name}» de la tienda y de tu colección.`;
        await mutateAdmin(env, (j) => {
            for (const n of owners) j.messages[n] = [...(Array.isArray(j.messages[n]) ? j.messages[n] : []), { id: crypto.randomUUID(), title: 'Cosmético retirado', body: text, kind: 'info', at: now, by, readAt: null }].slice(-30);
            logAction(j, by, 'catalog', '', `elimina ${id} («${it.name}»): ${owners.length} cuenta(s), ${price} Rombos a cada una`);
        }, `elimina ${id}`);
        return [200, { ok: true, id, owners: owners.length, refund: price }];
    }

    // ── Ruletas de la Tienda (shop/roulettes.json) ──
    if (pathname === '/api/admin/roulettes' && method === 'GET') {
        const rs = await loadRoulettes(env, true);
        return [200, { db: rs.db, roulettes: rs.all ? rs.all.roulettes : rs.list, now: Date.now() }];
    }
    if (pathname === '/api/admin/roulettes' && method === 'POST') {
        const st = await loadCatalog(env, true);
        if (!st.cat) throw new HttpError(409, 'Vuelca antes el catálogo de cosméticos a la base de datos.');
        const { file, errors } = sanitizeRoulettes({ roulettes: body.roulettes }, { known: (id) => !!cosmeticInfo(id) });
        if (errors.length) throw new HttpError(400, 'Ruletas no válidas: ' + errors.slice(0, 6).join(' · '));
        file.updatedAt = Date.now(); file.by = by;
        const cur = await getFile(env, ROULETTES_FILE);
        try { await putFile(env, ROULETTES_FILE, file, cur ? cur.sha : null, `ruletas: ${cleanText(body.note, 120) || 'cambios'} (${by})`); }
        catch (e) { if (e instanceof Conflict) throw new HttpError(409, 'Otro cambio llegó a la vez: vuelve a guardar.'); throw e; }
        roulettesState = null;
        await writeBundle(env, by);
        await mutateAdmin(env, (j) => logAction(j, by, 'roulettes', '', cleanText(body.note, 120) || `${file.roulettes.length} ruleta(s)`), 'ruletas');
        return [200, { ok: true, roulettes: file.roulettes.length }];
    }

    // ── Banners de la página de Inicio (banners/) ──
    if (pathname === '/api/admin/banners' && method === 'GET') {
        const bn = await loadBanners(env);
        return [200, { db: !!bn, banners: bn ? bn.list : [] }];
    }
    if (pathname === '/api/admin/banners' && method === 'POST') {
        const cur = await loadBanners(env), seed = body.seed === true;
        if (!cur && !seed) throw new HttpError(409, 'La base de datos aún no tiene los banners.');
        if (cur && seed) throw new HttpError(409, 'Los banners ya están en la base de datos.');
        const incoming = (Array.isArray(body.banners) ? body.banners : []).filter(isObj).slice(0, 20);
        // Orden del carrusel: en el volcado, el de los banners; si llega body.order, la lista completa nueva
        // (ids nuevos = banners creados, ids que faltan = banners eliminados); si no, el de siempre.
        const curOrder = cur ? cur.list.map((b) => ({ id: b.id, on: b.on })) : [];
        const newOrder = !seed && Array.isArray(body.order);
        const order = seed ? incoming.map((b) => ({ id: String(b.id || ''), on: b.on !== false }))
            : newOrder ? body.order.filter(isObj).map((b) => ({ id: String(b.id || ''), on: b.on !== false })) : curOrder;
        if (order.some((b) => !BANNER_ID_RE.test(b.id)) || new Set(order.map((b) => b.id)).size !== order.length) throw new HttpError(400, 'Ids de banner no válidos o repetidos (2–24 letras minúsculas, números o guiones).');
        if (order.length > 20) throw new HttpError(400, 'Como mucho 20 banners.');
        if (newOrder && !order.length) throw new HttpError(400, 'Tiene que quedar al menos un banner.');
        const created = order.filter((b) => !curOrder.some((x) => x.id === b.id)).map((b) => b.id);
        const removed = newOrder ? curOrder.filter((b) => !order.some((x) => x.id === b.id)).map((b) => b.id) : [];
        if (!seed) for (const id of created) if (!incoming.some((b) => String(b.id || '') === id)) throw new HttpError(400, `El banner nuevo «${id}» llega sin contenido.`);
        const listing = new Map(((await listDir(env, BANNERS_DIR)) || []).map((f) => [f.name, freshSha(`${BANNERS_DIR}/${f.name}`, f.sha)]));
        let changed = 0;
        for (const b of incoming) {
            const id = String(b.id || '');
            if (!order.some((x) => x.id === id)) throw new HttpError(400, `El banner ${id} no existe.`);
            const html = typeof b.html === 'string' ? b.html.trim() + '\n' : '', css = typeof b.css === 'string' ? b.css.trim() : '', svg = typeof b.svg === 'string' ? b.svg.trim() : '';
            const ph = bannerHtmlProblem(html), pc = bannerCssProblem(css), ps = svg ? svgProblem(svg) : null;
            if (ph || pc || ps) throw new HttpError(400, `Banner «${id}»: ${ph ? 'HTML: ' + ph : pc ? 'CSS: ' + pc : 'SVG: ' + ps}`);
            for (const [ext, text] of [['html', html], ['css', css ? css + '\n' : ''], ['svg', svg ? svg + '\n' : '']]) {
                const name = `${id}.${ext}`, sha = listing.get(name) || null;
                if (!text) { if (sha) { await deleteFile(env, `${BANNERS_DIR}/${name}`, sha, `banner ${id}: sin ${ext} (${by})`); changed++; } continue; }
                if (sha && sha === await blobSha(text)) continue;
                try { await putText(env, `${BANNERS_DIR}/${name}`, text, sha, `banner ${id}: ${ext} (${by})`); changed++; }
                catch (e) { if (e instanceof Conflict) throw new HttpError(409, 'Otro cambio llegó a la vez: vuelve a guardar.'); throw e; }
            }
        }
        // Banners eliminados: fuera sus archivos
        for (const id of removed) for (const ext of ['html', 'css', 'svg']) {
            const name = `${id}.${ext}`, sha = listing.get(name);
            if (sha) { await deleteFile(env, `${BANNERS_DIR}/${name}`, sha, `banner ${id}: eliminado (${by})`); changed++; }
        }
        const orderChanged = JSON.stringify(order) !== JSON.stringify(curOrder);
        if (seed || orderChanged) {
            try { await putFile(env, `${BANNERS_DIR}/index.json`, { v: 1, updatedAt: Date.now(), by, banners: order }, listing.get('index.json') || null, seed ? `banners: volcado inicial (${by})` : `banners: orden (${by})`); changed++; }
            catch (e) { if (e instanceof Conflict) throw new HttpError(409, 'Otro cambio llegó a la vez: vuelve a guardar.'); throw e; }
        }
        await writeBundle(env, by);
        const what = [created.length && !seed ? `crea ${created.join(', ')}` : '', removed.length ? `elimina ${removed.join(', ')}` : ''].filter(Boolean).join(' · ');
        await mutateAdmin(env, (j) => logAction(j, by, 'banners', '', cleanText(body.note, 120) || (seed ? 'volcado inicial de los banners de Inicio' : what || 'banners de Inicio')), 'banners');
        return [200, { ok: true, banners: order.length, files: changed, created: seed ? [] : created, removed }];
    }

    if (pathname === '/api/admin/maintenance' && method === 'POST') {
        const on = !!body.on, message = cleanText(body.message, 300);
        const j = await mutateAdmin(env, (x) => {
            x.maintenance = { on, message, since: on ? (x.maintenance.on ? x.maintenance.since : Date.now()) : 0, by };
            logAction(x, by, on ? 'maintenance-on' : 'maintenance-off', '', message);
        }, on ? 'mantenimiento activado' : 'mantenimiento desactivado');
        return [200, { maintenance: j.maintenance }];
    }

    throw new HttpError(404, 'Ruta no encontrada.');
}

// ── Limitador sencillo en memoria (por instancia; ver README) ──
const hits = new Map();
function rateLimit(key, max, windowMs = 60000) {
    const now = Date.now();
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) throw new HttpError(429, 'Demasiados intentos. Espera un minuto.');
    arr.push(now); hits.set(key, arr);
    if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > windowMs) hits.delete(k);
}

// ── Rutas ───────────────────────────────────────────────────
async function route(request, env, url, body) {
    const { pathname } = url, method = request.method;
    const ip = request.headers.get('CF-Connecting-IP') || 'local';
    if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) throw new HttpError(500, 'Servidor mal configurado.');

    if (pathname === '/api/health' && method === 'GET') return [200, { ok: true }];
    await Promise.all([loadCatalog(env), loadAvatars(env)]);

    // Catálogo de cosméticos de la base de datos (fichas + dibujos SVG)
    if ((pathname === '/api/cosmetics' || pathname === '/api/catalog') && method === 'GET') {
        const b = await cosmeticsBundle(env);
        if (!b) return [404, { error: 'La base de datos aún no tiene el catálogo de cosméticos.', format: CAT.source }];
        // La web dice qué versión tiene: si es la misma, no se manda nada más
        // no-cache: el navegador siempre pregunta (la respuesta «sin cambios» ocupa unos bytes), así lo nuevo llega al momento
        if (url.searchParams.get('v') === b.version) return [200, { v: 3, version: b.version, unchanged: true }, { 'Cache-Control': 'no-cache' }];
        return [200, b, { 'Cache-Control': 'no-cache' }];
    }

    if (pathname === '/api/status' && method === 'GET') {
        const st = await readAdmin(env);
        return [200, { maintenance: publicMaint(st.json.maintenance) }, { 'Cache-Control': 'no-store' }];
    }

    if (pathname === '/api/leaderboard' && method === 'GET') {
        if (!lbPublic || Date.now() - lbPublic.at > LB_TTL) {
            const f = lbCache && Date.now() - (lbCache.at || 0) < 0 ? lbCache : await getFile(env, 'leaderboard.json');
            const json = f ? f.json : { updatedAt: 0, players: {} };
            if (f) lbCache = { ...f, at: Date.now() };
            lbPublic = { at: Date.now(), json: { updatedAt: json.updatedAt, players: Object.values(json.players).sort((a, b) => b.totalXP - a.totalXP) } };
        }
        return [200, lbPublic.json, { 'Cache-Control': 'public, max-age=20' }];
    }

    if (pathname === '/api/register' && method === 'POST') {
        rateLimit('reg:' + ip, 10);
        { const m = (await readAdmin(env)).json.maintenance; if (m.on) throw maintenanceError(m); }
        validateName(body.name); validatePassword(body.password);
        const now = Date.now();
        const rc = await newRecovery();
        const account = {
            id: crypto.randomUUID(), name: body.name, ...cleanProfile(body.avatar, body.color), ...(await newCredentials(body.password)),
            recovery: rc.rec, tokenVersion: 1, createdAt: now, lastLoginAt: now
        };
        const u = { lname: body.name.toLowerCase(), shas: {}, account, data: newData(), updatedAt: now };
        // account.json se crea sin sha: si el nombre ya existe, GitHub lo rechaza (unicidad atómica)
        try { await writeFile(env, u, 'account', account, `cuenta nueva: ${account.name}`); }
        catch (e) { throw e instanceof Conflict ? new HttpError(409, 'Ese nombre de usuario ya está en uso.') : e; }
        try { await writeFile(env, u, 'progress', splitData(u.data, now).progress, `cuenta nueva: ${account.name} (progress)`); } catch (e) { /* se creará en el primer guardado */ }
        await updateLeaderboard(env, account.id, summaryOf(u), `alta ${account.name}`);
        return [201, { token: await signToken(env, account), user: publicUser(account, env), data: u.data, updatedAt: now, recoveryCode: rc.code }];
    }

    if (pathname === '/api/login' && method === 'POST') {
        const name = typeof body.name === 'string' ? body.name : '';
        rateLimit(`login:${ip}:${name.toLowerCase()}`, 10);
        { const m = (await readAdmin(env)).json.maintenance; if (m.on && !isAdminName(env, name)) throw maintenanceError(m); }
        const u = await openUser(env, name);
        if (!u) { await checkPassword(null, body.password); throw new HttpError(404, 'No existe ninguna cuenta con ese usuario en el servidor.'); }
        await loadAccount(env, u);
        if (!(await checkPassword(u.account, body.password))) throw new HttpError(401, 'Contraseña incorrecta.');
        { const s = activeSusp(u.account.suspended); if (s) throw suspendedError(s); }
        await loadData(env, u);
        u.account.lastLoginAt = Date.now();
        try { await writeFile(env, u, 'account', u.account, `login: ${u.account.name}`); } catch (e) { /* no crítico */ }
        return [200, { token: await signToken(env, u.account), user: publicUser(u.account, env), data: u.data, updatedAt: u.updatedAt }];
    }

    // ¿Olvidaste tu contraseña?: usuario + código de recuperación (o el temporal del administrador) + contraseña nueva
    if (pathname === '/api/recover' && method === 'POST') {
        const name = typeof body.name === 'string' ? body.name : '';
        rateLimit(`rec:${ip}:${name.toLowerCase()}`, 6); rateLimit(`rec:${name.toLowerCase()}`, 20); rateLimit(`rec:${ip}`, 30);
        { const m = (await readAdmin(env)).json.maintenance; if (m.on && !isAdminName(env, name)) throw maintenanceError(m); }
        validatePassword(body.password);
        const code = normCode(body.code);
        const bad = new HttpError(401, 'El usuario o el código de recuperación no son correctos.', { code: 'bad_recovery' });
        const u = await openUser(env, name);
        if (!u || code.length < 8) { await checkPassword(null, code); throw bad; }
        await loadAccount(env, u);
        const a = u.account;
        const viaReset = !!(a.reset && a.reset.exp > Date.now() && (await checkPassword(a.reset, code)));
        const viaCode = !viaReset && !!a.recovery && (await checkPassword(a.recovery, code));
        if (!viaReset && !viaCode) throw bad;
        { const s = activeSusp(a.suspended); if (s) throw suspendedError(s); }
        const creds = await newCredentials(body.password), rc = await newRecovery();
        // Contraseña nueva, se cierran todas las sesiones abiertas y el código usado deja de valer (se da uno nuevo)
        const v = await mutateAccount(env, name, (x) => { Object.assign(x, creds); x.tokenVersion++; x.recovery = rc.rec; delete x.reset; x.lastLoginAt = Date.now(); },
            viaReset ? 'contraseña restablecida (código temporal)' : 'contraseña recuperada', true);
        await loadData(env, v);
        return [200, { token: await signToken(env, v.account), user: publicUser(v.account, env), data: v.data, updatedAt: v.updatedAt, recoveryCode: rc.code, via: viaReset ? 'temporal' : 'recovery' }];
    }

    // A partir de aquí se exige sesión
    if (pathname.startsWith('/api/admin/')) throw new HttpError(404, 'El panel de administración está en el panel de escritorio (nexus-admin).');
    const tok = await readToken(env, request);
    if (tok.adm) throw new HttpError(401, 'Sesión no válida o caducada.');     // tokens antiguos del panel web: ya no valen

    // Avisos para el jugador: mantenimiento, pop-ups pendientes y suspensión (sólo lee admin.json, en caché)
    if (pathname === '/api/notices' && method === 'GET') {
        const st = await readAdmin(env), j = st.json;
        const list = Array.isArray(j.messages[tok.n]) ? j.messages[tok.n] : [];
        const s = activeSusp(j.suspended[tok.n]);
        return [200, { maintenance: publicMaint(j.maintenance), messages: list.filter((m) => !m.readAt).map(({ id, title, body: b, kind, at }) => ({ id, title, body: b, kind, at })),
            suspended: s ? { reason: s.reason || '', until: s.until || null } : null }];
    }
    if (pathname === '/api/notices/ack' && method === 'POST') {
        rateLimit(`ack:${ip}:${tok.n}`, 30);
        const ids = new Set((Array.isArray(body.ids) ? body.ids : []).map(String).slice(0, 50));
        await mutateAdmin(env, (j) => {
            const list = Array.isArray(j.messages[tok.n]) ? j.messages[tok.n] : [];
            let changed = false;
            for (const m of list) if (ids.has(m.id) && !m.readAt) { m.readAt = Date.now(); changed = true; }
            return changed ? undefined : false;
        }, `${tok.n} leyó pop-ups`);
        return [200, { ok: true }];
    }

    if (pathname === '/api/session' && method === 'GET') {
        const u = await openUser(env, tok.n);
        if (!u) throw new HttpError(401, 'Sesión no válida o caducada.');
        await loadData(env, u);
        checkSession(u, tok);
        return [200, { user: publicUser(u.account, env), data: u.data, updatedAt: u.updatedAt }];
    }

    if (pathname === '/api/roulette/spin' && method === 'POST') {
        rateLimit(`spin:${ip}:${tok.n}`, 20);
        const ro = (await loadRoulettes(env)).list.find((r) => r.id === String(body.id || ''));
        if (!ro) throw new HttpError(404, 'Esa ruleta ya no está en la tienda.');
        let prize = null;
        const { u } = await mutateUser(env, tok, (x) => {
            const rw = x.data.rewards = isObj(x.data.rewards) ? x.data.rewards : {};
            prize = spinRoulette(rw, ro);
        }, `ruleta ${ro.id}`);
        return [200, { ok: true, roulette: ro.id, prize: prize.id, rewards: u.data.rewards }];
    }

    if (pathname === '/api/data' && method === 'PUT') {
        if (JSON.stringify(body.data === undefined ? null : body.data).length > MAX_DATA_BYTES) throw new HttpError(413, 'Los datos superan el tamaño máximo (256 KB).');
        await loadRoulettes(env);
        const data = sanitizeData(body.data);
        let ctl = null;
        const { u } = await mutateUser(env, tok, (x) => {
            const d = { ...data };
            ctl = controlRewards(x.data.rewards, d.rewards);
            d.rewards = ctl.rewards;
            x.data = d; x.updatedAt = Date.now();
        }, 'datos');
        await updateLeaderboard(env, u.account.id, summaryOf(u), u.account.name);
        // Si el servidor corrigió algo o tiene cosas que el cliente no (p. ej. un ajuste del administrador), le devuelve sus recompensas
        const key = (r) => { const c = isObj(r.cosmetics) ? r.cosmetics : {}, s = isObj(r.pet) && isObj(r.pet.streak) ? r.pet.streak : {};
            return JSON.stringify([r.rombos | 0, r.earned | 0, (c.owned || []).length, c.equipped || {}, s.count | 0, s.best | 0, s.shields | 0, isObj(r.pet) ? r.pet.caredDays | 0 : 0]); };
        const differs = key(ctl.rewards) !== key(isObj(body.data.rewards) ? body.data.rewards : {});
        return [200, { updatedAt: u.updatedAt, ...(ctl.notes.length || differs ? { rewards: u.data.rewards, control: ctl.notes } : {}) }];
    }

    if (pathname === '/api/profile' && method === 'PATCH') {
        const { u } = await mutateUser(env, tok, (x) => Object.assign(x.account, cleanProfile(body.avatar === undefined ? x.account.avatar : body.avatar, body.color === undefined ? x.account.color : body.color)), 'perfil');
        await updateLeaderboard(env, u.account.id, summaryOf(u), u.account.name);
        return [200, { user: publicUser(u.account, env) }];
    }

    if (pathname === '/api/password' && method === 'POST') {
        rateLimit(`pw:${ip}:${tok.n}`, 10);
        validatePassword(body.next);
        const creds = await newCredentials(body.next);
        const { u } = await mutateUser(env, tok, async (x) => {
            if (!(await checkPassword(x.account, body.current))) throw new HttpError(401, 'La contraseña actual no es correcta.');
            Object.assign(x.account, creds); x.account.tokenVersion++;
        }, 'contraseña');
        return [200, { token: await signToken(env, u.account) }];
    }

    // Nuevo código de recuperación (pide la contraseña); el anterior deja de valer
    if (pathname === '/api/recovery' && method === 'POST') {
        rateLimit(`rc:${ip}:${tok.n}`, 6);
        const rc = await newRecovery();
        const { u } = await mutateUser(env, tok, async (x) => {
            if (!(await checkPassword(x.account, body.password))) throw new HttpError(401, 'La contraseña no es correcta.');
            x.account.recovery = rc.rec;
        }, 'código de recuperación');
        return [200, { recoveryCode: rc.code, user: publicUser(u.account, env) }];
    }

    if (pathname === '/api/account' && method === 'DELETE') {
        rateLimit(`del:${ip}:${tok.n}`, 10);
        const { u } = await mutateUser(env, tok, async (x) => {
            if (!(await checkPassword(x.account, body.password))) throw new HttpError(401, 'La contraseña no es correcta.');
            return { remove: true };
        }, 'baja');
        await updateLeaderboard(env, u.account.id, null, `baja ${u.account.name}`);
        return [200, { ok: true }];
    }

    throw new HttpError(404, 'Ruta no encontrada.');
}

// ── Entrada ─────────────────────────────────────────────────
// ── Retransmisor en tiempo real para el multijugador (/rt) ──
// Pub/sub tipo MQTT por WebSocket en el puerto 443 del propio Worker, para redes que bloquean los puertos de los
// brokers públicos (universidades, eduroam, empresas). Un Durable Object (SQLite, apto para el plan gratuito) con la
// API de hibernación: sin mensajes no consume. Protocolo JSON (cliente → servidor):
//   {op:'sub', f}  {op:'unsub', f}  {op:'pub', t, p, r}  {op:'will', t, p, r} | {op:'will'} (quitar)  {op:'bye'}
//   '{"op":"ping"}' → '{"op":"pong"}' (respuesta automática, no despierta al objeto)
// Servidor → cliente: {t, p, r} (r = 1 si es un mensaje retenido entregado al suscribirse).
export const RELAY = {
    ROOT: 'nexusarcade/',            // sólo temas del juego
    MAX_MSG: 16384,                  // bytes por mensaje
    MAX_SUBS: 64,                    // suscripciones por conexión
    MAX_TOPIC: 200,
    RETAIN_TTL: 5 * 60 * 1000,       // un retenido sin refrescar caduca (las salas se refrescan cada 20 s)
    RETAIN_WRITE: 60 * 1000,         // se guarda en disco como mucho una vez por minuto (si no cambia el contenido)
    MAX_RETAINED: 3000,
    RATE: 120                        // mensajes por segundo y conexión (el futbolín online manda ~30)
};
export function topicMatch(filter, topic) {
    const f = filter.split('/'), t = topic.split('/');
    for (let i = 0; i < f.length; i++) {
        if (f[i] === '#') return true;
        if (i >= t.length) return false;
        if (f[i] !== '+' && f[i] !== t[i]) return false;
    }
    return f.length === t.length;
}
const relayTopic = (s, wild) => typeof s === 'string' && s.length <= RELAY.MAX_TOPIC && s.startsWith(RELAY.ROOT) && (wild || !/[+#]/.test(s));
const stripId = (p) => { try { const o = JSON.parse(p); if (o && typeof o === 'object') delete o._m; return JSON.stringify(o); } catch (_) { return p; } };

export class NexusRelay {
    constructor(ctx, env) {
        this.ctx = ctx; this.env = env;
        this.retained = null;                       // Map tema → { p, t (último refresco), w (última escritura), k (contenido sin id) }
        this.rate = new Map();
        if (typeof WebSocketRequestResponsePair !== 'undefined' && ctx.setWebSocketAutoResponse)
            ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"op":"ping"}', '{"op":"pong"}'));
    }
    async fetch(request) {
        if (request.headers.get('Upgrade') !== 'websocket') return new Response('Se esperaba un WebSocket', { status: 426 });
        const pair = new WebSocketPair();
        const [client, server] = Object.values(pair);
        this.accept(server);
        return new Response(null, { status: 101, webSocket: client });
    }
    accept(ws) {
        this.ctx.acceptWebSocket(ws);
        ws.serializeAttachment({ subs: [], will: null });
    }
    att(ws) { return ws.deserializeAttachment() || { subs: [], will: null }; }
    async loadRetained() {
        if (this.retained) return this.retained;
        const map = new Map(), now = Date.now();
        const all = await this.ctx.storage.list({ prefix: 'r:' });
        for (const [k, v] of all) {
            if (!v || now - v.t > RELAY.RETAIN_TTL) { await this.ctx.storage.delete(k); continue; }
            map.set(k.slice(2), v);
        }
        return (this.retained = map);
    }
    async retain(topic, payload) {
        const map = await this.loadRetained(), now = Date.now();
        if (!payload) { if (map.delete(topic)) await this.ctx.storage.delete('r:' + topic); return; }
        const k = stripId(payload), prev = map.get(topic);
        const entry = { p: payload, t: now, w: prev ? prev.w : 0, k };
        if (!prev || prev.k !== k || now - prev.w > RELAY.RETAIN_WRITE) {
            entry.w = now;
            if (!prev && map.size >= RELAY.MAX_RETAINED) return;
            await this.ctx.storage.put('r:' + topic, entry);
        }
        map.set(topic, entry);
    }
    broadcast(topic, payload) {
        const msg = JSON.stringify({ t: topic, p: payload, r: 0 });
        for (const s of this.ctx.getWebSockets()) {
            const a = this.att(s);
            if (a.subs.some((f) => topicMatch(f, topic))) { try { s.send(msg); } catch (_) { /* cerrado */ } }
        }
    }
    async publish(topic, payload, retain) {
        if (retain) await this.retain(topic, payload);
        if (payload) this.broadcast(topic, payload);
    }
    limited(ws) {
        const now = Date.now();
        let r = this.rate.get(ws);
        if (!r || now - r.s >= 1000) { r = { s: now, n: 0 }; this.rate.set(ws, r); }
        return ++r.n > RELAY.RATE;
    }
    async webSocketMessage(ws, data) {
        if (typeof data !== 'string' || data.length > RELAY.MAX_MSG) return;
        if (data === '{"op":"ping"}') { try { ws.send('{"op":"pong"}'); } catch (_) { /* cerrado */ } return; }
        if (this.limited(ws)) return;
        let m; try { m = JSON.parse(data); } catch (_) { return; }
        if (!m || typeof m !== 'object') return;
        const a = this.att(ws);
        switch (m.op) {
            case 'sub': {
                if (!relayTopic(m.f, true) || a.subs.includes(m.f) || a.subs.length >= RELAY.MAX_SUBS) return;
                a.subs.push(m.f); ws.serializeAttachment(a);
                const map = await this.loadRetained(), now = Date.now();
                for (const [topic, e] of map) {
                    if (now - e.t > RELAY.RETAIN_TTL) { map.delete(topic); await this.ctx.storage.delete('r:' + topic); continue; }
                    if (topicMatch(m.f, topic)) { try { ws.send(JSON.stringify({ t: topic, p: e.p, r: 1 })); } catch (_) { /* cerrado */ } }
                }
                return;
            }
            case 'unsub': { const i = a.subs.indexOf(m.f); if (i >= 0) { a.subs.splice(i, 1); ws.serializeAttachment(a); } return; }
            case 'pub': {
                if (!relayTopic(m.t, false) || typeof m.p !== 'string') return;
                await this.publish(m.t, m.p, !!m.r);
                return;
            }
            case 'will': {
                a.will = relayTopic(m.t, false) && typeof m.p === 'string' ? { t: m.t, p: m.p, r: !!m.r } : null;
                ws.serializeAttachment(a);
                return;
            }
            case 'bye': { a.will = null; ws.serializeAttachment(a); try { ws.close(1000, 'bye'); } catch (_) { /* cerrado */ } return; }
            default: return;
        }
    }
    async gone(ws) {
        this.rate.delete(ws);
        const a = this.att(ws);
        if (a.will) { const w = a.will; a.will = null; try { ws.serializeAttachment(a); } catch (_) { /* cerrado */ } await this.publish(w.t, w.p, w.r); }
    }
    async webSocketClose(ws, code) { await this.gone(ws); try { ws.close(code === 1005 ? 1000 : code, 'bye'); } catch (_) { /* cerrado */ } }
    async webSocketError(ws) { await this.gone(ws); }
}

/** Origen permitido para el retransmisor: los de ALLOWED_ORIGIN, y en desarrollo localhost y file:// ("null"). */
function relayOrigin(env, origin) {
    if (!origin) return true;
    if (allowedOrigin(env, origin)) return true;
    return origin === 'null' || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function allowedOrigin(env, origin) {
    // Se compara sólo el origen (esquema + dominio + puerto): "https://x.github.io/repo" vale para "https://x.github.io"
    const list = String(env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean)
        .map((s) => { if (s === '*') return s; try { return new URL(s).origin; } catch (_) { return s; } });
    if (list.includes('*')) return '*';
    return list.includes(origin) ? origin : null;
}

/** Para el panel de escritorio (nexus-admin): acciones de administración sin sesión web y validación del catálogo. */
export const localAdmin = (env, by, pathname, method, body = {}, url = new URL('http://local' + pathname)) => adminOps(env, by, pathname, method, body, url);
export { sanitizeCatalog, sanitizeAvatars, sanitizeRoulettes, svgProblem, cssProblem, bannerHtmlProblem, bannerCssProblem, spinRoulette, summarize, CATALOG_KINDS, KIND_FILES, TITLE_TONES, BANNER_PATTERNS, BANNER_KEYS, BANNER_FLAGS };

export default {
    async fetch(request, env) {
        const origin = request.headers.get('Origin');
        // Multijugador: WebSocket al retransmisor (antes que el resto de la API)
        if (new URL(request.url).pathname === '/rt') {
            if (!env.RELAY) return new Response('Retransmisor no configurado (falta el Durable Object RELAY en wrangler.toml)', { status: 404 });
            if (!relayOrigin(env, origin)) return new Response('Origen no permitido', { status: 403 });
            return env.RELAY.get(env.RELAY.idFromName('global')).fetch(request);
        }
        // PNG de los iconos de perfil subidos desde el panel (versionados por sha: caché de un año)
        const avm = new URL(request.url).pathname.match(/^\/api\/avatars\/([a-z]{2}-[a-z0-9-]{2,24})\.png$/);
        if (avm && request.method === 'GET') {
            try {
                const cache = typeof caches !== 'undefined' ? caches.default : null;
                const hit = cache ? await cache.match(request) : null;
                if (hit) return hit;
                await loadAvatars(env);
                const sha = AV.img[avm[1]];
                const img = sha ? await avatarImage(env, sha) : null;
                if (!img) return new Response('No encontrado', { status: 404, headers: { 'Cache-Control': 'no-store' } });
                const res = new Response(img.bytes, { headers: { 'Content-Type': img.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'Access-Control-Allow-Origin': '*' } });
                if (cache) await cache.put(request, res.clone());
                return res;
            } catch (e) { return new Response('Error', { status: 502 }); }
        }
        const allow = origin ? allowedOrigin(env, origin) : null;
        // Date expuesta: el cliente usa la hora del servidor para Nexito (el reloj del dispositivo se puede adelantar)
        const cors = allow ? { 'Access-Control-Allow-Origin': allow, 'Access-Control-Expose-Headers': 'Date', Vary: 'Origin' } : {};
        const reply = (status, obj, extra = {}) => new Response(JSON.stringify(obj), {
            status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors, ...extra }
        });
        try {
            if (origin && !allow) return reply(403, { error: 'Origen no permitido.' });
            if (request.method === 'OPTIONS') {
                return new Response(null, { status: 204, headers: { ...cors,
                    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
                    'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' } });
            }
            const url = new URL(request.url);
            let body = {};
            if (request.method !== 'GET' && request.method !== 'HEAD') {
                const text = await request.text();
                if (text.length > MAX_DATA_BYTES + 4096) throw new HttpError(413, 'La petición es demasiado grande.');
                if (text) { try { body = JSON.parse(text); } catch (e) { throw new HttpError(400, 'JSON no válido.'); } }
                if (!isObj(body)) throw new HttpError(400, 'JSON no válido.');
            }
            const [status, obj, extra] = await route(request, env, url, body);
            return reply(status, obj, extra);
        } catch (e) {
            if (e instanceof HttpError) return reply(e.status, { error: e.message, ...(e.extra || {}) });
            console.error(e);
            return reply(500, { error: 'Error interno del servidor.' });
        }
    }
};
