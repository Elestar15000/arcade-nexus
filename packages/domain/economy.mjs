/* NEXUS ARCADE · packages/domain/economy.mjs
   Agregados Wallet y Collection: Rombos, cosméticos propios y equipados, ruletas y control de lo que manda el cliente.
   El catálogo llega por parámetro (puerto de lectura), nunca como estado global:
     catalog = { info(id) → [tipo, precio] | null, retired: { id: sustituto | Rombos }, earn: Set (se ganan jugando),
                 achItems?: Set (premios de los logros que tiene el jugador: gratis),
                 nosale: Set (no se venden), roulette: [ids de la ruleta de títulos antigua], prizes: Set (premios de ruletas),
                 packs: Map (id → { items }: paquetes de la tienda) } */
import { DomainError } from './errors.mjs';
import { isObj, clampInt, utcDay, dayNum, isWeekend, KEY_RE, COSMETIC_RE } from './util.mjs';

export const DAILY_ROMBOS = 3000;     // Rombos máximos por día jugando (el servidor admite el doble: fines de semana ×2)
export const LOG_MAX = 30;
export const AUDIT_MAX = 60;
export const LEGACY_RID = 'titulos-2026-12';
export const RID_RE = /^[a-z0-9-]{2,40}$/;
/** Cosméticos por subir de nivel. */
export const RANK_REWARDS = { 5: ['fr-silver'], 10: ['bn-arcade'], 15: ['fr-gold'], 20: ['av:rw-crown-neon'], 25: ['nx-cupula-espacio'], 30: ['av:rw-legend'] };

/** Rombos que se suman de verdad: ×2 en fin de semana si `double`, y nunca más del tope del día. */
export function earnAmount(n, { double = false, at, earnedToday = 0 } = {}) {
    if (!(n > 0)) return 0;
    if (double && isWeekend(at)) n *= 2;
    return Math.max(0, Math.min(n, DAILY_ROMBOS - earnedToday));
}
/** Se puede comprar con Rombos. */
export function forSale(it) { return !!(it && it.price && !it.exclusive && it.shop !== false); }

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
export const PACK_MIN = 2;
export const PACK_MAX = 10;
export const PACK_OFF = 5;
export const PACK_REVEAL = 25;
/** Margen del servidor con las fechas de un paquete (relojes y guardados que llegan un poco tarde). */
export const PACK_EARLY = 10 * 60000;
export const PACK_LATE = 30 * 60000;
/** ¿Está el paquete en la tienda en el instante t? grace: margen (ms) a ambos lados (el servidor usa los suyos). */
export function packOpen(pack, t, { early = 0, late = 0 } = {}) {
    const s = clampInt(pack && pack.startsAt, 1e13), e = clampInt(pack && pack.endsAt, 1e13);
    return (!s || t >= s - early) && (!e || t < e + late);
}
/** Paquetes ya revelados por una cuenta: [ids]. */
export function packsSeenOf(rw) {
    const out = [];
    for (const id of Array.isArray(rw && rw.packsSeen) ? rw.packsSeen.slice(-200) : []) if (typeof id === 'string' && RID_RE.test(id) && !out.includes(id)) out.push(id);
    return out;
}
/** Descuento (en %) de un paquete de n cosméticos. */
export const packDiscount = (n) => Math.min(PACK_MAX, Math.max(0, n | 0)) * PACK_OFF;
/**
 * Precio de un paquete. priceOf(id) → Rombos del cosmético · owns(id) → si ya lo tiene.
 * → { off (%), total (suma sin descuento), price (con descuento), pay (lo que paga por lo que le falta), missing: [ids] }
 * Quien ya tiene alguno paga sólo los que le faltan, con el mismo descuento del paquete.
 */
export function packQuote(pack, priceOf, owns = () => false) {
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
export function packsOf(rw) {
    const out = [], seen = new Set();
    for (const x of Array.isArray(rw && rw.packs) ? rw.packs.slice(-200) : []) {
        const id = isObj(x) ? x.id : x;
        if (typeof id !== 'string' || !RID_RE.test(id) || seen.has(id)) continue;
        seen.add(id); out.push({ id, at: clampInt(isObj(x) ? x.at : 0, 1e13) });
    }
    return out;
}

// ── Ruletas ──
export function rouletteOf(v) { return isObj(v) && typeof v.id === 'string' && COSMETIC_RE.test(v.id) ? { at: clampInt(v.at, 1e13), id: v.id } : null; }
/** Giros de una cuenta ({ id: { n, got, at } }), con el de la ruleta de títulos antigua. */
export function rouletteSpins(rw) {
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
export function rouletteOpen(ro, now) { return (!ro.startsAt || now >= ro.startsAt) && (!ro.endsAt || now < ro.endsAt); }
/**
 * Un giro. Cobra, sortea entre los premios que aún no tienes (por peso), lo da y lo apunta. Modifica rw.
 * { now, rand: () → [0,1), exists(id) → bool }   → { id }
 */
export function spinRoulette(rw, ro, { now, rand, exists }) {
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
export function removeCosmetic(r, it, by, now) {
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
export function controlRewards(prev, next, { now, catalog }) {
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
