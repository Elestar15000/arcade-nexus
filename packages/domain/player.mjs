/* NEXUS ARCADE · packages/domain/player.mjs
   Agregado Player: nombre, contraseña, código de recuperación, suspensión y mantenimiento. */
import { DomainError } from './errors.mjs';
import { isObj } from './util.mjs';

export const NAME_RE = /^[A-Za-z0-9_-]{3,16}$/;
export const RESERVED = ['admin', 'root', 'nexus', 'system', 'invitado', 'guest', 'null', 'undefined'];
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 64;
export const DEFAULT_COLOR = '#6c5ce7';

/** Motivo por el que un nombre no vale, o '' si vale. */
export function nameProblem(name) {
    if (typeof name !== 'string' || !NAME_RE.test(name)) return 'El usuario debe tener 3–16 caracteres: letras, números, guion o guion bajo.';
    if (RESERVED.includes(name.toLowerCase())) return 'Ese nombre está reservado.';
    return '';
}
export function validateName(name) { const p = nameProblem(name); if (p) throw new DomainError('bad_name', p, 400); }

/** Motivo por el que una contraseña no vale, o ''. */
export function passwordProblem(pw) {
    return typeof pw !== 'string' || pw.length < PASSWORD_MIN || pw.length > PASSWORD_MAX ? `La contraseña debe tener entre ${PASSWORD_MIN} y ${PASSWORD_MAX} caracteres.` : '';
}
export function validatePassword(pw) { const p = passwordProblem(pw); if (p) throw new DomainError('bad_password', p, 400); }

/** Color de perfil válido (#rrggbb en minúsculas) o el de serie. */
// ── Avatar ──
// La lista de iconos vive en la base de datos (avatars/catalog.json); aquí sólo lo que no depende de ella.
/** Icono por defecto mientras la base de datos no tiene catálogo de iconos. */
export const AVATAR_DEFAULT = 'nx-nexo';
/** Avatares de la versión con emojis → id equivalente (cuentas antiguas y clientes viejos). Tabla histórica: no cambia. */
export const LEGACY_AVATARS = {
    '🎮': 'nx-gamepad', '🕹': 'ar-joystick', '👾': 'ar-invader', '🤖': 'ar-robot', '🦊': 'fa-fox',
    '🐱': 'mi-detective', '🐼': 'fa-panda', '🦁': 'es-lion', '🐸': 'fa-frog', '🐙': 'mi-octopus',
    '🦄': 'fa-unicorn', '🐲': 'es-dragon', '🚀': 'ar-rocket', '⚡': 'nx-bolt', '🔥': 'fa-phoenix',
    '💎': 'nx-gem', '🎯': 'me-archer', '🧠': 'me-brain', '👑': 'nx-crown', '🌟': 'nx-star'
};
/** Id equivalente a un emoji antiguo (sin selector de variante ni tono de piel) o null. */
export function legacyAvatar(v) { return typeof v === 'string' ? LEGACY_AVATARS[v.replace(/[\uFE0F\u{1F3FB}-\u{1F3FF}]/gu, '')] || null : null; }

export function cleanColor(color) { return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color.toLowerCase() : DEFAULT_COLOR; }

// ── Códigos de recuperación ──
// Sin 0/O/1/I para que no se confundan al copiarlos. 16 caracteres ≈ 80 bits; el temporal del panel, 8.
export const RC_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const RESET_TTL = 24 * 3600 * 1000;
/** Código XXXX-XXXX-… de `len` caracteres. bytes(n) → n números aleatorios en [0, 255] (puerto RandomSource). */
export function recoveryCode(len, bytes) {
    return Array.from(bytes(len), (x) => RC_ALPHA[x & 31]).join('').match(/.{4}/g).join('-');
}
/** Lo que se compara: mayúsculas, sin guiones ni espacios. */
export function normCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 32); }

// ── Suspensión y mantenimiento ──
/** La suspensión si sigue vigente a esa hora; si no, null. */
export function activeSuspension(s, now) { return isObj(s) && (!s.until || s.until > now) ? s : null; }
export function suspensionMessage(s) {
    return `Tu cuenta está suspendida${s.until ? ' hasta el ' + new Date(s.until).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' }) : ''}${s.reason ? ': ' + s.reason : '.'}`;
}
/** Lo que el jugador puede ver del mantenimiento. */
export function publicMaintenance(m) { m = isObj(m) ? m : {}; return { on: !!m.on, message: m.message || '', since: m.since || 0 }; }
