/* NEXUS ARCADE · packages/domain/missions.mjs
   Misiones diarias (3, con hasta 3 cambios al día), la semanal y la meta de comunidad (por etapas: al alcanzar una
   aparece la siguiente): plantillas, sorteo determinista por día y avance con cada partida. Una misión completada
   NO se cobra sola: queda «por reclamar» hasta que el jugador la reclama en Misiones.
   Las colecciones de juegos (Clásicos, Cartas…) llegan como dato: cols = [{ id, name }], colOf(gameId) → id. */
import { seededRng, pickFrom, addDays, daysBetween, dayKey } from './util.mjs';

export const MISSION_ROMBOS = { easy: 20, medium: 40, hard: 70, weekly: 250 };
export const TIER_LABEL = { easy: 'Fácil', medium: 'Media', hard: 'Difícil', weekly: 'Semanal' };
export const STREAK_PRIZES = { 3: 60, 7: 200, 30: 1000 };
export const SEASON_DAYS = 42;              // periodo de la meta de comunidad
export const SEASON_EPOCH = '2026-11-02';   // lunes en que empieza la temporada 1
export const COMMUNITY_GOAL = 2000;         // primera meta de la temporada (partidas entre todos)
export const REROLLS_PER_DAY = 3;          // cambios de misión diaria al día
/** Metas de comunidad de cada temporada, en orden: al alcanzar una aparece la siguiente. */
export const COMMUNITY_GOALS = [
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
export function communityStage(total) {
    const reached = [];
    COMMUNITY_GOALS.forEach((g, i) => { if (total >= g.goal) reached.push(i + 1); });
    const next = COMMUNITY_GOALS.findIndex((g) => total < g.goal);
    const i = next < 0 ? COMMUNITY_GOALS.length - 1 : next;
    return { stage: i + 1, goal: COMMUNITY_GOALS[i].goal, from: i ? COMMUNITY_GOALS[i - 1].goal : 0, reached, last: next < 0 };
}

export function isDailyMode(e) { return /diari|daily|phrase|frase/.test(e.mode || ''); }
function distinct(e, m) { m.seen = m.seen || []; if (m.seen.includes(e.game)) return 0; m.seen.push(e.game); return 1; }

/** Plantillas: { tier, id, text, n, inc(evento, misión) → +n | 'reset' }. El orden importa (sorteo determinista). */
export function templates(cols, colOf) {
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

export function makeMission(tpl) { return { id: tpl.id, tier: tpl.tier, text: tpl.text, n: tpl.n, prog: 0, done: false, claimed: false, seen: [] }; }
/** Las 3 misiones del día (fácil, media, difícil): las mismas para todos ese día. */
export function dailyMissions(day, T) {
    const r = seededRng('missions:' + day);
    return ['easy', 'medium', 'hard'].map((t) => makeMission(pickFrom(r, T.filter((x) => x.tier === t))));
}
export function weeklyMission(week, T) { return makeMission(pickFrom(seededRng('weekly:' + week), T.filter((x) => x.tier === 'weekly'))); }
/** Otra misión del mismo nivel para cambiar la `index` del día (o null si no hay alternativa). n: cuántas van hoy. */
export function rerollMission(day, index, list, T, n = 0) {
    const cur = list[index];
    const options = T.filter((t) => t.tier === cur.tier && !list.some((m) => m.id === t.id));
    return options.length ? makeMission(pickFrom(seededRng('reroll:' + day + ':' + index + (n ? ':' + n : '')), options)) : null;
}
/** Avanza una misión con una partida. → true si se acaba de completar. */
export function progressMission(m, e, T) {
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
export function streakAfterAllDone(st, list, today, week) {
    if (!list.length || !list.every((m) => m.done) || st.last === today) return null;
    const gap = st.last ? daysBetween(st.last, today) : 0;
    st.count = gap === 1 || (gap === 2 && st.freezeWeek === week) ? st.count + 1 : 1;
    st.last = today; st.best = Math.max(st.best, st.count);
    return st.count;
}
/** Al cambiar de día: corta la racha si se saltó más de un día (o gasta el perdón de la semana). */
export function streakOnNewDay(st, today, week) {
    if (!st.last || st.last === today) return;
    const gap = daysBetween(st.last, today);
    if (gap === 2 && st.freezeWeek !== week) st.freezeWeek = week;
    else if (gap > 1) st.count = 0;
}

/** Periodo de la meta de comunidad que contiene el instante t. */
export function seasonOf(t) {
    const days = daysBetween(SEASON_EPOCH, dayKey(t));
    const id = Math.max(1, Math.floor(Math.max(0, days) / SEASON_DAYS) + 1);
    const start = addDays(SEASON_EPOCH, (id - 1) * SEASON_DAYS);
    return { id, start, end: addDays(start, SEASON_DAYS - 1), daysLeft: Math.max(0, SEASON_DAYS - (days - (id - 1) * SEASON_DAYS)) };
}
