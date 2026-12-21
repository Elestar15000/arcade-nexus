/* ============================================================
   NEXUS ARCADE · packages/contracts/app.mjs
   Contrato PÚBLICO de la web (fase 3): los únicos comandos que acepta el Edge en /app/*.
   El navegador sólo habla con su propio origen; el Edge valida cada comando con este contrato,
   descarta los campos que no declara y lo pasa al Core (sin ruta pública) como /api/*.

   Diferencias con el contrato interno (api.mjs):
     · la sesión va en una cookie HttpOnly: ninguna respuesta lleva `token`;
     · registro, inicio de sesión y recuperación admiten `turnstile` (verificación anti-bots, la usa el Edge);
     · comandos propios del Edge: GET /app/csrf y POST /app/logout;
     · binarios fuera del contrato JSON: GET /app/avatars/<id>.png y el retransmisor /app/rt (WebSocket).
   ============================================================ */
import { API } from './api.mjs';

const str = (o = {}) => ({ type: 'string', ...o });
const TURNSTILE = str({ maxLength: 2048 });
const withoutToken = (s) => {
    if (!s || !s.properties || !s.properties.token) return s;
    const { token, ...properties } = s.properties;
    return { ...s, properties, required: (s.required || []).filter((k) => k !== 'token') };
};

/** Comandos que necesitan verificación anti-bots (si el sitio la tiene configurada). */
export const TURNSTILE_COMMANDS = new Set(['POST /app/register', 'POST /app/login', 'POST /app/recover']);

/** 'MÉTODO /app/x' → { core: 'MÉTODO /api/x', auth, request?, response, turnstile? } */
export const APP = {};
for (const [key, c] of Object.entries(API)) {
    const [method, path] = key.split(' ');
    const app = `${method} ${path.replace(/^\/api\//, '/app/')}`;
    const request = c.request && TURNSTILE_COMMANDS.has(app) ? { ...c.request, properties: { ...c.request.properties, turnstile: TURNSTILE } } : c.request;
    APP[app] = { core: key, auth: c.auth, request, response: withoutToken(c.response), turnstile: TURNSTILE_COMMANDS.has(app) };
}
// Cambiar la contraseña renueva la cookie: la respuesta pública es { ok }
APP['POST /app/password'].response = { type: 'object', properties: { ok: { const: true } }, required: ['ok'] };
APP['GET /app/csrf'] = { core: null, auth: false, response: { type: 'object', properties: { ok: { const: true } }, required: ['ok'] } };
APP['POST /app/logout'] = { core: null, auth: false, request: { type: 'object', properties: {} }, response: { type: 'object', properties: { ok: { const: true } }, required: ['ok'] } };

/**
 * Códigos de error públicos y estables (con su mensaje para el jugador). Cualquier otro error del Core se traduce a
 * uno de estos según su estado HTTP; los 5xx salen siempre como `unavailable`, sin detalle.
 */
export const PUBLIC_CODES = {
    bad_command: 'La petición no es válida.',
    unknown_command: 'Esa acción no existe.',
    origin: 'Petición rechazada: no viene de la web de Nexus Arcade.',
    csrf: 'La sesión de la página ha caducado. Recarga la página e inténtalo de nuevo.',
    turnstile: 'Completa la verificación de seguridad e inténtalo de nuevo.',
    rate_limited: 'Demasiadas peticiones seguidas. Espera un momento.',
    too_large: 'La petición es demasiado grande.',
    unauthorized: 'Sesión no válida o caducada.',
    forbidden: 'No tienes permiso para hacer eso.',
    not_found: 'No se ha encontrado.',
    conflict: 'Otro cambio llegó a la vez. Inténtalo de nuevo.',
    unavailable: 'El servidor no responde ahora mismo. Inténtalo de nuevo en un momento.',
    // Del Core (su mensaje ya es para el jugador)
    outdated: 'La web se ha actualizado: recarga la página.',
    bad_ticket: '', ticket_expired: '', bad_result: '',
    bad_request: '', maintenance: '', suspended: '', bad_recovery: '', bad_name: '', bad_password: '',
    not_enough_rombos: '', roulette_complete: '', roulette_ended: '', roulette_not_started: '', roulette_used: ''
};
/** Campos extra que puede llevar un error público además de { error, code }. */
export const ERROR_EXTRAS = { suspended: ['reason', 'until'] };
/** Código por defecto según el estado HTTP. */
export const codeForStatus = (s) => ({ 400: 'bad_request', 401: 'unauthorized', 403: 'forbidden', 404: 'not_found', 409: 'conflict', 410: 'outdated', 413: 'too_large', 429: 'rate_limited', 503: 'unavailable' }[s] || (s >= 500 ? 'unavailable' : 'bad_request'));

export const appContractOf = (method, path) => APP[`${method.toUpperCase()} ${path}`] || null;
