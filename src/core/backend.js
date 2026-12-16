/* ============================================================
   NEXUS ARCADE · core/backend.js
   Capa de cuentas y datos con dos implementaciones intercambiables:
     · remote → API del Worker (cuentas y ranking globales, guardados
                en un repo privado de GitHub; ver /backend).
     · local  → localStorage de este navegador (sin servidor; modo
                de desarrollo cuando config.js no tiene API_URL).
   Todas las llamadas devuelven promesas y rechazan con Error que lleva
   `status` (HTTP) y `offline: true` si no hubo conexión.
   ============================================================ */
(function () {
    'use strict';

    const cfg = window.NEXUS_CONFIG || {};
    const API = String(cfg.API_URL || '').trim().replace(/\/+$/, '');
    const store = Nexus.storage;
    const NAME_RE = /^[A-Za-z0-9_-]{3,16}$/;
    const RESERVED = ['admin', 'root', 'nexus', 'system', 'invitado', 'guest', 'null', 'undefined'];

    const fail = (status, message, extra) => Object.assign(new Error(message), { status }, extra);
    const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);

    /** Resumen público de un jugador para el ranking (mismo formato que el Worker). */
    function summarize(user, data) {
        const stats = {};
        let played = 0, wins = 0;
        for (const [g, gs] of Object.entries(data.stats || {})) {
            if (!isObj(gs)) continue;
            const m = (x) => ({ played: x.played | 0, wins: x.wins | 0, bestScore: x.bestScore | 0, bestTime: x.bestTime === null || x.bestTime === undefined ? null : x.bestTime });
            const byMode = {};
            for (const [k, ms] of Object.entries(gs.byMode || {})) byMode[k] = m(ms);
            stats[g] = Object.assign(m(gs), { bestStreak: gs.bestStreak | 0, byMode });
            played += stats[g].played; wins += stats[g].wins;
        }
        const rw = data.rewards || {}, eq = (rw.cosmetics || {}).equipped || {};
        return {
            id: user.id, name: user.name, avatar: user.avatar, color: user.color,
            level: data.xp.level, totalXP: data.xp.total, played, wins,
            achievements: Object.keys(data.achievements || {}).length, stats,
            ach: Object.keys(data.achievements || {}), points: rw.points | 0,
            showcase: (rw.showcase || []).slice(0, 3), title: eq.title || '', frame: eq.frame || '', banner: eq.banner || '',
            season: { id: (rw.season || {}).id | 0, played: (rw.season || {}).played | 0 },
            pet: (() => { const p = rw.pet || {}, s = p.streak || {}, days = p.caredDays | 0, st = 'nexito';
                return { name: p.name || 'Nexito', best: s.best | 0, count: s.count | 0, days, stage: st, hat: eq['pet-hat'] || '', dome: eq['pet-dome'] || '', hidden: !!p.hidden }; })()
        };
    }

    // ── Remoto ──────────────────────────────────────────────
    async function http(method, path, { token, body, keepalive } = {}) {
        let res;
        try {
            res = await fetch(API + path, {
                method, keepalive: !!keepalive,
                headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
                body: body ? JSON.stringify(body) : undefined
            });
        } catch (e) { throw fail(0, 'No se pudo conectar con el servidor.', { offline: true }); }
        // Hora del servidor (Nexito no se fía del reloj del dispositivo)
        try { const dh = Date.parse(res.headers.get('Date') || ''); if (dh) { Nexus.clock = Nexus.clock || { offset: 0, now() { return Date.now() + this.offset; } }; Nexus.clock.offset = Math.abs(dh - Date.now()) > 120e3 ? dh - Date.now() : 0; } } catch (e) { /* sin cabecera */ }
        let json = null;
        try { json = await res.json(); } catch (e) { /* sin cuerpo */ }
        if (!res.ok) {
            const extra = { offline: res.status >= 502 && !(json && json.code) };
            if (json && json.code) Object.assign(extra, { code: json.code, reason: json.reason, until: json.until });
            throw fail(res.status, (json && json.error) || `Error del servidor (${res.status}).`, extra);
        }
        return json;
    }

    const Remote = {
        kind: 'remote',
        label: 'Servidor global',
        register: (p) => http('POST', '/api/register', { body: p }),
        login: (p) => http('POST', '/api/login', { body: p }),
        session: (token) => http('GET', '/api/session', { token }),
        saveData: (token, data, keepalive) => http('PUT', '/api/data', { token, body: { data }, keepalive }),
        profile: (token, patch) => http('PATCH', '/api/profile', { token, body: patch }),
        password: (token, p) => http('POST', '/api/password', { token, body: p }),
        recover: (p) => http('POST', '/api/recover', { body: p }),
        newRecovery: (token, password) => http('POST', '/api/recovery', { token, body: { password } }),
        deleteAccount: (token, password) => http('DELETE', '/api/account', { token, body: { password } }),
        leaderboard: () => http('GET', '/api/leaderboard'),
        ping: () => http('GET', '/api/health'),
        status: () => http('GET', '/api/status'),
        notices: (token) => http('GET', '/api/notices', { token }),
        ackNotices: (token, ids) => http('POST', '/api/notices/ack', { token, body: { ids } }),
        spin: (token, id) => http('POST', '/api/roulette/spin', { token, body: { id } })
    };

    // ── Local (sin servidor) ────────────────────────────────
    const hash = Nexus.core.hash;
    const db = () => store.get('ldb', { users: [] });
    const saveDb = (d) => store.set('ldb', d);
    // Avatar: id del catálogo PNG; las cuentas locales antiguas guardan un emoji y se traducen al leerlas o guardarlas
    const avId = (v) => Nexus.services.avatars ? Nexus.services.avatars.resolve(v) : v;
    const pub = (r) => Object.assign({ id: r.id, name: r.name, avatar: avId(r.avatar), color: r.color, createdAt: r.createdAt, recovery: !!r.recovery }, isLocalAdmin(r.name) ? { admin: true } : {});
    // Código de recuperación (igual que el servidor: 16 caracteres sin 0/O/1/I; sólo se guarda su hash)
    const RC_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 32);
    function localRecovery() {
        const b = crypto.getRandomValues(new Uint8Array(16));
        const code = Array.from(b, x => RC_ALPHA[x & 31]).join('').match(/.{4}/g).join('-');
        const salt = hash.randomSalt();
        return { code, rec: { salt, hash: hash.hashPassword(normCode(code), salt), at: Date.now() } };
    }
    // Cuentas administradoras en modo local: config.js → LOCAL_ADMIN: { users: ['Ana'] } (sólo desarrollo: no ven la pantalla de mantenimiento)
    const localAdminCfg = () => window.NEXUS_LOCAL_ADMIN || (window.NEXUS_CONFIG || {}).LOCAL_ADMIN || null;
    const isLocalAdmin = (name) => { const c = localAdminCfg(); return !!(c && Array.isArray(c.users) && c.users.some(u => String(u).toLowerCase() === String(name).toLowerCase())); };
    const adminState = (d) => (d.admin = Object.assign({ maintenance: { on: false, message: '', since: 0, by: '' }, suspended: {}, messages: {}, log: [] }, d.admin || {}));
    const activeSusp = (s) => (s && (!s.until || s.until > Date.now()) ? s : null);
    const suspendedFail = (s) => fail(403, `Tu cuenta está suspendida${s.until ? ' hasta el ' + new Date(s.until).toLocaleString('es-ES') : ''}${s.reason ? ': ' + s.reason : '.'}`, { code: 'suspended', reason: s.reason || '', until: s.until || null });
    const maintFail = (m) => fail(503, m.message ? `Página en mantenimiento: ${m.message}` : 'La página está en mantenimiento. Vuelve en un rato.', { code: 'maintenance' });
    const pubMaint = (m) => ({ on: !!m.on, message: m.message || '', since: m.since || 0 });
    const clean = (v, max) => String(typeof v === 'string' ? v : '').trim().slice(0, max);
    const tokenFor = (r) => `local.${r.id}.${r.tokenVersion}`;
    function authed(token) {
        const [kind, id, v] = String(token || '').split('.');
        const d = db(), rec = d.users.find(u => u.id === id);
        if (kind !== 'local' || !rec) throw fail(401, 'Sesión no válida o caducada.');
        const s = activeSusp(rec.suspended); if (s) throw suspendedFail(s);
        if (String(rec.tokenVersion) !== v) throw fail(401, 'Sesión no válida o caducada.');
        return { d, rec };
    }
    const nextTick = (v) => new Promise(r => setTimeout(() => r(v), 40));
    const run = (fn) => new Promise((res, rej) => setTimeout(() => {
        if (UNAVAILABLE) return rej(fail(0, 'El servidor de cuentas no está configurado: no se puede iniciar sesión.', { offline: true }));
        try { res(fn()); } catch (e) { rej(e); }
    }, 40));

    // Sin API_URL sólo se permite el modo local en desarrollo (file:// o localhost). En un sitio publicado
    // (p. ej. GitHub Pages) no se puede iniciar sesión sin servidor: las cuentas viven únicamente en el repositorio de datos.
    const DEV = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    const UNAVAILABLE = !API && !DEV;

    const Local = {
        kind: 'local',
        label: 'Modo local',
        register: ({ name, password, avatar, color }) => run(() => {
            const d = db();
            { const m = adminState(d).maintenance; if (m.on) throw maintFail(m); }
            if (d.users.some(u => u.name.toLowerCase() === String(name).toLowerCase())) throw fail(409, 'Ese nombre de usuario ya está en uso.');
            const salt = hash.randomSalt(), now = Date.now(), rc = localRecovery();
            const rec = { id: Nexus.util.uid(), name, avatar: avId(avatar), color, salt, hash: hash.hashPassword(password, salt), recovery: rc.rec,
                tokenVersion: 1, createdAt: now, updatedAt: now, data: Nexus.schema.userData() };
            d.users.push(rec); saveDb(d);
            return { token: tokenFor(rec), user: pub(rec), data: rec.data, updatedAt: rec.updatedAt, recoveryCode: rc.code };
        }),
        login: ({ name, password }) => run(() => {
            const d = db();
            { const m = adminState(d).maintenance; if (m.on && !isLocalAdmin(name)) throw maintFail(m); }
            const rec = d.users.find(u => u.name.toLowerCase() === String(name).toLowerCase());
            if (!rec) throw fail(404, 'No existe ninguna cuenta con ese usuario.');
            if (hash.hashPassword(password || '', rec.salt) !== rec.hash) throw fail(401, 'Contraseña incorrecta.');
            { const s = activeSusp(rec.suspended); if (s) throw suspendedFail(s); }
            rec.lastLoginAt = Date.now(); saveDb(d);
            return { token: tokenFor(rec), user: pub(rec), data: rec.data, updatedAt: rec.updatedAt };
        }),
        session: (token) => run(() => { const { rec } = authed(token); return { user: pub(rec), data: rec.data, updatedAt: rec.updatedAt }; }),
        saveData: (token, data) => run(() => {
            const { d, rec } = authed(token);
            rec.data = JSON.parse(JSON.stringify(data)); rec.updatedAt = Date.now(); saveDb(d);
            return { updatedAt: rec.updatedAt };
        }),
        profile: (token, patch) => run(() => {
            const { d, rec } = authed(token);
            if (patch.avatar) rec.avatar = avId(patch.avatar);
            if (patch.color) rec.color = patch.color;
            saveDb(d); return { user: pub(rec) };
        }),
        password: (token, { current, next }) => run(() => {
            const { d, rec } = authed(token);
            if (hash.hashPassword(current || '', rec.salt) !== rec.hash) throw fail(401, 'La contraseña actual no es correcta.');
            rec.salt = hash.randomSalt(); rec.hash = hash.hashPassword(next, rec.salt); rec.tokenVersion++;
            saveDb(d); return { token: tokenFor(rec) };
        }),
        recover: ({ name, code, password }) => run(() => {
            const d = db();
            { const m = adminState(d).maintenance; if (m.on && !isLocalAdmin(name)) throw maintFail(m); }
            const rec = d.users.find(u => u.name.toLowerCase() === String(name).toLowerCase());
            const c = normCode(code);
            if (!rec || !rec.recovery || c.length < 8 || hash.hashPassword(c, rec.recovery.salt) !== rec.recovery.hash) throw fail(401, 'El usuario o el código de recuperación no son correctos.', { code: 'bad_recovery' });
            { const s = activeSusp(rec.suspended); if (s) throw suspendedFail(s); }
            const rc = localRecovery();
            rec.salt = hash.randomSalt(); rec.hash = hash.hashPassword(password, rec.salt); rec.tokenVersion++; rec.recovery = rc.rec; rec.lastLoginAt = Date.now();
            saveDb(d);
            return { token: tokenFor(rec), user: pub(rec), data: rec.data, updatedAt: rec.updatedAt, recoveryCode: rc.code, via: 'recovery' };
        }),
        newRecovery: (token, password) => run(() => {
            const { d, rec } = authed(token);
            if (hash.hashPassword(password || '', rec.salt) !== rec.hash) throw fail(401, 'La contraseña no es correcta.');
            const rc = localRecovery(); rec.recovery = rc.rec; saveDb(d);
            return { recoveryCode: rc.code, user: pub(rec) };
        }),
        deleteAccount: (token, password) => run(() => {
            const { d, rec } = authed(token);
            if (hash.hashPassword(password || '', rec.salt) !== rec.hash) throw fail(401, 'La contraseña no es correcta.');
            d.users = d.users.filter(u => u.id !== rec.id); saveDb(d);
            return { ok: true };
        }),
        leaderboard: () => run(() => ({
            updatedAt: Date.now(),
            players: db().users.map(r => summarize(pub(r), Nexus.schema.normalize(JSON.parse(JSON.stringify(r.data)))))
        })),
        ping: () => (UNAVAILABLE ? Promise.reject(fail(0, 'Servidor no configurado', { offline: true })) : nextTick({ ok: true })),
        status: () => run(() => ({ maintenance: pubMaint(adminState(db()).maintenance) })),
        notices: (token) => run(() => {
            const [, id] = String(token || '').split('.');
            const d = db(), A = adminState(d), rec = d.users.find(u => u.id === id);
            if (!rec) throw fail(401, 'Sesión no válida o caducada.');
            const ln = rec.name.toLowerCase(), s = activeSusp(A.suspended[ln]);
            return { maintenance: pubMaint(A.maintenance), messages: (A.messages[ln] || []).filter(m => !m.readAt).map(({ id: i, title, body, kind, at }) => ({ id: i, title, body, kind, at })),
                suspended: s ? { reason: s.reason || '', until: s.until || null } : null };
        }),
        ackNotices: (token, ids) => run(() => {
            const [, id] = String(token || '').split('.');
            const d = db(), A = adminState(d), rec = d.users.find(u => u.id === id);
            if (!rec) throw fail(401, 'Sesión no válida o caducada.');
            for (const m of A.messages[rec.name.toLowerCase()] || []) if (ids.includes(m.id) && !m.readAt) m.readAt = Date.now();
            saveDb(d); return { ok: true };
        }),
        /** Giro de una ruleta (como el servidor: services/rewards.js → spinOn). */
        spin: (token, id) => run(() => {
            const { d, rec } = authed(token);
            const RW = Nexus.services.rewards, ro = RW.rouletteDef(id);
            if (!ro) throw fail(404, 'Esa ruleta ya no está en la tienda.');
            rec.data = Nexus.schema.normalize(rec.data || {});
            const res = RW.spinOn(rec.data.rewards, ro);
            if (res.error) throw fail(res.status || 409, res.error);
            rec.updatedAt = Date.now(); saveDb(d);
            return { ok: true, roulette: ro.id, prize: res.id, rewards: rec.data.rewards };
        })
    };

    Nexus.backend = API ? Remote : Local;
    Nexus.backend.unavailable = UNAVAILABLE;
    Nexus.backend.NAME_RE = NAME_RE;
    Nexus.backend.RESERVED = RESERVED;
    Nexus.core.summarize = summarize;
})();
