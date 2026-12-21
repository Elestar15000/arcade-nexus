/* NEXUS ARCADE · packages/domain/util.mjs
   Utilidades puras que comparten las reglas: tipos, fechas y azar con semilla.
   Las fechas «locales» usan la zona horaria de quien ejecuta (la del jugador en la web). */

export const KEY_RE = /^[a-z0-9_-]{1,24}$/;
export const ACH_RE = /^[a-z0-9_]{1,32}$/;
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const COSMETIC_RE = /^(?:fr|t|th|pt|bn|sk|nx|av:rw)-[a-z0-9-]{1,40}$/;

export function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
/** Entero en [0, max]; cualquier otra cosa → 0. */
export function clampInt(v, max) { v = Math.floor(Number(v)); return Number.isFinite(v) && v > 0 ? Math.min(v, max) : 0; }
export function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

const pad2 = (n) => String(n).padStart(2, '0');
/** Clave AAAA-MM-DD de un instante (ms o Date) en hora local. */
export function dayKey(t) {
    const d = t instanceof Date ? t : new Date(t);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
/** Clave AAAA-MM-DD en UTC. */
export function utcDay(t) { return new Date(t).toISOString().slice(0, 10); }
/** Días desde 1970 de una clave AAAA-MM-DD (null si no es válida). */
export function dayNum(k) { return DAY_RE.test(k || '') ? Math.floor(Date.parse(k + 'T00:00:00Z') / 864e5) : null; }
/** Días enteros entre dos claves AAAA-MM-DD (b − a). */
export function daysBetween(a, b) {
    const pa = a.split('-').map(Number), pb = b.split('-').map(Number);
    return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}
/** Clave AAAA-MM-DD n días después (hora local). */
export function addDays(k, n) { const [y, m, d] = k.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n)); }
/** Lunes de la semana de un instante, como clave AAAA-MM-DD (hora local). */
export function weekKey(t) { const x = new Date(t instanceof Date ? t.getTime() : t); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return dayKey(x); }
export function isWeekend(t) { const d = t instanceof Date ? t : new Date(t); return d.getDay() === 0 || d.getDay() === 6; }

/** Generador determinista a partir de un texto (mismas misiones para todos el mismo día). */
export function seededRng(seed) {
    let h = 1779033703 ^ seed.length;
    for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function pickFrom(rand, list) { return list[Math.floor(rand() * list.length)]; }
