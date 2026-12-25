/* ============================================================
   NEXUS ARCADE · core/domain.js
   GENERADO con  node tools/build/domain-bundle.mjs  a partir de packages/domain/ — no se edita a mano.
   Reglas de negocio compartidas con el Worker: Nexus.domain.{errors, util, player, progress, missions, economy, achievements, achrules, leaderboard, results}
   ============================================================ */
import { Nexus } from './namespace.js';
(function () {
    'use strict';
    const __m = {};

    // ── packages/domain/errors.mjs ──
    __m.errors = (function () {
/* NEXUS ARCADE · packages/domain/errors.mjs
   Error de una regla de negocio. No sabe nada de HTTP: `status` es sólo una pista para quien lo traduzca
   (el Worker lo convierte en una respuesta; la web lo muestra tal cual). */
class DomainError extends Error {
    constructor(code, message, status = 400, extra = null) {
        super(message);
        this.name = 'DomainError';
        this.code = code;
        this.status = status;
        this.extra = extra;
    }
}
return { DomainError };
    })();

    // ── packages/domain/util.mjs ──
    __m.util = (function () {
/* NEXUS ARCADE · packages/domain/util.mjs
   Utilidades puras que comparten las reglas: tipos, fechas y azar con semilla.
   Las fechas «locales» usan la zona horaria de quien ejecuta (la del jugador en la web). */

const KEY_RE = /^[a-z0-9_-]{1,24}$/;
const ACH_RE = /^[a-z0-9_]{1,32}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const COSMETIC_RE = /^(?:fr|t|th|pt|bn|sk|nx|av:rw)-[a-z0-9-]{1,40}$/;

function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
/** Entero en [0, max]; cualquier otra cosa → 0. */
function clampInt(v, max) { v = Math.floor(Number(v)); return Number.isFinite(v) && v > 0 ? Math.min(v, max) : 0; }
function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

const pad2 = (n) => String(n).padStart(2, '0');
/** Clave AAAA-MM-DD de un instante (ms o Date) en hora local. */
function dayKey(t) {
    const d = t instanceof Date ? t : new Date(t);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
/** Clave AAAA-MM-DD en UTC. */
function utcDay(t) { return new Date(t).toISOString().slice(0, 10); }
/** Días desde 1970 de una clave AAAA-MM-DD (null si no es válida). */
function dayNum(k) { return DAY_RE.test(k || '') ? Math.floor(Date.parse(k + 'T00:00:00Z') / 864e5) : null; }
/** Días enteros entre dos claves AAAA-MM-DD (b − a). */
function daysBetween(a, b) {
    const pa = a.split('-').map(Number), pb = b.split('-').map(Number);
    return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}
/** Clave AAAA-MM-DD n días después (hora local). */
function addDays(k, n) { const [y, m, d] = k.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n)); }
/** Lunes de la semana de un instante, como clave AAAA-MM-DD (hora local). */
function weekKey(t) { const x = new Date(t instanceof Date ? t.getTime() : t); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return dayKey(x); }
function isWeekend(t) { const d = t instanceof Date ? t : new Date(t); return d.getDay() === 0 || d.getDay() === 6; }

/** Generador determinista a partir de un texto (mismas misiones para todos el mismo día). */
function seededRng(seed) {
    let h = 1779033703 ^ seed.length;
    for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function pickFrom(rand, list) { return list[Math.floor(rand() * list.length)]; }
return { KEY_RE, ACH_RE, DAY_RE, COSMETIC_RE, isObj, clampInt, hasOwn, dayKey, utcDay, dayNum, daysBetween, addDays, weekKey, isWeekend, seededRng, pickFrom };
    })();

    // ── packages/domain/player.mjs ──
    __m.player = (function () {
/* NEXUS ARCADE · packages/domain/player.mjs
   Agregado Player: nombre, contraseña, código de recuperación, suspensión y mantenimiento. */
const { DomainError } = __m.errors;
const { isObj } = __m.util;

const NAME_RE = /^[A-Za-z0-9_-]{3,16}$/;
const RESERVED = ['admin', 'root', 'nexus', 'system', 'invitado', 'guest', 'null', 'undefined'];
const PASSWORD_MIN = 6;
const PASSWORD_MAX = 64;
const DEFAULT_COLOR = '#6c5ce7';

/** Motivo por el que un nombre no vale, o '' si vale. */
function nameProblem(name) {
    if (typeof name !== 'string' || !NAME_RE.test(name)) return 'El usuario debe tener 3–16 caracteres: letras, números, guion o guion bajo.';
    if (RESERVED.includes(name.toLowerCase())) return 'Ese nombre está reservado.';
    return '';
}
function validateName(name) { const p = nameProblem(name); if (p) throw new DomainError('bad_name', p, 400); }

/** Motivo por el que una contraseña no vale, o ''. */
function passwordProblem(pw) {
    return typeof pw !== 'string' || pw.length < PASSWORD_MIN || pw.length > PASSWORD_MAX ? `La contraseña debe tener entre ${PASSWORD_MIN} y ${PASSWORD_MAX} caracteres.` : '';
}
function validatePassword(pw) { const p = passwordProblem(pw); if (p) throw new DomainError('bad_password', p, 400); }

/** Color de perfil válido (#rrggbb en minúsculas) o el de serie. */
// ── Avatar ──
// La lista de iconos vive en la base de datos (avatars/catalog.json); aquí sólo lo que no depende de ella.
/** Icono por defecto mientras la base de datos no tiene catálogo de iconos. */
const AVATAR_DEFAULT = 'nx-nexo';
/** Avatares de la versión con emojis → id equivalente (cuentas antiguas y clientes viejos). Tabla histórica: no cambia. */
const LEGACY_AVATARS = {
    '🎮': 'nx-gamepad', '🕹': 'ar-joystick', '👾': 'ar-invader', '🤖': 'ar-robot', '🦊': 'fa-fox',
    '🐱': 'mi-detective', '🐼': 'fa-panda', '🦁': 'es-lion', '🐸': 'fa-frog', '🐙': 'mi-octopus',
    '🦄': 'fa-unicorn', '🐲': 'es-dragon', '🚀': 'ar-rocket', '⚡': 'nx-bolt', '🔥': 'fa-phoenix',
    '💎': 'nx-gem', '🎯': 'me-archer', '🧠': 'me-brain', '👑': 'nx-crown', '🌟': 'nx-star'
};
/** Id equivalente a un emoji antiguo (sin selector de variante ni tono de piel) o null. */
function legacyAvatar(v) { return typeof v === 'string' ? LEGACY_AVATARS[v.replace(/[\uFE0F\u{1F3FB}-\u{1F3FF}]/gu, '')] || null : null; }

function cleanColor(color) { return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color.toLowerCase() : DEFAULT_COLOR; }

// ── Códigos de recuperación ──
// Sin 0/O/1/I para que no se confundan al copiarlos. 16 caracteres ≈ 80 bits; el temporal del panel, 8.
const RC_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RESET_TTL = 24 * 3600 * 1000;
/** Código XXXX-XXXX-… de `len` caracteres. bytes(n) → n números aleatorios en [0, 255] (puerto RandomSource). */
function recoveryCode(len, bytes) {
    return Array.from(bytes(len), (x) => RC_ALPHA[x & 31]).join('').match(/.{4}/g).join('-');
}
/** Lo que se compara: mayúsculas, sin guiones ni espacios. */
function normCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 32); }

// ── Suspensión y mantenimiento ──
/** La suspensión si sigue vigente a esa hora; si no, null. */
function activeSuspension(s, now) { return isObj(s) && (!s.until || s.until > now) ? s : null; }
function suspensionMessage(s) {
    return `Tu cuenta está suspendida${s.until ? ' hasta el ' + new Date(s.until).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' }) : ''}${s.reason ? ': ' + s.reason : '.'}`;
}
/** Lo que el jugador puede ver del mantenimiento. */
function publicMaintenance(m) { m = isObj(m) ? m : {}; return { on: !!m.on, message: m.message || '', since: m.since || 0 }; }
return { NAME_RE, RESERVED, PASSWORD_MIN, PASSWORD_MAX, DEFAULT_COLOR, nameProblem, validateName, passwordProblem, validatePassword, AVATAR_DEFAULT, LEGACY_AVATARS, legacyAvatar, cleanColor, RC_ALPHA, RESET_TTL, recoveryCode, normCode, activeSuspension, suspensionMessage, publicMaintenance };
    })();

    // ── packages/domain/progress.mjs ──
    __m.progress = (function () {
/* NEXUS ARCADE · packages/domain/progress.mjs
   Agregado Progress: XP y niveles, rangos, estadísticas por juego y modo, historial y racha de días.
   Funciones puras sobre los datos del jugador (las llama la web hoy y el servidor en la fase 4). */
const { daysBetween } = __m.util;

const XP_BASE = 100;
const XP_SCALING = 1.12;     // cada nivel exige un 12 % más que el anterior…
const XP_CAP = 1500;         // …hasta un máximo de 1.500 XP por nivel
const HISTORY_MAX = 100;
const RANKS = [
    { min: 1, name: 'Novato', icon: '🌱' },
    { min: 5, name: 'Aprendiz', icon: '🎯' },
    { min: 10, name: 'Jugador', icon: '🎮' },
    { min: 15, name: 'Experto', icon: '⚔️' },
    { min: 20, name: 'Maestro', icon: '💎' },
    { min: 30, name: 'Leyenda', icon: '👑' }
];

/** XP que hace falta para pasar del nivel `level` al siguiente. */
function xpForLevel(level) { return Math.min(XP_CAP, Math.floor(XP_BASE * Math.pow(XP_SCALING, Math.max(0, level - 1)))); }

/** Nivel y XP dentro del nivel a partir de la XP total. */
function levelFromTotal(total) {
    let level = 1, rest = Math.max(0, total | 0);
    while (rest >= xpForLevel(level) && level < 999) { rest -= xpForLevel(level); level++; }
    return { level, xp: rest };
}

function rankFor(level) { let rank = RANKS[0]; for (const r of RANKS) if (level >= r.min) rank = r; return rank; }

/** Suma XP a { level, xp, total } (lo modifica). → { levelsGained, newLevel } */
function addXp(x, amount) {
    if (!(amount > 0)) return { levelsGained: 0, newLevel: x.level };
    x.xp += amount; x.total += amount;
    let gained = 0;
    while (x.xp >= xpForLevel(x.level)) { x.xp -= xpForLevel(x.level); x.level++; gained++; }
    return { levelsGained: gained, newLevel: x.level };
}

/** XP base de una partida: la que da el juego o, si no, la puntuación / 10. */
function baseXp(p) { return p.xp !== undefined ? p.xp : Math.round((p.score || 0) / 10); }

function newGameStats() { return { played: 0, wins: 0, losses: 0, streak: 0, bestStreak: 0, bestScore: 0, bestTime: null, totalScore: 0, totalTime: 0, byMode: {}, extra: {} }; }
function newModeStats() { return { played: 0, wins: 0, bestScore: 0, bestTime: null, streak: 0, bestStreak: 0 }; }

/**
 * Aplica el final de una partida a las estadísticas del juego (gs) y del modo (ms). Las modifica.
 * r = { won, endless, score, time } con score y time ya redondeados y ≥ 0.
 * → { score: récord de puntuación, time: récord de tiempo } (la primera victoria no cuenta como récord)
 */
function applyGame(gs, ms, r) {
    const records = { score: false, time: false };
    const prevBestScore = ms.bestScore, prevBestTime = ms.bestTime;
    gs.played++; ms.played++;
    gs.totalScore += r.score; gs.totalTime += r.time;
    if (r.endless) {
        // Juegos infinitos: no hay victoria ni derrota; cada partida puede batir el récord de puntuación
        if (r.score > gs.bestScore) gs.bestScore = r.score;
        if (r.score > ms.bestScore) ms.bestScore = r.score;
        records.score = prevBestScore > 0 && r.score > prevBestScore;
    } else if (r.won) {
        gs.wins++; ms.wins++;
        gs.streak++; gs.bestStreak = Math.max(gs.bestStreak, gs.streak);
        ms.streak = (ms.streak || 0) + 1; ms.bestStreak = Math.max(ms.bestStreak || 0, ms.streak);
        if (r.score > gs.bestScore) gs.bestScore = r.score;
        if (gs.bestTime === null || r.time < gs.bestTime) gs.bestTime = r.time;
        if (r.score > ms.bestScore) ms.bestScore = r.score;
        if (ms.bestTime === null || r.time < ms.bestTime) ms.bestTime = r.time;
        records.score = prevBestScore > 0 && r.score > prevBestScore;
        records.time = prevBestTime !== null && r.time < prevBestTime;
    } else {
        gs.losses++;
        gs.streak = 0; ms.streak = 0;
    }
    return records;
}

/** Añade una entrada al principio del historial (máximo HISTORY_MAX). */
function pushHistory(history, entry) {
    history.unshift(entry);
    if (history.length > HISTORY_MAX) history.length = HISTORY_MAX;
}

/** Tiempo jugado y racha de días (meta se modifica). today = clave AAAA-MM-DD del jugador. */
function applyDay(meta, today, time) {
    meta.playTime += time;
    if (meta.lastDay === today) return;
    const gap = meta.lastDay ? daysBetween(meta.lastDay, today) : null;
    meta.dayStreak = gap === 1 ? meta.dayStreak + 1 : 1;
    meta.bestDayStreak = Math.max(meta.bestDayStreak, meta.dayStreak);
    meta.daysPlayed++;
    meta.lastDay = today;
}

/** Totales de todas las estadísticas. */
function totals(stats) {
    const t = { played: 0, wins: 0, losses: 0, score: 0, time: 0 };
    for (const gs of Object.values(stats || {})) { t.played += gs.played; t.wins += gs.wins; t.losses += gs.losses; t.score += gs.totalScore; t.time += gs.totalTime; }
    return t;
}

const fillDefaults = (o, base) => { for (const [k, v] of Object.entries(base)) if (o[k] === undefined || o[k] === null && v !== null) o[k] = typeof v === 'object' && v !== null ? JSON.parse(JSON.stringify(v)) : v; return o; };

/**
 * Caso «terminar partida» sobre los datos del jugador (los modifica): estadísticas del juego y del modo, historial,
 * tiempo jugado y racha de días, y XP. Lo usan el servidor (la verdad) y la web (respuesta inmediata en pantalla).
 * r = { game, mode, won, endless, score, time, xp, at, today, extra? }   (ya validado: ver results.mjs)
 * → { records: { score, time }, xp, levelBefore, newLevel }
 */
function finishGame(data, r) {
    const stats = data.stats = data.stats && typeof data.stats === 'object' ? data.stats : {};
    const gs = stats[r.game] = fillDefaults(stats[r.game] && typeof stats[r.game] === 'object' ? stats[r.game] : {}, newGameStats());
    if (!gs.byMode || typeof gs.byMode !== 'object') gs.byMode = {};
    const ms = gs.byMode[r.mode] = fillDefaults(gs.byMode[r.mode] && typeof gs.byMode[r.mode] === 'object' ? gs.byMode[r.mode] : {}, newModeStats());
    const records = applyGame(gs, ms, { won: !!r.won, endless: !!r.endless, score: r.score, time: r.time });
    if (r.extra && typeof r.extra === 'object') gs.extra = r.extra;
    if (!Array.isArray(data.history)) data.history = [];
    pushHistory(data.history, { game: r.game, mode: r.mode, won: !!r.won, score: r.score, time: r.time, at: r.at, xp: r.xp });
    data.meta = fillDefaults(data.meta && typeof data.meta === 'object' ? data.meta : {}, { playTime: 0, daysPlayed: 0, dayStreak: 0, bestDayStreak: 0, lastDay: null });
    applyDay(data.meta, r.today, r.time);
    data.xp = fillDefaults(data.xp && typeof data.xp === 'object' ? data.xp : {}, { level: 1, xp: 0, total: 0 });
    const levelBefore = data.xp.level;
    addXp(data.xp, r.xp);
    return { records, xp: r.xp, levelBefore, newLevel: data.xp.level };
}
return { XP_BASE, XP_SCALING, XP_CAP, HISTORY_MAX, RANKS, xpForLevel, levelFromTotal, rankFor, addXp, baseXp, newGameStats, newModeStats, applyGame, pushHistory, applyDay, totals, finishGame };
    })();

    // ── packages/domain/missions.mjs ──
    __m.missions = (function () {
/* NEXUS ARCADE · packages/domain/missions.mjs
   Misiones diarias (3, con hasta 3 cambios al día), la semanal y la meta de comunidad (por etapas: al alcanzar una
   aparece la siguiente): plantillas, sorteo determinista por día y avance con cada partida. Una misión completada
   NO se cobra sola: queda «por reclamar» hasta que el jugador la reclama en Misiones.
   Las colecciones de juegos (Clásicos, Cartas…) llegan como dato: cols = [{ id, name }], colOf(gameId) → id. */
const { seededRng, pickFrom, addDays, daysBetween, dayKey } = __m.util;

const MISSION_ROMBOS = { easy: 20, medium: 40, hard: 70, weekly: 250 };
const TIER_LABEL = { easy: 'Fácil', medium: 'Media', hard: 'Difícil', weekly: 'Semanal' };
const STREAK_PRIZES = { 3: 60, 7: 200, 30: 1000 };
const SEASON_DAYS = 42;              // periodo de la meta de comunidad
const SEASON_EPOCH = '2026-11-02';   // lunes en que empieza la temporada 1
const COMMUNITY_GOAL = 2000;         // primera meta de la temporada (partidas entre todos)
const REROLLS_PER_DAY = 3;          // cambios de misión diaria al día
/** Metas de comunidad de cada temporada, en orden: al alcanzar una aparece la siguiente. */
const COMMUNITY_GOALS = [
    { goal: 2000, rombos: 300, items: ['bn-comunidad'] },
    { goal: 5000, rombos: 400, items: [] },
    { goal: 10000, rombos: 600, items: [] },
    { goal: 20000, rombos: 900, items: [] },
    { goal: 40000, rombos: 1300, items: [] },
    { goal: 80000, rombos: 2000, items: [] }
];
/**
 * Etapa de la meta de comunidad con `total` partidas entre todos esta temporada.
 * → { stage (1…), goal, from (meta anterior), reached: [etapas alcanzadas], last (todas alcanzadas) }
 */
function communityStage(total) {
    const reached = [];
    COMMUNITY_GOALS.forEach((g, i) => { if (total >= g.goal) reached.push(i + 1); });
    const next = COMMUNITY_GOALS.findIndex((g) => total < g.goal);
    const i = next < 0 ? COMMUNITY_GOALS.length - 1 : next;
    return { stage: i + 1, goal: COMMUNITY_GOALS[i].goal, from: i ? COMMUNITY_GOALS[i - 1].goal : 0, reached, last: next < 0 };
}

function isDailyMode(e) { return /diari|daily|phrase|frase/.test(e.mode || ''); }
function distinct(e, m) { m.seen = m.seen || []; if (m.seen.includes(e.game)) return 0; m.seen.push(e.game); return 1; }

/** Plantillas: { tier, id, text, n, inc(evento, misión) → +n | 'reset' }. El orden importa (sorteo determinista). */
function templates(cols, colOf) {
    const T = [];
    const add = (tier, id, text, n, inc) => T.push({ tier, id, text, n, inc });
    add('easy', 'e_play3', 'Juega 3 partidas', 3, () => 1);
    add('easy', 'e_win1', 'Gana 1 partida', 1, (e) => (e.won ? 1 : 0));
    add('easy', 'e_daily1', 'Juega un reto diario', 1, (e) => (isDailyMode(e) ? 1 : 0));
    for (const c of cols) add('easy', 'e_col_' + c.id, `Juega 2 partidas de ${c.name}`, 2, (e) => (colOf(e.game) === c.id ? 1 : 0));
    add('medium', 'm_win3', 'Gana 3 partidas', 3, (e) => (e.won ? 1 : 0));
    add('medium', 'm_distinct3', 'Juega a 3 juegos distintos', 3, (e, m) => distinct(e, m));
    add('medium', 'm_daily2', 'Completa 2 retos diarios', 2, (e) => (isDailyMode(e) && (e.won || e.endless) ? 1 : 0));
    for (const c of cols) add('medium', 'm_colwin_' + c.id, `Gana 2 partidas de ${c.name}`, 2, (e) => (e.won && colOf(e.game) === c.id ? 1 : 0));
    add('hard', 'h_win5', 'Gana 5 partidas', 5, (e) => (e.won ? 1 : 0));
    add('hard', 'h_streak3', 'Gana 3 partidas seguidas', 3, (e) => (e.won ? 1 : e.endless ? 0 : 'reset'));
    add('hard', 'h_distinct5', 'Juega a 5 juegos distintos', 5, (e, m) => distinct(e, m));
    add('hard', 'h_record1', 'Bate uno de tus récords', 1, (e) => (e.record ? 1 : 0));
    add('hard', 'h_daily3', 'Completa 3 retos diarios', 3, (e) => (isDailyMode(e) && (e.won || e.endless) ? 1 : 0));
    add('weekly', 'w_distinct6', 'Juega a 6 juegos distintos esta semana', 6, (e, m) => distinct(e, m));
    add('weekly', 'w_win15', 'Gana 15 partidas esta semana', 15, (e) => (e.won ? 1 : 0));
    add('weekly', 'w_play30', 'Juega 30 partidas esta semana', 30, () => 1);
    add('weekly', 'w_daily7', 'Completa 7 retos diarios esta semana', 7, (e) => (isDailyMode(e) && (e.won || e.endless) ? 1 : 0));
    return T;
}

function makeMission(tpl) { return { id: tpl.id, tier: tpl.tier, text: tpl.text, n: tpl.n, prog: 0, done: false, claimed: false, seen: [] }; }
/** Las 3 misiones del día (fácil, media, difícil): las mismas para todos ese día. */
function dailyMissions(day, T) {
    const r = seededRng('missions:' + day);
    return ['easy', 'medium', 'hard'].map((t) => makeMission(pickFrom(r, T.filter((x) => x.tier === t))));
}
function weeklyMission(week, T) { return makeMission(pickFrom(seededRng('weekly:' + week), T.filter((x) => x.tier === 'weekly'))); }
/** Otra misión del mismo nivel para cambiar la `index` del día (o null si no hay alternativa). n: cuántas van hoy. */
function rerollMission(day, index, list, T, n = 0) {
    const cur = list[index];
    const options = T.filter((t) => t.tier === cur.tier && !list.some((m) => m.id === t.id));
    return options.length ? makeMission(pickFrom(seededRng('reroll:' + day + ':' + index + (n ? ':' + n : '')), options)) : null;
}
/** Avanza una misión con una partida. → true si se acaba de completar. */
function progressMission(m, e, T) {
    if (m.done) return false;
    const tpl = T.find((t) => t.id === m.id); if (!tpl) return false;
    const v = tpl.inc(e, m);
    if (v === 'reset') m.prog = 0; else m.prog = Math.min(m.n, m.prog + (v | 0));
    if (m.prog >= m.n) { m.done = true; return true; }
    return false;
}
/**
 * Cierra el día en la racha de misiones (todas hechas hoy). La racha perdona un día por semana.
 * st = { count, best, last, freezeWeek } (se modifica). → la cuenta nueva o null si no cambia.
 */
function streakAfterAllDone(st, list, today, week) {
    if (!list.length || !list.every((m) => m.done) || st.last === today) return null;
    const gap = st.last ? daysBetween(st.last, today) : 0;
    st.count = gap === 1 || (gap === 2 && st.freezeWeek === week) ? st.count + 1 : 1;
    st.last = today; st.best = Math.max(st.best, st.count);
    return st.count;
}
/** Al cambiar de día: corta la racha si se saltó más de un día (o gasta el perdón de la semana). */
function streakOnNewDay(st, today, week) {
    if (!st.last || st.last === today) return;
    const gap = daysBetween(st.last, today);
    if (gap === 2 && st.freezeWeek !== week) st.freezeWeek = week;
    else if (gap > 1) st.count = 0;
}

/** Periodo de la meta de comunidad que contiene el instante t. */
function seasonOf(t) {
    const days = daysBetween(SEASON_EPOCH, dayKey(t));
    const id = Math.max(1, Math.floor(Math.max(0, days) / SEASON_DAYS) + 1);
    const start = addDays(SEASON_EPOCH, (id - 1) * SEASON_DAYS);
    return { id, start, end: addDays(start, SEASON_DAYS - 1), daysLeft: Math.max(0, SEASON_DAYS - (days - (id - 1) * SEASON_DAYS)) };
}
return { MISSION_ROMBOS, TIER_LABEL, STREAK_PRIZES, SEASON_DAYS, SEASON_EPOCH, COMMUNITY_GOAL, REROLLS_PER_DAY, COMMUNITY_GOALS, communityStage, isDailyMode, templates, makeMission, dailyMissions, weeklyMission, rerollMission, progressMission, streakAfterAllDone, streakOnNewDay, seasonOf };
    })();

    // ── packages/domain/economy.mjs ──
    __m.economy = (function () {
/* NEXUS ARCADE · packages/domain/economy.mjs
   Agregados Wallet y Collection: Rombos, cosméticos propios y equipados, ruletas y control de lo que manda el cliente.
   El catálogo llega por parámetro (puerto de lectura), nunca como estado global:
     catalog = { info(id) → [tipo, precio] | null, retired: { id: sustituto | Rombos }, earn: Set (se ganan jugando),
                 achItems?: Set (premios de los logros que tiene el jugador: gratis),
                 nosale: Set (no se venden), roulette: [ids de la ruleta de títulos antigua], prizes: Set (premios de ruletas),
                 packs: Map (id → { items }: paquetes de la tienda) } */
const { DomainError } = __m.errors;
const { isObj, clampInt, utcDay, dayNum, isWeekend, KEY_RE, COSMETIC_RE } = __m.util;

const DAILY_ROMBOS = 3000;     // Rombos máximos por día jugando (el servidor admite el doble: fines de semana ×2)
const LOG_MAX = 30;
const AUDIT_MAX = 60;
const LEGACY_RID = 'titulos-2026-12';
const RID_RE = /^[a-z0-9-]{2,40}$/;
/** Cosméticos por subir de nivel. */
const RANK_REWARDS = { 5: ['fr-silver'], 10: ['bn-arcade'], 15: ['fr-gold'], 20: ['av:rw-crown-neon'], 25: ['nx-cupula-espacio'], 30: ['av:rw-legend'] };

/** Rombos que se suman de verdad: ×2 en fin de semana si `double`, y nunca más del tope del día. */
function earnAmount(n, { double = false, at, earnedToday = 0 } = {}) {
    if (!(n > 0)) return 0;
    if (double && isWeekend(at)) n *= 2;
    return Math.max(0, Math.min(n, DAILY_ROMBOS - earnedToday));
}
/** Se puede comprar con Rombos. */
function forSale(it) { return !!(it && it.price && !it.exclusive && it.shop !== false); }

const pushLog = (r, entry) => { r.log = [entry].concat(Array.isArray(r.log) ? r.log : []).slice(0, LOG_MAX); };
/** Deja la cartera coherente: ganado y gastado enteros, saldo = ganado − gastado. */
function normalizeWallet(rw) {
    rw.earned = clampInt(rw.earned, 1e9); rw.rombos = clampInt(rw.rombos, 1e9);
    rw.spent = rw.spent !== undefined ? clampInt(rw.spent, 1e9) : Math.max(0, rw.earned - rw.rombos);
    rw.rombos = Math.max(0, rw.earned - rw.spent);
}
function normalizeCollection(rw) {
    const c = rw.cosmetics = isObj(rw.cosmetics) ? rw.cosmetics : { owned: [], equipped: {} };
    c.owned = Array.isArray(c.owned) ? c.owned : []; c.equipped = isObj(c.equipped) ? c.equipped : {};
    c.acquired = isObj(c.acquired) ? c.acquired : {}; c.revoked = Array.isArray(c.revoked) ? c.revoked : [];
    return c;
}

// ── Paquetes de cosméticos (shop/packs.json) ──
// Varios cosméticos juntos con descuento: un 5 % por cada cosmético del paquete (4 cosméticos → 20 %), hasta 10.
// Cada paquete puede tener un tiempo en la tienda (startsAt / endsAt) y sale oculto hasta que el jugador lo
// revela: al revelarlo gana PACK_REVEAL Rombos (una vez por paquete y cuenta, fuera del tope diario).
const PACK_MIN = 2;
const PACK_MAX = 10;
const PACK_OFF = 5;
const PACK_REVEAL = 25;
/** Margen del servidor con las fechas de un paquete (relojes y guardados que llegan un poco tarde). */
const PACK_EARLY = 10 * 60000;
const PACK_LATE = 30 * 60000;
/** ¿Está el paquete en la tienda en el instante t? grace: margen (ms) a ambos lados (el servidor usa los suyos). */
function packOpen(pack, t, { early = 0, late = 0 } = {}) {
    const s = clampInt(pack && pack.startsAt, 1e13), e = clampInt(pack && pack.endsAt, 1e13);
    return (!s || t >= s - early) && (!e || t < e + late);
}
/** Paquetes ya revelados por una cuenta: [ids]. */
function packsSeenOf(rw) {
    const out = [];
    for (const id of Array.isArray(rw && rw.packsSeen) ? rw.packsSeen.slice(-200) : []) if (typeof id === 'string' && RID_RE.test(id) && !out.includes(id)) out.push(id);
    return out;
}
/** Descuento (en %) de un paquete de n cosméticos. */
const packDiscount = (n) => Math.min(PACK_MAX, Math.max(0, n | 0)) * PACK_OFF;
/**
 * Precio de un paquete. priceOf(id) → Rombos del cosmético · owns(id) → si ya lo tiene.
 * → { off (%), total (suma sin descuento), price (con descuento), pay (lo que paga por lo que le falta), missing: [ids] }
 * Quien ya tiene alguno paga sólo los que le faltan, con el mismo descuento del paquete.
 */
function packQuote(pack, priceOf, owns = () => false) {
    const ids = Array.isArray(pack && pack.items) ? pack.items : [], off = packDiscount(ids.length), k = (100 - off) / 100;
    let total = 0, rest = 0;
    const missing = [];
    for (const id of ids) {
        const p = Math.max(0, Math.floor(+priceOf(id) || 0));
        total += p;
        if (!owns(id)) { rest += p; missing.push(id); }
    }
    return { off, total, price: Math.round(total * k), pay: Math.round(rest * k), missing };
}
/** Paquetes comprados por una cuenta: [{ id, at }]. */
function packsOf(rw) {
    const out = [], seen = new Set();
    for (const x of Array.isArray(rw && rw.packs) ? rw.packs.slice(-200) : []) {
        const id = isObj(x) ? x.id : x;
        if (typeof id !== 'string' || !RID_RE.test(id) || seen.has(id)) continue;
        seen.add(id); out.push({ id, at: clampInt(isObj(x) ? x.at : 0, 1e13) });
    }
    return out;
}

// ── Ruletas ──
function rouletteOf(v) { return isObj(v) && typeof v.id === 'string' && COSMETIC_RE.test(v.id) ? { at: clampInt(v.at, 1e13), id: v.id } : null; }
/** Giros de una cuenta ({ id: { n, got, at } }), con el de la ruleta de títulos antigua. */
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
/** ¿Está abierta la ruleta a esa hora? */
function rouletteOpen(ro, now) { return (!ro.startsAt || now >= ro.startsAt) && (!ro.endsAt || now < ro.endsAt); }
/**
 * Un giro. Cobra, sortea entre los premios que aún no tienes (por peso), lo da y lo apunta. Modifica rw.
 * { now, rand: () → [0,1), exists(id) → bool }   → { id }
 */
function spinRoulette(rw, ro, { now, rand, exists }) {
    if (ro.startsAt && now < ro.startsAt) throw new DomainError('roulette_not_started', 'Esta ruleta aún no ha empezado.', 409);
    if (ro.endsAt && now >= ro.endsAt) throw new DomainError('roulette_ended', 'Esta ruleta ya ha terminado.', 409);
    normalizeWallet(rw);
    const c = normalizeCollection(rw);
    const spins = rw.roulettes = rouletteSpins(rw);
    const st = spins[ro.id] || { n: 0, got: [], at: 0 };
    if (st.n >= ro.spins) throw new DomainError('roulette_used', ro.spins === 1 ? 'Ya has girado esta ruleta.' : `Ya has usado tus ${ro.spins} giros de esta ruleta.`, 409);
    const pool = ro.items.filter((x) => exists(x.id) && !c.owned.includes(x.id));
    if (!pool.length) throw new DomainError('roulette_complete', 'Ya tienes todos los premios de esta ruleta.', 409);
    if (ro.cost > rw.rombos) throw new DomainError('not_enough_rombos', `Te faltan ${ro.cost - rw.rombos} Rombos para girar.`, 400);
    const total = pool.reduce((n, x) => n + x.weight, 0);
    let t = rand() * total, pick = pool[pool.length - 1];
    for (const x of pool) { if (t < x.weight) { pick = x; break; } t -= x.weight; }
    if (ro.cost) { rw.spent += ro.cost; rw.rombos = rw.earned - rw.spent; pushLog(rw, { at: now, n: -ro.cost, why: `Ruleta: ${ro.name}`.slice(0, 60) }); }
    c.owned.push(pick.id);
    c.acquired[pick.id] = { at: now, via: 'roulette' };
    c.revoked = c.revoked.filter((x) => x !== pick.id);
    if (isObj(c.via)) delete c.via[pick.id];
    spins[ro.id] = { n: st.n + 1, got: st.got.concat(pick.id).slice(-100), at: now };
    return { id: pick.id };
}

/** Quita un cosmético eliminado del catálogo y devuelve su precio (lo decide un administrador). Modifica r. */
function removeCosmetic(r, it, by, now) {
    normalizeWallet(r);
    const c = r.cosmetics = isObj(r.cosmetics) ? r.cosmetics : { owned: [], equipped: {} };
    c.owned = (Array.isArray(c.owned) ? c.owned : []).filter((x) => x !== it.id);
    c.equipped = isObj(c.equipped) ? c.equipped : {};
    for (const k of Object.keys(c.equipped)) if (c.equipped[k] === it.id) c.equipped[k] = '';
    if (isObj(c.acquired)) delete c.acquired[it.id];
    if (isObj(c.via)) delete c.via[it.id];
    if (Array.isArray(c.revoked)) c.revoked = c.revoked.filter((x) => x !== it.id);
    const price = it.price || 0;
    if (price) { r.earned += price; r.rombos = r.earned - r.spent; pushLog(r, { at: now, n: price, why: `Reembolso: ${it.name}`.slice(0, 60) }); }
    r.audit = [{ at: now, by, what: `cosmético eliminado ${it.id}${price ? ` · +${price} Rombos` : ''}` }].concat(Array.isArray(r.audit) ? r.audit : []).slice(0, AUDIT_MAX);
}

/**
 * Compara lo que manda el cliente (next) con lo guardado (prev) y deja sólo lo que se puede justificar:
 *   · Rombos: lo ganado y lo gastado nunca bajan; lo ganado sube como mucho el doble del tope diario por día (UTC)
 *     más los reembolsos de cosméticos retirados; el saldo es siempre ganado − gastado.
 *   · Cosméticos: sólo ids del catálogo; los de pago nuevos tienen que estar pagados (lo gastado sube al menos su
 *     precio) salvo que también sean premios; lo retirado por un administrador sólo vuelve comprándolo;
 *     nunca se pierden cosméticos (se une con lo guardado); lo equipado tiene que ser propio y del tipo correcto.
 *   · Racha de Nexito: la racha y los días cuidados suben como mucho un día por cada día que avanza «último día»,
 *     que no puede estar en el futuro.
 * { now, catalog } → { rewards, notes } (notes = correcciones hechas, que se apuntan en el registro de control)
 * (Se retira en la fase 4, cuando el cliente deje de mandar su estado.)
 */
function controlRewards(prev, next, { now, catalog }) {
    const notes = [], today = utcDay(now);
    const info = (id) => catalog.info(id);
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
        const to = catalog.retired[id];
        if (typeof to === 'number') refund += to; else if (typeof to === 'string') converted.push(to);
    }

    // ── Paquetes revelados: PACK_REVEAL Rombos por cada uno nuevo que esté en la tienda (fuera del tope diario) ──
    // (los que el servidor no conoce se apuntan sin Rombos y al final, para que nunca echen de la lista a los de verdad)
    const defs = catalog.packs instanceof Map ? catalog.packs : new Map();
    const seen = packsSeenOf(p);
    let bonus = 0;
    for (const id of packsSeenOf(n)) {
        if (seen.includes(id)) continue;
        seen.push(id);
        const def = defs.get(id);
        if (def && !fresh && packOpen(def, now, { early: PACK_EARLY, late: PACK_LATE })) bonus += PACK_REVEAL;
    }
    out.packsSeen = seen.filter((id) => defs.has(id)).slice(-150).concat(seen.filter((id) => !defs.has(id)).slice(-20));

    // ── Logros nuevos: sus Rombos (los de su rareza o los que fijó el panel, ×2 en fin de semana) no cuentan para el tope ──
    // achPaid: logros cuyos Rombos ya se admitieron. La primera vez se apunta lo que ya tenía sin dar margen.
    if (catalog.achieved && catalog.achRombos) {
        const ids = Object.keys(catalog.achieved).filter((id) => typeof id === 'string').slice(0, 3000);
        if (!Array.isArray(p.achPaid)) out.achPaid = ids;
        else {
            const paidSet = new Set(p.achPaid.filter((x) => typeof x === 'string'));
            for (const id of ids) if (!paidSet.has(id)) { paidSet.add(id); if (!fresh) bonus += 2 * (catalog.achRombos(id) | 0); }
            out.achPaid = [...paidSet].slice(-3000);
        }
    } else if (Array.isArray(p.achPaid)) out.achPaid = p.achPaid;

    // ── Rombos ──
    const pEarned = clampInt(p.earned, 1e9), pRombos = clampInt(p.rombos, 1e9);
    const pSpent = p.spent !== undefined ? clampInt(p.spent, 1e9) : Math.max(0, pEarned - pRombos);
    const nEarned = clampInt(n.earned, 1e9);
    let nSpent = n.spent !== undefined ? clampInt(n.spent, 1e9) : Math.max(0, nEarned - clampInt(n.rombos, 1e9));
    const srv = isObj(p.srv) && p.srv.day === today ? { day: today, earned: clampInt(p.srv.earned, 1e9) } : { day: today, earned: 0 };
    let earned, spent;
    if (fresh) { earned = nEarned; spent = Math.min(nSpent, nEarned); }
    else {
        let gain = Math.max(0, nEarned - pEarned);
        const extra = refund + bonus;                         // reembolsos, paquetes revelados y logros: no cuentan para el tope
        const allow = Math.max(0, 2 * DAILY_ROMBOS - srv.earned) + extra;
        if (gain > allow) { notes.push(`Rombos ganados recortados: +${gain} → +${allow}`); gain = allow; }
        srv.earned += Math.max(0, gain - extra);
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
    const keep = (id, via) => { if (have.has(id) || !info(id)) return; have.add(id); owned.push(id); if (!acquired[id]) acquired[id] = { at: now, via }; };
    for (const id of prevOwnedRaw) if (catalog.retired[id] === undefined) keep(id, 'migrated');
    for (const id of converted) keep(id, 'migrated');
    let paid = fresh ? Infinity : Math.max(0, spent - pSpent);
    const via = isObj(nc.via) ? nc.via : {};
    // Ruletas: los giros los hace y los apunta el servidor; el cliente no los decide
    out.roulette = rouletteOf(p.roulette);
    out.roulettes = rouletteSpins(p);
    // Paquetes nuevos: se cobran juntos con su descuento (antes que los cosméticos sueltos)
    const packsOut = packsOf(p), bought = new Set(packsOut.map((x) => x.id));
    const claimed = new Set(Array.isArray(nc.owned) ? nc.owned : []);
    for (const pk of packsOf(n).filter((x) => !bought.has(x.id)).slice(0, 5)) {
        const def = defs.get(pk.id);
        if (!def) { notes.push(`Paquete desconocido: ${pk.id}`); continue; }
        if (!fresh && !packOpen(def, now, { early: PACK_EARLY, late: PACK_LATE })) { notes.push(`Paquete fuera de la tienda: ${pk.id}`); continue; }
        const q = packQuote(def, (id) => { const it = info(id); return it ? it[1] : 0; }, (id) => have.has(id));
        if (!q.missing.every((id) => claimed.has(id) && info(id))) { notes.push(`Paquete incompleto: ${pk.id}`); continue; }
        if (paid < q.pay) { notes.push(`Paquete sin pagar: ${pk.id}`); continue; }
        paid -= q.pay;
        for (const id of q.missing) { revoked.delete(id); keep(id, 'pack'); }
        bought.add(pk.id); packsOut.push({ id: pk.id, at: pk.at || now });
    }
    out.packs = packsOut.slice(-200);
    const prizes = catalog.prizes;
    for (const id of Array.isArray(nc.owned) ? nc.owned : []) {
        if (have.has(id) || typeof id !== 'string') continue;
        const it = info(id);
        if (!it) continue;
        if (fresh && !revoked.has(id) && !catalog.roulette.includes(id)) { keep(id, 'migrated'); continue; }
        // Premio de un logro que tiene (configurado en el panel): gratis aunque sea oculto, exclusivo o de ruleta
        if (catalog.achItems && catalog.achItems.has(id) && !revoked.has(id)) { keep(id, 'earned'); continue; }
        // Los premios de ruleta sólo llegan girando (o comprándolos, si además están a la venta)
        const mustPay = revoked.has(id) || via[id] === 'shop' || !catalog.earn.has(id) || prizes.has(id);
        if (!mustPay) { keep(id, 'earned'); continue; }
        if (it[1] > 0 && !catalog.nosale.has(id) && paid >= it[1]) { paid -= it[1]; revoked.delete(id); keep(id, 'shop'); continue; }
        notes.push(prizes.has(id) ? `Premio de ruleta no justificado: ${id}` : `Cosmético sin pagar descartado: ${id}`);
    }
    const eq = {};
    const neq = isObj(nc.equipped) ? nc.equipped : {};
    for (const [k, v] of Object.entries(neq).slice(0, 20)) {
        if (!KEY_RE.test(k)) continue;
        if (v === '') { eq[k] = ''; continue; }
        const it = info(v);
        if (it && have.has(v) && it[0] === k && k !== 'avatar') eq[k] = v;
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
return { DAILY_ROMBOS, LOG_MAX, AUDIT_MAX, LEGACY_RID, RID_RE, RANK_REWARDS, earnAmount, forSale, PACK_MIN, PACK_MAX, PACK_OFF, PACK_REVEAL, PACK_EARLY, PACK_LATE, packOpen, packsSeenOf, packDiscount, packQuote, packsOf, rouletteOf, rouletteSpins, rouletteOpen, spinRoulette, removeCosmetic, controlRewards };
    })();

    // ── packages/domain/achievements.mjs ──
    __m.achievements = (function () {
/* NEXUS ARCADE · packages/domain/achievements.mjs
   Reglas de los logros: rarezas y lo que da cada una, ventanas de evento y el evaluador.
   Las definiciones ({ id, game, rarity, test(ctx), window? … }) las aporta cada juego y la base de datos
   (achievements/catalog.json, desde el panel) las cambia o añade otras: texto, rareza, recompensa (Rombos y
   cosméticos), activado, ventana y, para las nuevas, una regla (achrules.mjs). */

const RARITY = {
    common: { label: 'Común', xp: 25, rombos: 10, points: 10, order: 0 },
    rare: { label: 'Raro', xp: 60, rombos: 25, points: 25, order: 1 },
    epic: { label: 'Épico', xp: 120, rombos: 60, points: 50, order: 2 },
    legendary: { label: 'Legendario', xp: 300, rombos: 150, points: 100, order: 3 }
};
const GRADES = [
    { id: 'bronze', name: 'Bronce', color: '#d08a4b' },
    { id: 'silver', name: 'Plata', color: '#c7d0de' },
    { id: 'gold', name: 'Oro', color: '#FFD43B' },
    { id: 'platinum', name: 'Platino', color: '#7fe3f0' },
    { id: 'nexus', name: 'Nexus', color: '#FFD43B' }
];
const MIN_PLAYERS_FOR_REAL = 20;
const MASTERY_ROMBOS = 500;

/** Lo que da un logro según su rareza. */
function rewardOf(rarity) { return RARITY[rarity] || RARITY.common; }
/** Lo que da un logro concreto: XP y puntos por su rareza; Rombos los suyos (si el panel los fijó) o los de la rareza; cosméticos. */
function rewardFor(def) {
    const R = rewardOf(def && def.rarity);
    const rw = (def && def.reward && typeof def.reward === 'object') ? def.reward : {};
    const rombos = Number.isInteger(rw.rombos) && rw.rombos >= 0 ? rw.rombos : R.rombos;
    const items = Array.isArray(rw.items) ? rw.items.filter((x) => typeof x === 'string') : typeof (def && def.reward) === 'string' ? [def.reward] : [];
    return { xp: R.xp, points: R.points, rombos, items };
}
/**
 * Catálogo de logros que usa el servidor: los del código (catalog.mjs → ACHIEVEMENTS) con los cambios de la base de
 * datos (achievements/catalog.json) y los nuevos. → id → { game, rarity, window?, hidden?, disabled?, reward }
 */
function mergeCatalog(code, db) {
    const out = {};
    for (const [id, a] of Object.entries(code || {})) out[id] = { ...a, reward: { items: a.reward ? [a.reward] : [] } };
    for (const a of Array.isArray(db) ? db : []) {
        if (!a || typeof a.id !== 'string') continue;
        const base = out[a.id] || {};
        out[a.id] = { game: a.game || base.game || 'general', rarity: RARITY[a.rarity] ? a.rarity : base.rarity || 'common',
            ...(a.window ? { window: { from: a.window.from, to: a.window.to } } : {}), ...(a.hidden ? { hidden: true } : {}),
            ...(a.disabled ? { disabled: true } : {}), reward: a.reward || base.reward || { items: [] } };
    }
    return out;
}
/** Rareza «real» según el % de jugadores que lo tienen. */
function tierFromPct(p) { return p >= 50 ? 'common' : p >= 20 ? 'rare' : p >= 5 ? 'epic' : 'legendary'; }

const mmdd = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** ¿Cae el instante dentro de la ventana { from:'MM-DD', to:'MM-DD' }? (las que cruzan el año, como Navidad, también) */
function inWindow(w, at) {
    if (!w) return true;
    const k = mmdd(new Date(at));
    return w.from <= w.to ? (k >= w.from && k <= w.to) : (k >= w.from || k <= w.to);
}
/** Partida de madrugada (antes de las 5, hora local). */
function isNight(at) { return new Date(at).getHours() < 5; }

/** Logro de contador: barra { value, target } y prueba automática. */
function counter(valueFn, target) {
    return { progress: (ctx) => ({ value: Math.min(target, valueFn(ctx)), target }), test: (ctx) => valueFn(ctx) >= target };
}

/**
 * Evalúa los logros pendientes. Tras desbloquear alguno vuelve a pasar (sin evento) por si eso abre otros.
 * defs: definiciones candidatas · has(id) → ya lo tiene · ctxFor(evento|null) → contexto para test()
 * unlock(def) → lo apunta y da sus premios (XP, Rombos…) · at: hora del evento
 * → definiciones desbloqueadas, en orden
 */
function evaluate(defs, { event = null, at, has, ctxFor, unlock, onError = null }) {
    const unlocked = [];
    let evt = event, again = true;
    while (again) {
        again = false;
        const ctx = ctxFor(evt);
        for (const def of defs) {
            if (has(def.id)) continue;
            if (def.window && !inWindow(def.window, evt ? evt.at : at)) continue;
            let ok = false;
            try { ok = !!def.test(ctx); } catch (e) { if (onError) onError(def, e); }
            if (!ok) continue;
            unlock(def);
            unlocked.push(def);
            again = true;
        }
        evt = null;   // en la segunda pasada sólo logros «de estado»
    }
    return unlocked;
}

/** ¿Cae el instante en la ventana del logro con cualquier huso horario razonable (±14 h)? (el servidor no sabe la hora local) */
function inWindowAnyZone(w, at) {
    if (!w) return true;
    return [0, -14, 14, -7, 7].some((h) => inWindow(w, at + h * 3600e3));
}
/**
 * Logros que declara el cliente: sólo valen los del catálogo, no repetidos y (los de evento) dentro de su ventana.
 * → { accepted: [{ id, xp, rombos, points }], rejected: [{ id, why }] }
 */
function claimAchievements(have, ids, { catalog, at, max = 40 }) {
    const accepted = [], rejected = [], seen = new Set();
    for (const id of (Array.isArray(ids) ? ids : []).slice(0, max)) {
        if (typeof id !== 'string' || seen.has(id)) continue;
        seen.add(id);
        const def = catalog[id];
        if (!def) { rejected.push({ id, why: 'no existe' }); continue; }
        if (have[id]) continue;                                    // ya lo tenía: nada que dar
        if (def.disabled) { rejected.push({ id, why: 'desactivado' }); continue; }
        if (def.window && !inWindowAnyZone(def.window, at)) { rejected.push({ id, why: 'fuera de su ventana' }); continue; }
        accepted.push({ id, ...rewardOf(def.rarity) });
    }
    return { accepted, rejected };
}
/** Puntos de logro de un mapa { id: fecha } según el catálogo. */
function pointsOf(have, catalog) {
    let p = 0;
    for (const id of Object.keys(have || {})) if (catalog[id]) p += rewardOf(catalog[id].rarity).points;
    return p;
}
return { RARITY, GRADES, MIN_PLAYERS_FOR_REAL, MASTERY_ROMBOS, rewardOf, rewardFor, mergeCatalog, tierFromPct, inWindow, isNight, counter, evaluate, inWindowAnyZone, claimAchievements, pointsOf };
    })();

    // ── packages/domain/achrules.mjs ──
    __m.achrules = (function () {
/* NEXUS ARCADE · packages/domain/achrules.mjs
   Reglas de los logros que se crean en el panel (base de datos: achievements/catalog.json). Son DATOS, no código:
   la web las convierte en la prueba del logro (compile), el panel las explica en castellano (describe) y el servidor
   sólo comprueba que estén bien formadas (sanitizeRule).

   Dos tipos:
     · match  «en una partida»: juego, modo, resultado y condiciones sobre esa partida; opcionalmente N veces
              { kind:'match', game:'any'|<juego>|'col:<colección>', mode:'any'|<modo>, result:'any'|'win'|'loss',
                conds:[{ f:'score'|'time'|'hour'|'weekday'|'monthday'|'month'|'record'|'extra.<clave>', op, v }], times }
     · total  «acumulado»: una cifra de la cuenta que llega a un objetivo
              { kind:'total', metric, game?, mode?, key?, op:'>='|'<=', target }
   Las de los juegos que vienen del código (logros de siempre) no tienen regla: usan su prueba del código. */

const OPS = { '>=': 'como mínimo', '<=': 'como máximo', '==': 'exactamente', '>': 'más de', '<': 'menos de' };
const MATCH_FIELDS = {
    score: { label: 'Puntuación', unit: 'puntos' },
    time: { label: 'Duración', unit: 's' },
    hour: { label: 'Hora (0-23)', unit: 'h' },
    weekday: { label: 'Día de la semana (0 domingo … 6 sábado)', unit: '' },
    monthday: { label: 'Día del mes', unit: '' },
    month: { label: 'Mes (1-12)', unit: '' },
    record: { label: 'Bate un récord (1 = sí)', unit: '' }
};
/** Cifras acumuladas: need = qué hace falta elegir (game: juego o colección · gameReq: un juego concreto · key: dato del juego). */
const METRICS = {
    played: { label: 'Partidas jugadas', unit: 'partidas', game: true, mode: true },
    wins: { label: 'Victorias', unit: 'victorias', game: true, mode: true },
    bestScore: { label: 'Mejor puntuación', unit: 'puntos', gameReq: true, mode: true },
    bestTime: { label: 'Mejor tiempo', unit: 's', gameReq: true, mode: true, lower: true },
    bestStreak: { label: 'Mejor racha de victorias', unit: 'seguidas', gameReq: true },
    extra: { label: 'Dato del juego (acumulado)', unit: '', gameReq: true, key: true },
    distinctGames: { label: 'Juegos distintos jugados', unit: 'juegos' },
    level: { label: 'Nivel', unit: '' },
    xpTotal: { label: 'XP total', unit: 'XP' },
    playTime: { label: 'Minutos jugados', unit: 'min' },
    daysPlayed: { label: 'Días jugados', unit: 'días' },
    petBest: { label: 'Mejor racha de Nexito', unit: 'días' },
    petDays: { label: 'Días con Nexito', unit: 'días' },
    achievements: { label: 'Logros desbloqueados', unit: 'logros' },
    points: { label: 'Puntos de logro', unit: 'puntos' },
    missions: { label: 'Misiones completadas', unit: 'misiones' },
    missionStreak: { label: 'Mejor racha de misiones diarias', unit: 'días' },
    rombosEarned: { label: 'Rombos ganados en total', unit: 'Rombos' },
    cosmetics: { label: 'Cosméticos conseguidos', unit: 'cosméticos' }
};
const KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
const GAME_RE = /^(?:any|[a-z0-9_-]{1,30}|col:[a-z0-9_-]{1,30})$/;
const num = (v, max = 1e12) => { const n = Number(v); return Number.isFinite(n) ? Math.max(-max, Math.min(max, n)) : 0; };

/** Regla saneada (o null si no sirve). */
function sanitizeRule(r) {
    if (!r || typeof r !== 'object') return null;
    const game = typeof r.game === 'string' && GAME_RE.test(r.game) ? r.game : 'any';
    const mode = typeof r.mode === 'string' && /^(?:any|[a-z0-9_-]{1,30})$/.test(r.mode) ? r.mode : 'any';
    if (r.kind === 'match') {
        const conds = [];
        for (const c of Array.isArray(r.conds) ? r.conds.slice(0, 8) : []) {
            if (!c || typeof c !== 'object' || !OPS[c.op]) continue;
            const f = String(c.f || '');
            if (!MATCH_FIELDS[f] && !(f.startsWith('extra.') && KEY_RE.test(f.slice(6)))) continue;
            conds.push({ f, op: c.op, v: num(c.v) });
        }
        return { kind: 'match', game, mode: game === 'any' || game.startsWith('col:') ? 'any' : mode,
            result: ['win', 'loss'].includes(r.result) ? r.result : 'any', conds, times: Math.max(1, Math.min(100000, Math.floor(num(r.times) || 1))) };
    }
    if (r.kind === 'total') {
        const M = METRICS[r.metric];
        if (!M) return null;
        if (M.gameReq && (game === 'any' || game.startsWith('col:'))) return null;
        const key = M.key ? String(r.key || '') : '';
        if (M.key && !KEY_RE.test(key)) return null;
        const out = { kind: 'total', metric: r.metric, op: M.lower ? '<=' : '>=', target: Math.max(0, num(r.target)) };
        if (M.game || M.gameReq) out.game = game;
        if (M.mode && game !== 'any' && !game.startsWith('col:') && mode !== 'any') out.mode = mode;
        if (M.key) out.key = key;
        if (!(out.target > 0)) return null;
        return out;
    }
    return null;
}

const cmp = (a, op, b) => (op === '>=' ? a >= b : op === '<=' ? a <= b : op === '==' ? a === b : op === '>' ? a > b : op === '<' ? a < b : false);
const gameOk = (rule, g, colOf) => rule.game === 'any' || (rule.game.startsWith('col:') ? colOf(g) === rule.game.slice(4) : rule.game === g);
/** Valor de un campo de la partida. */
function fieldOf(f, e) {
    const d = new Date(e.at || 0);
    if (f === 'score') return +e.score || 0;
    if (f === 'time') return +e.time || 0;
    if (f === 'hour') return d.getHours();
    if (f === 'weekday') return d.getDay();
    if (f === 'monthday') return d.getDate();
    if (f === 'month') return d.getMonth() + 1;
    if (f === 'record') return e.record ? 1 : 0;
    if (f.startsWith('extra.')) { const v = (e.extra || {})[f.slice(6)]; return typeof v === 'boolean' ? (v ? 1 : 0) : +v || 0; }
    return 0;
}
/** ¿Cumple esta partida la regla «en una partida»? h: { colOf(juego) } */
function matches(rule, e, h = {}) {
    if (!rule || rule.kind !== 'match' || !e) return false;
    const colOf = h.colOf || (() => '');
    if (!gameOk(rule, e.game, colOf)) return false;
    if (rule.mode !== 'any' && e.mode !== rule.mode) return false;
    if (rule.result === 'win' && !e.won) return false;
    if (rule.result === 'loss' && (e.won || e.endless)) return false;
    return rule.conds.every((c) => cmp(fieldOf(c.f, e), c.op, c.v));
}

/**
 * Valor actual de una regla «acumulado». data: datos de la cuenta.
 * h: { colOf(juego), games() → ids disponibles, unlocked() → nº de logros, points() → puntos }
 */
function totalValue(rule, data, h = {}) {
    const st = (data && data.stats) || {}, R = (data && data.rewards) || {}, colOf = h.colOf || (() => '');
    const gs = (g) => st[g] || {};
    const sumGames = (pick) => Object.keys(st).filter((g) => gameOk(rule, g, colOf)).reduce((s, g) => s + (pick(gs(g)) || 0), 0);
    const byMode = (g) => (rule.mode ? ((gs(g).byMode || {})[rule.mode] || {}) : gs(g));
    switch (rule.metric) {
        case 'played': return rule.game !== 'any' && rule.mode ? (byMode(rule.game).played || 0) : sumGames((x) => x.played);
        case 'wins': return rule.game !== 'any' && rule.mode ? (byMode(rule.game).wins || 0) : sumGames((x) => x.wins);
        case 'bestScore': return byMode(rule.game).bestScore || 0;
        case 'bestTime': { const t = byMode(rule.game).bestTime; return t === null || t === undefined ? Infinity : t; }
        case 'bestStreak': return gs(rule.game).bestStreak || 0;
        case 'extra': { const v = (gs(rule.game).extra || {})[rule.key]; return typeof v === 'number' ? v : Array.isArray(v) ? v.length : 0; }
        case 'distinctGames': return Object.keys(st).filter((g) => (st[g] || {}).played > 0).length;
        case 'level': return ((data && data.xp) || {}).level || 1;
        case 'xpTotal': return ((data && data.xp) || {}).total || 0;
        case 'playTime': return Math.floor((((data && data.meta) || {}).playTime || 0) / 60);
        case 'daysPlayed': return ((data && data.meta) || {}).daysPlayed || 0;
        case 'petBest': return ((R.pet || {}).streak || {}).best || 0;
        case 'petDays': return (R.pet || {}).caredDays || 0;
        case 'achievements': return h.unlocked ? h.unlocked() : Object.keys((data && data.achievements) || {}).length;
        case 'points': return h.points ? h.points() : R.points || 0;
        case 'missions': return (R.missions || {}).completed || 0;
        case 'missionStreak': return ((R.missions || {}).streak || {}).best || 0;
        case 'rombosEarned': return R.earned || 0;
        case 'cosmetics': return ((R.cosmetics || {}).owned || []).length;
        default: return 0;
    }
}

/**
 * Convierte una regla en lo que usa la web para un logro: { test(ctx), progress(ctx), counted }.
 * ctx = { data, event } · counted: logro «en una partida» de varias veces (lleva la cuenta en rewards.achCount).
 */
function compile(id, rule, h = {}) {
    rule = sanitizeRule(rule);
    if (!rule) return { test: () => false, progress: null, counted: false, rule: null };
    if (rule.kind === 'match') {
        if (rule.times <= 1) return { rule, counted: false, test: (c) => !!c.event && matches(rule, c.event, h), progress: null };
        const count = (c) => (((c.data.rewards || {}).achCount || {})[id] || 0);
        return { rule, counted: true, test: (c) => count(c) >= rule.times, progress: (c) => ({ value: Math.min(rule.times, count(c)), target: rule.times }) };
    }
    const lower = rule.op === '<=';
    return {
        rule, counted: false,
        test: (c) => cmp(totalValue(rule, c.data, h), rule.op, rule.target),
        progress: (c) => {
            const v = totalValue(rule, c.data, h);
            return lower ? { value: v === Infinity ? 0 : v, target: rule.target, lower: true, label: METRICS[rule.metric].label } : { value: Math.min(rule.target, v), target: rule.target };
        }
    };
}

/**
 * Explicación en castellano. names: { game(id), mode(juego, id), col(id), extra(juego, clave) } (opcionales).
 * Ej.: «Gana una partida de Tetris Fusion (modo Sprint) con duración como máximo 150 s · 3 veces».
 */
function describe(rule, names = {}) {
    rule = sanitizeRule(rule);
    if (!rule) return 'Regla incompleta';
    const gname = (g) => (g === 'any' ? 'cualquier juego' : g.startsWith('col:') ? `un juego de ${names.col ? names.col(g.slice(4)) : g.slice(4)}` : names.game ? names.game(g) : g);
    const mname = (g, m) => (names.mode ? names.mode(g, m) : m);
    const fmt = (n) => Number(n).toLocaleString('es-ES');
    if (rule.kind === 'match') {
        const verb = rule.result === 'win' ? 'Gana' : rule.result === 'loss' ? 'Pierde' : 'Juega';
        let s = `${verb} una partida ${rule.game === 'any' ? 'de cualquier juego' : rule.game.startsWith('col:') ? `de ${gname(rule.game).replace(/^un juego de /, '')}` : `de ${gname(rule.game)}`}`;
        if (rule.mode !== 'any') s += ` (modo ${mname(rule.game, rule.mode)})`;
        if (rule.conds.length) s += ' con ' + rule.conds.map((c) => {
            const F = MATCH_FIELDS[c.f];
            const label = F ? F.label.replace(/ \(.*\)$/, '').toLowerCase() : (names.extra ? names.extra(rule.game, c.f.slice(6)) : c.f.slice(6));
            return `${label} ${OPS[c.op]} ${fmt(c.v)}${F && F.unit ? ' ' + F.unit : ''}`;
        }).join(' y ');
        if (rule.times > 1) s += ` · ${fmt(rule.times)} veces`;
        return s;
    }
    const M = METRICS[rule.metric];
    let what = M.label.toLowerCase();
    if (rule.metric === 'extra') what = names.extra ? names.extra(rule.game, rule.key) : rule.key;
    let where = '';
    if (rule.game && rule.game !== 'any') where = ` en ${rule.game.startsWith('col:') ? (names.col ? names.col(rule.game.slice(4)) : rule.game.slice(4)) : gname(rule.game)}`;
    if (rule.mode) where += ` (modo ${mname(rule.game, rule.mode)})`;
    const what1 = what.charAt(0).toUpperCase() + what.slice(1);
    return `${what1}${where}: ${fmt(rule.target)}${M.unit ? ' ' + M.unit : ''} ${M.lower ? 'o menos' : 'o más'}`;
}
return { OPS, MATCH_FIELDS, METRICS, sanitizeRule, matches, totalValue, compile, describe };
    })();

    // ── packages/domain/leaderboard.mjs ──
    __m.leaderboard = (function () {
/* NEXUS ARCADE · packages/domain/leaderboard.mjs
   Proyección Leaderboard: el resumen público de un jugador (lo que ven los demás en rankings y perfiles). */
const { isObj, clampInt, KEY_RE, ACH_RE, COSMETIC_RE } = __m.util;

const PET_STAGES = [[365, 'legend'], [100, 'gold'], [30, 'pro'], [7, 'nexito'], [3, 'baby'], [0, 'egg']];
const bestTime = (t) => (t === null || t === undefined || !Number.isFinite(Number(t)) || Number(t) < 0 ? null : Math.floor(Number(t)));
const modeStats = (m) => ({ played: clampInt(m && m.played, 1e9), wins: clampInt(m && m.wins, 1e9), bestScore: clampInt(m && m.bestScore, 1e9), bestTime: bestTime(m && m.bestTime) });
const cosmetic = (v, re = null) => (typeof v === 'string' && COSMETIC_RE.test(v) && (!re || re.test(v)) ? v : '');

/** Fase de Nexito según los días cuidados. */
function petStage(days) { return PET_STAGES.find(([n]) => days >= n)[1]; }

/**
 * Resumen público. rec = { id, name, avatar, color, data } · avatarId(v) → id de avatar válido.
 */
function summarize(rec, { avatarId = (v) => v } = {}) {
    const d = rec.data, stats = {};
    let played = 0, wins = 0;
    const allStats = isObj(d.stats) ? d.stats : {};
    for (const g of Object.keys(allStats).filter((k) => KEY_RE.test(k) && isObj(allStats[k])).slice(0, 48)) {
        const gs = allStats[g], byMode = {};
        for (const m of Object.keys(isObj(gs.byMode) ? gs.byMode : {}).filter((k) => KEY_RE.test(k)).slice(0, 12)) byMode[m] = modeStats(gs.byMode[m]);
        stats[g] = { ...modeStats(gs), bestStreak: clampInt(gs.bestStreak, 1e9), byMode };
        played += stats[g].played; wins += stats[g].wins;
    }
    const ach = isObj(d.achievements) ? d.achievements : {};
    const rw = isObj(d.rewards) ? d.rewards : {}, eq = isObj(rw.cosmetics) && isObj(rw.cosmetics.equipped) ? rw.cosmetics.equipped : {};
    const season = isObj(rw.season) ? rw.season : {};
    const p = isObj(rw.pet) ? rw.pet : {}, s = isObj(p.streak) ? p.streak : {}, days = clampInt(p.caredDays, 4000);
    return {
        id: rec.id, name: rec.name, avatar: avatarId(rec.avatar), color: rec.color,
        level: d.xp.level, totalXP: d.xp.total, played, wins,
        achievements: Object.keys(ach).length, stats,
        // Para la rareza real, los puntos de logro, el escaparate y la meta de comunidad
        ach: Object.keys(ach).filter((k) => ACH_RE.test(k)).slice(0, 400),
        points: clampInt(rw.points, 1e7),
        showcase: (Array.isArray(rw.showcase) ? rw.showcase : []).filter((x) => typeof x === 'string' && ACH_RE.test(x)).slice(0, 3),
        title: cosmetic(eq.title), frame: cosmetic(eq.frame), banner: cosmetic(eq.banner, /^bn-/),
        season: { id: clampInt(season.id, 9999), played: clampInt(season.played, 1e6) },
        // Nexito: mejor racha, racha actual, fase y sombrero (perfil, ranking de rachas y «visitar»)
        pet: { name: typeof p.name === 'string' ? p.name.slice(0, 16) : 'Nexito', best: clampInt(s.best, 4000), count: clampInt(s.count, 4000),
            days, stage: petStage(days), hat: cosmetic(eq['pet-hat']), glasses: cosmetic(eq['pet-glasses']), wear: cosmetic(eq['pet-scarf']), dome: cosmetic(eq['pet-dome']), hidden: !!p.hidden }
    };
}

// ── Ranking repartido en documentos (base de datos: leaderboard/) ──
// Un único leaderboard.json lo reescribían todos los guardados a la vez. Ahora:
//   leaderboard/profiles/<0-f>.json   { v, players: { id: perfil público sin stats } }   (16 trozos por id)
//   leaderboard/games/<juego>.json    { v, players: { id: estadísticas de ese juego } }
// Un guardado sólo toca su trozo de perfil y los juegos cuyas marcas cambiaron.
const BOARD_DIR = 'leaderboard';
const PROFILES_DIR = `${BOARD_DIR}/profiles`;
const GAMES_DIR = `${BOARD_DIR}/games`;
const LEGACY_BOARD = 'leaderboard.json';

/** Trozo (0-f) del perfil de un jugador: estable para el mismo id. */
function profileShard(id) {
    let h = 2166136261;
    for (const ch of String(id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    return (h & 15).toString(16);
}
/** Resumen → { profile (sin stats), games: { juego: stats } }. */
function splitSummary(summary) {
    const { stats, ...profile } = summary;
    return { profile, games: isObj(stats) ? stats : {} };
}
/**
 * Aplica cambios (Map id → resumen | null para quitarlo) a los documentos del ranking.
 * docs = { profiles: { trozo: { players } }, games: { juego: { players } } } (se modifica) → rutas cambiadas
 */
function applyBoardUpdates(docs, updates, now) {
    const touched = new Set();
    const doc = (kind, key) => (docs[kind][key] = isObj(docs[kind][key]) && isObj(docs[kind][key].players) ? docs[kind][key] : { v: 1, updatedAt: 0, players: {} });
    const set = (kind, key, id, value) => {
        const d = doc(kind, key), before = JSON.stringify(d.players[id] === undefined ? null : d.players[id]);
        if (value === null) delete d.players[id]; else d.players[id] = value;
        if (JSON.stringify(value) !== before) { d.updatedAt = now; touched.add(`${kind === 'profiles' ? PROFILES_DIR : GAMES_DIR}/${key}.json`); }
    };
    for (const [id, summary] of updates) {
        const { profile, games } = summary ? splitSummary(summary) : { profile: null, games: {} };
        set('profiles', profileShard(id), id, profile);
        for (const g of Object.keys(docs.games)) if (!games[g] && docs.games[g].players && docs.games[g].players[id] !== undefined) set('games', g, id, null);
        for (const [g, st] of Object.entries(games)) if (KEY_RE.test(g)) set('games', g, id, st);
    }
    return touched;
}
/** Documentos del ranking a partir del leaderboard.json antiguo (migración). */
function boardFromLegacy(json) {
    const docs = { profiles: {}, games: {} };
    const players = isObj(json) && isObj(json.players) ? json.players : {};
    applyBoardUpdates(docs, new Map(Object.entries(players).filter(([, p]) => isObj(p))), clampInt(json && json.updatedAt, 1e13));
    return docs;
}
/** Une los documentos en { id: resumen } (lo que devolvía leaderboard.json). */
function joinBoard(docs) {
    const players = {};
    for (const d of Object.values(docs.profiles || {})) for (const [id, p] of Object.entries(isObj(d) && isObj(d.players) ? d.players : {})) players[id] = { ...p, stats: {} };
    for (const [g, d] of Object.entries(docs.games || {})) for (const [id, st] of Object.entries(isObj(d) && isObj(d.players) ? d.players : {})) if (players[id]) players[id].stats[g] = st;
    return players;
}
return { PET_STAGES, petStage, summarize, BOARD_DIR, PROFILES_DIR, GAMES_DIR, LEGACY_BOARD, profileShard, splitSummary, applyBoardUpdates, boardFromLegacy, joinBoard };
    })();

    // ── packages/domain/results.mjs ──
    __m.results = (function () {
/* NEXUS ARCADE · packages/domain/results.mjs
   Validación del resultado de una partida (patrón Estrategia: una política por juego, con una general por defecto) y
   política de XP. La usa el caso de uso FinishGame del servidor (fase 4) antes de dar nada por la partida.

   Dos niveles:
     · reglas DURAS (siempre): forma y rangos del resultado, tope de XP por partida, juego existente → se corrige o se rechaza;
     · PLAUSIBILIDAD (modo «sólo registrar» al principio, como propone la auditoría): duración frente al tiempo real que
       pasó desde game.start, puntos por segundo, modos desconocidos… → se anota un aviso (flag) y la partida cuenta.
       Con mode = 'enforce' los avisos de plausibilidad también recortan (tiempo y puntuación). */
const { isObj, clampInt, KEY_RE } = __m.util;

/** Tope duro de XP por partida (la base es la que da el juego o puntuación / 10). */
const XP_MAX_PER_GAME = 5000;
/** A partir de aquí, la XP de una partida se anota como sospechosa. */
const XP_SUSPICIOUS = 1500;
const SCORE_MAX = 1e8;
const TIME_MAX = 24 * 3600;           // s
const TIME_SLACK = 30;                // s de margen sobre el tiempo real (relojes, latencia)

/** Políticas por juego (Estrategia). maxScorePerSec: tope razonable de puntos por segundo jugado. */
const POLICIES = {
    default: { maxScorePerSec: null },
    snake: { maxScorePerSec: 250 },
    tetris: { maxScorePerSec: 2500 },
    pacman: { maxScorePerSec: 1200 },
    minesweeper: { maxScorePerSec: 600 },
    g2048: { maxScorePerSec: 3000 },
    pong: { maxScorePerSec: 200 }
};
const policyFor = (game) => ({ ...POLICIES.default, ...(POLICIES[game] || {}) });

/**
 * Valida y normaliza un resultado.
 * input: { game, mode, result: { won, endless, score, time, xp? }, elapsedMs, games (catálogo), mode: 'log'|'enforce' }
 * → { ok, error?, result: { won, endless, score, time }, xp, flags: [texto] }
 */
function validateResult({ game, mode, result, elapsedMs, games, enforce = false }) {
    const flags = [];
    if (!games || !games[game]) return { ok: false, error: 'unknown_game', flags };
    if (typeof mode !== 'string' || !KEY_RE.test(mode)) return { ok: false, error: 'bad_mode', flags };
    if (!isObj(result)) return { ok: false, error: 'bad_result', flags };
    const known = games[game].modes;
    if (known && !known.includes(mode)) flags.push(`modo desconocido «${mode}»`);

    const r = {
        won: result.won === true, endless: result.endless === true,
        score: clampInt(Number(result.score) || 0, SCORE_MAX),
        time: clampInt(Number(result.time) || 0, TIME_MAX)
    };
    if ((Number(result.score) || 0) > SCORE_MAX) flags.push('puntuación fuera de rango');
    const realSec = Math.max(0, Math.floor((Number(elapsedMs) || 0) / 1000));
    if (r.time > realSec + TIME_SLACK) {
        flags.push(`duración ${r.time} s y sólo pasaron ${realSec} s desde el inicio`);
        if (enforce) r.time = realSec;
    }
    const pol = policyFor(game);
    if (pol.maxScorePerSec && r.score > pol.maxScorePerSec * Math.max(1, r.time) + pol.maxScorePerSec * 5) {
        flags.push(`${r.score} puntos en ${r.time} s`);
        if (enforce) r.score = Math.floor(pol.maxScorePerSec * Math.max(1, r.time));
    }
    // XP: la que da el juego (si la manda) o la puntuación / 10, con tope duro
    const base = result.xp !== undefined && result.xp !== null ? Number(result.xp) : r.score / 10;
    let xp = Number.isFinite(base) ? Math.max(0, Math.round(base)) : 0;
    if (xp > XP_SUSPICIOUS) flags.push(`${xp} XP en una partida`);
    xp = Math.min(xp, XP_MAX_PER_GAME);
    return { ok: true, result: r, xp, flags };
}
return { XP_MAX_PER_GAME, XP_SUSPICIOUS, SCORE_MAX, TIME_MAX, TIME_SLACK, POLICIES, policyFor, validateResult };
    })();

    Nexus.domain = Object.freeze({ errors: __m.errors, util: __m.util, player: __m.player, progress: __m.progress, missions: __m.missions, economy: __m.economy, achievements: __m.achievements, achrules: __m.achrules, leaderboard: __m.leaderboard, results: __m.results, DomainError: __m.errors.DomainError });
})();
