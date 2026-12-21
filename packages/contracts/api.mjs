/* ============================================================
   NEXUS ARCADE · packages/contracts/api.mjs
   Contrato de la API pública ACTUAL (la que usa la web hoy), escrito como datos.
   Es la referencia de la migración: mientras dure, las respuestas del Worker deben
   cumplirlo (tests/contract_test.mjs). Las fases siguientes añaden aquí los
   comandos nuevos (game.finish, shop.buy…) y retiran los antiguos.

   Cada entrada:  'MÉTODO /ruta': { auth, request?, response, gone? }
     gone      ruta retirada: responde siempre 410 { code: 'outdated' }
     auth      true si exige sesión
     request   esquema del cuerpo (sólo POST/PUT/PATCH/DELETE)
     response  esquema de la respuesta correcta (2xx)
   Las respuestas de error siempre cumplen ERROR.
   ============================================================ */

const str = (o = {}) => ({ type: 'string', ...o });
const int = (o = {}) => ({ type: 'integer', ...o });
const obj = (properties = {}, required = [], extra = {}) => ({ type: 'object', properties, required, ...extra });

export const NAME = str({ pattern: '^[A-Za-z0-9_-]{3,16}$' });
export const PASSWORD = str({ minLength: 6, maxLength: 64 });     // packages/domain/player.mjs: PASSWORD_MIN y PASSWORD_MAX
export const RECOVERY_CODE = str({ pattern: '^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$' });
export const TIMESTAMP = int({ minimum: 0 });

/** Usuario público (sin credenciales). */
export const PUBLIC_USER = obj({
    id: str({ minLength: 1 }), name: NAME, avatar: str({ minLength: 1 }), color: str(), createdAt: TIMESTAMP,
    recovery: { type: 'boolean' }, admin: { const: true }
}, ['id', 'name', 'avatar', 'createdAt', 'recovery'], { additionalProperties: false });

/** Error: mensaje para el jugador y, a veces, un código estable. */
export const ERROR = obj({ error: str({ minLength: 1 }), code: str() }, ['error']);

export const KEY = str({ pattern: '^[a-z0-9_-]{1,24}$' });
/** Progreso calculado por el servidor (lo adopta la web tras cada partida). */
const PROGRESS = obj({ xp: obj({ level: int({ minimum: 1 }), xp: int({ minimum: 0 }), total: int({ minimum: 0 }) }, ['level', 'xp', 'total']),
    meta: { type: 'object' }, stats: { type: 'object' }, history: { type: 'array' }, achievements: { type: 'object' }, points: int({ minimum: 0 }) }, ['xp', 'stats', 'history', 'achievements']);

const SESSION = obj({ token: str({ minLength: 20 }), user: PUBLIC_USER, data: { type: 'object' }, updatedAt: TIMESTAMP }, ['token', 'user', 'data']);
const MAINT = { type: ['object', 'null'] };

export const API = {
    'GET /api/health': { auth: false, response: obj({ ok: { const: true } }, ['ok']) },
    'GET /api/status': { auth: false, response: obj({ maintenance: MAINT }, ['maintenance']) },
    'GET /api/cosmetics': { auth: false, response: obj({ v: int(), version: str(), unchanged: { type: 'boolean' }, items: { type: 'array' } }, ['version']) },
    'GET /api/leaderboard': { auth: false, response: obj({ updatedAt: TIMESTAMP, players: { type: 'array', items: { type: 'object' } } }, ['updatedAt', 'players']) },

    'POST /api/register': {
        auth: false,
        request: obj({ name: NAME, password: PASSWORD, avatar: str(), color: str() }, ['name', 'password']),
        response: { ...SESSION, properties: { ...SESSION.properties, recoveryCode: RECOVERY_CODE }, required: [...SESSION.required, 'recoveryCode'] }
    },
    'POST /api/login': {
        auth: false,
        request: obj({ name: str({ maxLength: 32 }), password: str({ maxLength: 128 }), totp: str() }, ['name', 'password']),
        response: SESSION
    },
    'POST /api/recover': {
        auth: false,
        request: obj({ name: str({ maxLength: 32 }), code: str({ maxLength: 32 }), password: PASSWORD }, ['name', 'code', 'password']),
        response: { ...SESSION, properties: { ...SESSION.properties, recoveryCode: RECOVERY_CODE, via: { enum: ['recovery', 'temporal'] } }, required: [...SESSION.required, 'recoveryCode', 'via'] }
    },

    'GET /api/session': { auth: true, response: obj({ user: PUBLIC_USER, data: { type: 'object' }, updatedAt: TIMESTAMP }, ['user', 'data']) },
    'GET /api/notices': {
        auth: true,
        response: obj({
            maintenance: MAINT,
            messages: { type: 'array', items: obj({ id: str(), title: str(), body: str(), kind: { enum: ['info', 'warn', 'alert'] }, at: TIMESTAMP }, ['id', 'title', 'kind']) },
            suspended: { type: ['object', 'null'] }
        }, ['messages'])
    },
    'POST /api/notices/ack': { auth: true, request: obj({ ids: { type: 'array', items: str(), maxItems: 50 } }), response: obj({ ok: { const: true } }, ['ok']) },
    'POST /api/roulette/spin': {
        auth: true, request: obj({ id: str({ minLength: 1, maxLength: 64 }) }, ['id']),
        response: obj({ ok: { const: true }, roulette: str(), prize: str(), rewards: { type: 'object' } }, ['ok', 'roulette', 'prize', 'rewards'])
    },
    // Fase 4: el servidor calcula el progreso. La web abre la partida (billete firmado) y la cierra con su resultado.
    'POST /api/game/start': { auth: true, request: obj({ game: KEY }, ['game']), response: obj({ ticket: str({ minLength: 20 }), at: TIMESTAMP }, ['ticket', 'at']) },
    'POST /api/game/finish': {
        auth: true,
        request: obj({
            ticket: str({ minLength: 20, maxLength: 1024 }), mode: KEY, tz: int({ minimum: -840, maximum: 840 }),
            result: obj({ won: { type: 'boolean' }, endless: { type: 'boolean' }, score: { type: 'number' }, time: { type: 'number' }, xp: { type: 'number' } }, ['score', 'time']),
            achievements: { type: 'array', items: str({ maxLength: 32 }), maxItems: 40 }, extra: { type: 'object' },
            state: obj({ settings: { type: 'object' }, saves: { type: 'object' }, rewards: { type: 'object' } })    // como PUT /api/state, en el mismo commit
        }, ['ticket', 'mode', 'result']),
        response: obj({ updatedAt: TIMESTAMP, xp: int({ minimum: 0 }), records: { type: 'object' }, unlocked: { type: 'array', items: str() }, levelUp: { type: 'boolean' },
            newLevel: int({ minimum: 1 }), duplicate: { type: 'boolean' }, progress: PROGRESS, rewards: { type: 'object' }, control: { type: 'array' } }, ['updatedAt', 'xp', 'records', 'unlocked', 'progress'])
    },
    'POST /api/achievements': {
        auth: true, request: obj({ ids: { type: 'array', items: str({ maxLength: 32 }), maxItems: 40 } }, ['ids']),
        response: obj({ updatedAt: TIMESTAMP, unlocked: { type: 'array', items: str() }, xp: int({ minimum: 0 }), progress: PROGRESS }, ['updatedAt', 'unlocked', 'progress'])
    },
    // Lo que sigue siendo del jugador: ajustes, partidas a medias y recompensas (controladas por el servidor)
    'PUT /api/state': {
        auth: true, request: obj({ settings: { type: 'object' }, saves: { type: 'object' }, rewards: { type: 'object' } }),
        response: obj({ updatedAt: TIMESTAMP, rewards: { type: 'object' }, control: { type: 'array' } }, ['updatedAt'])
    },
    'POST /api/progress/reset': { auth: true, request: obj({}), response: obj({ updatedAt: TIMESTAMP, progress: PROGRESS }, ['updatedAt', 'progress']) },
    // Versión anterior de la web: siempre 410 { code: 'outdated' }
    'PUT /api/data': { auth: true, gone: true, request: obj({ data: { type: 'object' } }, ['data']), response: ERROR },
    'PATCH /api/profile': { auth: true, request: obj({ avatar: str(), color: str() }), response: obj({ user: PUBLIC_USER }, ['user']) },
    'POST /api/password': { auth: true, request: obj({ current: str(), next: PASSWORD }, ['current', 'next']), response: obj({ token: str({ minLength: 20 }) }, ['token']) },
    'POST /api/recovery': { auth: true, request: obj({ password: str() }, ['password']), response: obj({ recoveryCode: RECOVERY_CODE, user: PUBLIC_USER }, ['recoveryCode', 'user']) },
    'DELETE /api/account': { auth: true, request: obj({ password: str() }, ['password']), response: obj({ ok: { const: true } }, ['ok']) }
};

/** Contrato de una ruta, o null si no es pública. */
export const contractOf = (method, path) => API[`${method.toUpperCase()} ${path}`] || null;
