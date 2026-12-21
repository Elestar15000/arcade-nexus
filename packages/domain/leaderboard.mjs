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
            days, stage: petStage(days), hat: cosmetic(eq['pet-hat']), dome: cosmetic(eq['pet-dome']), hidden: !!p.hidden }
    };
}
