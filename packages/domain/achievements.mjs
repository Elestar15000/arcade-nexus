/* NEXUS ARCADE · packages/domain/achievements.mjs
   Reglas de los logros: rarezas y lo que da cada una, ventanas de evento y el evaluador.
   Las definiciones ({ id, game, rarity, test(ctx), window? … }) las aporta cada juego y la base de datos
   (achievements/catalog.json, desde el panel) las cambia o añade otras: texto, rareza, recompensa (Rombos y
   cosméticos), activado, ventana y, para las nuevas, una regla (achrules.mjs). */

export const RARITY = {
    common: { label: 'Común', xp: 25, rombos: 10, points: 10, order: 0 },
    rare: { label: 'Raro', xp: 60, rombos: 25, points: 25, order: 1 },
    epic: { label: 'Épico', xp: 120, rombos: 60, points: 50, order: 2 },
    legendary: { label: 'Legendario', xp: 300, rombos: 150, points: 100, order: 3 }
};
export const GRADES = [
    { id: 'bronze', name: 'Bronce', color: '#d08a4b' },
    { id: 'silver', name: 'Plata', color: '#c7d0de' },
    { id: 'gold', name: 'Oro', color: '#FFD43B' },
    { id: 'platinum', name: 'Platino', color: '#7fe3f0' },
    { id: 'nexus', name: 'Nexus', color: '#FFD43B' }
];
export const MIN_PLAYERS_FOR_REAL = 20;
export const MASTERY_ROMBOS = 500;

/** Lo que da un logro según su rareza. */
export function rewardOf(rarity) { return RARITY[rarity] || RARITY.common; }
/** Lo que da un logro concreto: XP y puntos por su rareza; Rombos los suyos (si el panel los fijó) o los de la rareza; cosméticos. */
export function rewardFor(def) {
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
export function mergeCatalog(code, db) {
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
export function tierFromPct(p) { return p >= 50 ? 'common' : p >= 20 ? 'rare' : p >= 5 ? 'epic' : 'legendary'; }

const mmdd = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** ¿Cae el instante dentro de la ventana { from:'MM-DD', to:'MM-DD' }? (las que cruzan el año, como Navidad, también) */
export function inWindow(w, at) {
    if (!w) return true;
    const k = mmdd(new Date(at));
    return w.from <= w.to ? (k >= w.from && k <= w.to) : (k >= w.from || k <= w.to);
}
/** Partida de madrugada (antes de las 5, hora local). */
export function isNight(at) { return new Date(at).getHours() < 5; }

/** Logro de contador: barra { value, target } y prueba automática. */
export function counter(valueFn, target) {
    return { progress: (ctx) => ({ value: Math.min(target, valueFn(ctx)), target }), test: (ctx) => valueFn(ctx) >= target };
}

/**
 * Evalúa los logros pendientes. Tras desbloquear alguno vuelve a pasar (sin evento) por si eso abre otros.
 * defs: definiciones candidatas · has(id) → ya lo tiene · ctxFor(evento|null) → contexto para test()
 * unlock(def) → lo apunta y da sus premios (XP, Rombos…) · at: hora del evento
 * → definiciones desbloqueadas, en orden
 */
export function evaluate(defs, { event = null, at, has, ctxFor, unlock, onError = null }) {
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
export function inWindowAnyZone(w, at) {
    if (!w) return true;
    return [0, -14, 14, -7, 7].some((h) => inWindow(w, at + h * 3600e3));
}
/**
 * Logros que declara el cliente: sólo valen los del catálogo, no repetidos y (los de evento) dentro de su ventana.
 * → { accepted: [{ id, xp, rombos, points }], rejected: [{ id, why }] }
 */
export function claimAchievements(have, ids, { catalog, at, max = 40 }) {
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
export function pointsOf(have, catalog) {
    let p = 0;
    for (const id of Object.keys(have || {})) if (catalog[id]) p += rewardOf(catalog[id].rarity).points;
    return p;
}
