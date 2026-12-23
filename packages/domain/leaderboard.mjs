/* NEXUS ARCADE · packages/domain/leaderboard.mjs
   Proyección Leaderboard: el resumen público de un jugador (lo que ven los demás en rankings y perfiles). */
import { isObj, clampInt, KEY_RE, ACH_RE, COSMETIC_RE } from './util.mjs';

export const PET_STAGES = [[365, 'legend'], [100, 'gold'], [30, 'pro'], [7, 'nexito'], [3, 'baby'], [0, 'egg']];
const bestTime = (t) => (t === null || t === undefined || !Number.isFinite(Number(t)) || Number(t) < 0 ? null : Math.floor(Number(t)));
const modeStats = (m) => ({ played: clampInt(m && m.played, 1e9), wins: clampInt(m && m.wins, 1e9), bestScore: clampInt(m && m.bestScore, 1e9), bestTime: bestTime(m && m.bestTime) });
const cosmetic = (v, re = null) => (typeof v === 'string' && COSMETIC_RE.test(v) && (!re || re.test(v)) ? v : '');

/** Fase de Nexito según los días cuidados. */
export function petStage(days) { return PET_STAGES.find(([n]) => days >= n)[1]; }

/**
 * Resumen público. rec = { id, name, avatar, color, data } · avatarId(v) → id de avatar válido.
 */
export function summarize(rec, { avatarId = (v) => v } = {}) {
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
export const BOARD_DIR = 'leaderboard';
export const PROFILES_DIR = `${BOARD_DIR}/profiles`;
export const GAMES_DIR = `${BOARD_DIR}/games`;
export const LEGACY_BOARD = 'leaderboard.json';

/** Trozo (0-f) del perfil de un jugador: estable para el mismo id. */
export function profileShard(id) {
    let h = 2166136261;
    for (const ch of String(id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    return (h & 15).toString(16);
}
/** Resumen → { profile (sin stats), games: { juego: stats } }. */
export function splitSummary(summary) {
    const { stats, ...profile } = summary;
    return { profile, games: isObj(stats) ? stats : {} };
}
/**
 * Aplica cambios (Map id → resumen | null para quitarlo) a los documentos del ranking.
 * docs = { profiles: { trozo: { players } }, games: { juego: { players } } } (se modifica) → rutas cambiadas
 */
export function applyBoardUpdates(docs, updates, now) {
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
export function boardFromLegacy(json) {
    const docs = { profiles: {}, games: {} };
    const players = isObj(json) && isObj(json.players) ? json.players : {};
    applyBoardUpdates(docs, new Map(Object.entries(players).filter(([, p]) => isObj(p))), clampInt(json && json.updatedAt, 1e13));
    return docs;
}
/** Une los documentos en { id: resumen } (lo que devolvía leaderboard.json). */
export function joinBoard(docs) {
    const players = {};
    for (const d of Object.values(docs.profiles || {})) for (const [id, p] of Object.entries(isObj(d) && isObj(d.players) ? d.players : {})) players[id] = { ...p, stats: {} };
    for (const [g, d] of Object.entries(docs.games || {})) for (const [id, st] of Object.entries(isObj(d) && isObj(d.players) ? d.players : {})) if (players[id]) players[id].stats[g] = st;
    return players;
}
