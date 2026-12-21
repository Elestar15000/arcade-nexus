/* NEXUS ARCADE · packages/domain/results.mjs
   Validación del resultado de una partida (patrón Estrategia: una política por juego, con una general por defecto) y
   política de XP. La usa el caso de uso FinishGame del servidor (fase 4) antes de dar nada por la partida.

   Dos niveles:
     · reglas DURAS (siempre): forma y rangos del resultado, tope de XP por partida, juego existente → se corrige o se rechaza;
     · PLAUSIBILIDAD (modo «sólo registrar» al principio, como propone la auditoría): duración frente al tiempo real que
       pasó desde game.start, puntos por segundo, modos desconocidos… → se anota un aviso (flag) y la partida cuenta.
       Con mode = 'enforce' los avisos de plausibilidad también recortan (tiempo y puntuación). */
import { isObj, clampInt, KEY_RE } from './util.mjs';

/** Tope duro de XP por partida (la base es la que da el juego o puntuación / 10). */
export const XP_MAX_PER_GAME = 5000;
/** A partir de aquí, la XP de una partida se anota como sospechosa. */
export const XP_SUSPICIOUS = 1500;
export const SCORE_MAX = 1e8;
export const TIME_MAX = 24 * 3600;           // s
export const TIME_SLACK = 30;                // s de margen sobre el tiempo real (relojes, latencia)

/** Políticas por juego (Estrategia). maxScorePerSec: tope razonable de puntos por segundo jugado. */
export const POLICIES = {
    default: { maxScorePerSec: null },
    snake: { maxScorePerSec: 250 },
    tetris: { maxScorePerSec: 2500 },
    pacman: { maxScorePerSec: 1200 },
    minesweeper: { maxScorePerSec: 600 },
    g2048: { maxScorePerSec: 3000 },
    pong: { maxScorePerSec: 200 }
};
export const policyFor = (game) => ({ ...POLICIES.default, ...(POLICIES[game] || {}) });

/**
 * Valida y normaliza un resultado.
 * input: { game, mode, result: { won, endless, score, time, xp? }, elapsedMs, games (catálogo), mode: 'log'|'enforce' }
 * → { ok, error?, result: { won, endless, score, time }, xp, flags: [texto] }
 */
export function validateResult({ game, mode, result, elapsedMs, games, enforce = false }) {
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
