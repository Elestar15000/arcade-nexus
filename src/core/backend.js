/* ============================================================
   NEXUS ARCADE · core/backend.js
   Cliente de los comandos del servidor. La web sólo habla con SU PROPIO origen: /app/* (el Edge,
   Cloudflare Pages Functions), que valida cada comando y lo pasa al backend, que no es accesible
   desde Internet. La sesión va en una cookie HttpOnly que JavaScript no puede leer; las peticiones
   que cambian algo llevan además el token anti-CSRF que el Edge devuelve en la cabecera X-CSRF-Token.
   NEXUS_CONFIG.APP_URL cambia la dirección de los comandos (por defecto «app», relativa a la página;
   '' = sitio sin servidor). Para desarrollar: node tools/dev/server.mjs (Edge + backend en local).
   Todas las llamadas devuelven promesas y rechazan con Error que lleva `status` (HTTP), `code`
   (código público estable) y `offline: true` si no hubo conexión.
   ============================================================ */
import { Nexus } from './namespace.js';
(function () {
    'use strict';

    const cfg = window.NEXUS_CONFIG || {};
    const raw = cfg.APP_URL === undefined || cfg.APP_URL === null ? 'app' : String(cfg.APP_URL).trim();
    const APP = raw ? new URL(raw.replace(/\/+$/, '') + '/', document.baseURI).href.replace(/\/+$/, '') : '';
    let csrf = '';

    const fail = (status, message, extra) => Object.assign(new Error(message), { status }, extra);

    async function send(method, path, { body, keepalive } = {}) {
        let res;
        try {
            res = await fetch(APP + path, {
                method, keepalive: !!keepalive, credentials: 'same-origin', cache: 'no-store',
                headers: Object.assign({ 'Content-Type': 'application/json' }, csrf ? { 'X-CSRF-Token': csrf } : {}),
                body: body ? JSON.stringify(body) : undefined
            });
        } catch (e) { throw fail(0, 'No se pudo conectar con el servidor.', { offline: true }); }
        const t = res.headers.get('X-CSRF-Token');
        if (t) csrf = t;
        // Hora del servidor (Nexito no se fía del reloj del dispositivo)
        try { const dh = Date.parse(res.headers.get('Date') || ''); if (dh) { Nexus.clock.offset = Math.abs(dh - Date.now()) > 120e3 ? dh - Date.now() : 0; } } catch (e) { /* sin cabecera */ }
        let json = null;
        try { json = await res.json(); } catch (e) { /* sin cuerpo */ }
        return { res, json };
    }

    async function http(method, path, opts = {}) {
        const mutating = method !== 'GET';
        if (!csrf) await send('GET', '/csrf');           // primera petición: inicia la sesión de navegador y pide el token anti-CSRF
        let { res, json } = await send(method, path, opts);
        // Token anti-CSRF caducado (p. ej. la página llevaba mucho abierta): se renueva y se repite una vez
        if (mutating && res.status === 403 && json && json.code === 'csrf') ({ res, json } = await send(method, path, opts));
        if (!res.ok) {
            const code = json && json.code;
            const extra = { offline: res.status >= 502 && (!code || code === 'unavailable') };
            if (code) Object.assign(extra, { code, reason: json.reason, until: json.until });
            throw fail(res.status, (json && json.error) || `Error del servidor (${res.status}).`, extra);
        }
        return json;
    }

    // ── Turnstile (verificación anti-bots de Cloudflare) en registro, inicio de sesión y recuperación ──
    // Sólo si config.js trae TURNSTILE_SITE_KEY. Normalmente no se ve nada; si Cloudflare duda, aparece abajo una casilla.
    let tsReady = null;
    function turnstileToken() {
        const key = cfg.TURNSTILE_SITE_KEY;
        if (!key) return Promise.resolve('');
        tsReady = tsReady || new Promise((ok, ko) => {
            const s = document.createElement('script');
            s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true;
            s.onload = ok; s.onerror = () => { tsReady = null; ko(fail(0, 'No se pudo cargar la verificación de seguridad.', { offline: true })); };
            document.head.appendChild(s);
        });
        return tsReady.then(() => new Promise((ok, ko) => {
            let box = document.getElementById('nx-turnstile');
            if (!box) { box = document.createElement('div'); box.id = 'nx-turnstile'; box.className = 'nx-turnstile'; document.body.appendChild(box); }
            let id = null;
            const done = () => setTimeout(() => { try { window.turnstile.remove(id); } catch (e) { /* ya quitado */ } }, 0);
            id = window.turnstile.render(box, {
                sitekey: key, appearance: 'interaction-only', language: 'es',
                callback: (t) => { done(); ok(t); },
                'error-callback': () => { done(); ko(fail(403, 'No se pudo completar la verificación de seguridad. Inténtalo de nuevo.', { code: 'turnstile' })); },
                'expired-callback': () => { done(); ko(fail(403, 'La verificación de seguridad ha caducado. Inténtalo de nuevo.', { code: 'turnstile' })); }
            });
        }));
    }
    const verified = async (p) => { const t = await turnstileToken(); return t ? Object.assign({}, p, { turnstile: t }) : p; };

    // Los parámetros `token` se mantienen por compatibilidad: la sesión la lleva la cookie, no el código
    const Remote = {
        kind: 'remote',
        label: 'Servidor global',
        register: async (p) => http('POST', '/register', { body: await verified(p) }),
        login: async (p) => http('POST', '/login', { body: await verified(p) }),
        logout: () => http('POST', '/logout', { body: {} }),
        session: () => http('GET', '/session'),
        // Lo que sigue siendo del jugador (ajustes, partidas a medias, recompensas). XP y estadísticas: sólo con game.finish
        saveState: (token, state, keepalive) => http('PUT', '/state', { body: state, keepalive }),
        gameStart: (game) => http('POST', '/game/start', { body: { game } }),
        gameFinish: (cmd, keepalive) => http('POST', '/game/finish', { body: cmd, keepalive }),
        claimAchievements: (ids) => http('POST', '/achievements', { body: { ids } }),
        resetProgress: () => http('POST', '/progress/reset', { body: {} }),
        profile: (token, patch) => http('PATCH', '/profile', { body: patch }),
        password: (token, p) => http('POST', '/password', { body: p }),
        recover: async (p) => http('POST', '/recover', { body: await verified(p) }),
        newRecovery: (token, password) => http('POST', '/recovery', { body: { password } }),
        deleteAccount: (token, password) => http('DELETE', '/account', { body: { password } }),
        leaderboard: () => http('GET', '/leaderboard'),
        ping: () => http('GET', '/health'),
        status: () => http('GET', '/status'),
        notices: () => http('GET', '/notices'),
        ackNotices: (token, ids) => http('POST', '/notices/ack', { body: { ids } }),
        spin: (token, id) => http('POST', '/roulette/spin', { body: { id } }),
        /** Dirección de un recurso del servidor (catálogo, PNG de iconos, retransmisor). */
        url: (path) => APP + path
    };

    /** Sin servidor (APP_URL: ''): cada llamada falla con un mensaje claro (no hay modo sin servidor). */
    const Unavailable = Object.fromEntries(Object.keys(Remote).filter((k) => typeof Remote[k] === 'function' && k !== 'url')
        .map((k) => [k, () => Promise.reject(fail(0, 'El servidor de cuentas no está configurado: no se puede iniciar sesión.', { offline: true }))]));

    Nexus.backend = APP ? Remote : Object.assign({ kind: 'remote', label: 'Sin servidor', url: () => '' }, Unavailable);
    Nexus.backend.unavailable = !APP;
    /** Base de los comandos ('' sin servidor). */
    Nexus.backend.base = APP;
})();
