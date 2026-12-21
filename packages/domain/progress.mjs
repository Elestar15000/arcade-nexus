/* NEXUS ARCADE · packages/domain/progress.mjs
   Agregado Progress: XP y niveles, rangos, estadísticas por juego y modo, historial y racha de días.
   Funciones puras sobre los datos del jugador (las llama la web hoy y el servidor en la fase 4). */
import { daysBetween } from './util.mjs';

export const XP_BASE = 100;
export const XP_SCALING = 1.12;     // cada nivel exige un 12 % más que el anterior…
export const XP_CAP = 1500;         // …hasta un máximo de 1.500 XP por nivel
export const HISTORY_MAX = 100;
export const RANKS = [
    { min: 1, name: 'Novato', icon: '🌱' },
    { min: 5, name: 'Aprendiz', icon: '🎯' },
    { min: 10, name: 'Jugador', icon: '🎮' },
    { min: 15, name: 'Experto', icon: '⚔️' },
    { min: 20, name: 'Maestro', icon: '💎' },
    { min: 30, name: 'Leyenda', icon: '👑' }
];

/** XP que hace falta para pasar del nivel `level` al siguiente. */
export function xpForLevel(level) { return Math.min(XP_CAP, Math.floor(XP_BASE * Math.pow(XP_SCALING, Math.max(0, level - 1)))); }

/** Nivel y XP dentro del nivel a partir de la XP total. */
export function levelFromTotal(total) {
    let level = 1, rest = Math.max(0, total | 0);
    while (rest >= xpForLevel(level) && level < 999) { rest -= xpForLevel(level); level++; }
    return { level, xp: rest };
}

export function rankFor(level) { let rank = RANKS[0]; for (const r of RANKS) if (level >= r.min) rank = r; return rank; }

/** Suma XP a { level, xp, total } (lo modifica). → { levelsGained, newLevel } */
export function addXp(x, amount) {
    if (!(amount > 0)) return { levelsGained: 0, newLevel: x.level };
    x.xp += amount; x.total += amount;
    let gained = 0;
    while (x.xp >= xpForLevel(x.level)) { x.xp -= xpForLevel(x.level); x.level++; gained++; }
    return { levelsGained: gained, newLevel: x.level };
}

/** XP base de una partida: la que da el juego o, si no, la puntuación / 10. */
export function baseXp(p) { return p.xp !== undefined ? p.xp : Math.round((p.score || 0) / 10); }

export function newGameStats() { return { played: 0, wins: 0, losses: 0, streak: 0, bestStreak: 0, bestScore: 0, bestTime: null, totalScore: 0, totalTime: 0, byMode: {}, extra: {} }; }
export function newModeStats() { return { played: 0, wins: 0, bestScore: 0, bestTime: null, streak: 0, bestStreak: 0 }; }

/**
 * Aplica el final de una partida a las estadísticas del juego (gs) y del modo (ms). Las modifica.
 * r = { won, endless, score, time } con score y time ya redondeados y ≥ 0.
 * → { score: récord de puntuación, time: récord de tiempo } (la primera victoria no cuenta como récord)
 */
export function applyGame(gs, ms, r) {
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
export function pushHistory(history, entry) {
    history.unshift(entry);
    if (history.length > HISTORY_MAX) history.length = HISTORY_MAX;
}

/** Tiempo jugado y racha de días (meta se modifica). today = clave AAAA-MM-DD del jugador. */
export function applyDay(meta, today, time) {
    meta.playTime += time;
    if (meta.lastDay === today) return;
    const gap = meta.lastDay ? daysBetween(meta.lastDay, today) : null;
    meta.dayStreak = gap === 1 ? meta.dayStreak + 1 : 1;
    meta.bestDayStreak = Math.max(meta.bestDayStreak, meta.dayStreak);
    meta.daysPlayed++;
    meta.lastDay = today;
}

/** Totales de todas las estadísticas. */
export function totals(stats) {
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
export function finishGame(data, r) {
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
