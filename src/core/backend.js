/* ============================================================
   NEXUS ARCADE · core/backend.js
   Cliente de la API de cuentas y datos (el único backend: el Worker).
   La web no lleva ninguna copia de las reglas del servidor: sin API_URL
   no hay cuentas. Para desarrollar en local se arranca el Worker de verdad
   con  node tools/dev/server.mjs  (ver README, «Desarrollo en local»).
   Todas las llamadas devuelven promesas y rechazan con Error que lleva
   `status` (HTTP) y `offline: true` si no hubo conexión.
   ============================================================ */
(function () {
    'use strict';

    const cfg = window.NEXUS_CONFIG || {};
    const API = String(cfg.API_URL || '').trim().replace(/\/+$/, '');

    const fail = (status, message, extra) => Object.assign(new Error(message), { status }, extra);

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
        try { const dh = Date.parse(res.headers.get('Date') || ''); if (dh) { Nexus.clock.offset = Math.abs(dh - Date.now()) > 120e3 ? dh - Date.now() : 0; } } catch (e) { /* sin cabecera */ }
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

    /** Sin API_URL: cada llamada falla con un mensaje claro (no hay modo sin servidor). */
    const Unavailable = Object.fromEntries(Object.keys(Remote).filter((k) => typeof Remote[k] === 'function')
        .map((k) => [k, () => Promise.reject(fail(0, 'El servidor de cuentas no está configurado: no se puede iniciar sesión.', { offline: true }))]));

    Nexus.backend = API ? Remote : Object.assign({ kind: 'remote', label: 'Sin servidor' }, Unavailable);
    Nexus.backend.unavailable = !API;
})();
