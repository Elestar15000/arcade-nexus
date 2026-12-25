/* ============================================================
   NEXUS ARCADE · services/rewards.js
   Recompensas del sistema de logros (datos en data.rewards):
     · Rombos: la moneda con la forma del logo (saldo, tope diario,
       fines de semana dobles para logros y misiones)
     · Misiones: 3 diarias (fácil, media, difícil) + 1 semanal,
       iguales para todos (semilla de la fecha), con racha
     · Tienda de cosméticos y Ruleta de títulos (gratis, una vez)
     · Títulos: Estratega y los cuatro de la ruleta (Soy muy bueno,
       Está to domao', Es criminal, Lo que juega este tío)
     · Novedades: aviso único por cuenta (pop-up) de lo nuevo
     · Cosméticos: marcos de avatar, títulos, temas, efectos de
       fondo, fondos de perfil, aspectos en juegos y avatares
     · Recompensas de rango (cada 5 niveles), Maestría por juego,
       escaparate de logros, logro seguido y meta de comunidad
       (por periodos de 6 semanas). Ya no hay pase de temporada.
   Todo es cosmético: nada da ventaja en las partidas.
   ============================================================ */
import { Nexus } from '../core/namespace.js';
(function () {
    'use strict';

    const { dayKey, daysBetween } = Nexus.util;
    const U = () => Nexus.services.users;
    const A = () => Nexus.services.achievements;

    // Reglas de Rombos, misiones, temporada y ruletas: packages/domain (las mismas que aplica el servidor)
    const DM = Nexus.domain.missions, DE = Nexus.domain.economy, DU = Nexus.domain.util;
    const { COMMUNITY_GOAL } = DM;

    const keyOf = (d) => dayKey(d);
    const weekKey = (d = Nexus.clock.date()) => DU.weekKey(d);
    const isWeekend = (d = Nexus.clock.date()) => DU.isWeekend(d);
    const seasonOf = (d = Nexus.clock.date()) => DM.seasonOf(d);

    // ── Catálogo de cosméticos (viene de la BASE DE DATOS) ──
    // Los cosméticos ya no están en el código: se guardan en el repo de datos (cosmetics/catalog.json
    // + cosmetics/svg/<id>.svg) y el servidor los sirve en GET /app/cosmetics. Mientras llega (o sin
    // servidor) se usa la última copia recibida o la de respaldo de la web (assets/cosmetics/catalog.js).
    // Dos familias:
    //   · Jugador: frame (marco) | title (título) | banner (fondo de perfil) | avatar (icono de perfil)
    //   · Nexito:  pet-hat (sombreros) | pet-glasses (accesorios) | pet-scarf (ropa) | pet-dome (cúpulas)
    // Campos: id, kind, name, desc, price (0 = no se vende), shop:false (oculto en la tienda), exclusive
    // (exclusivo: nunca a la venta; lo da el equipo o una ruleta), earn (se gana jugando), icon/tone/colors
    // (títulos), css (marcos y fondos), svg (dibujo de Nexito), dome { glass, base } (colores de la cúpula),
    // image (+fit) para los creados con imagen.
    const CATALOG = [];
    const BY_ID = new Map();
    const KINDS = { frame: 'Marcos', title: 'Títulos', banner: 'Fondos de perfil', avatar: 'Iconos de perfil',
        'pet-hat': 'Sombreros', 'pet-glasses': 'Accesorios', 'pet-scarf': 'Ropa', 'pet-dome': 'Cúpulas' };
    /** Tipo de cada cosmético en singular (paquetes: se enseña el tipo, no el nombre). */
    const KIND_ONE = { frame: 'Marco', title: 'Título', banner: 'Fondo de perfil', avatar: 'Icono de perfil',
        'pet-hat': 'Sombrero', 'pet-glasses': 'Accesorio', 'pet-scarf': 'Ropa', 'pet-dome': 'Cúpula' };
    const GROUPS = [
        { id: 'player', name: 'Jugador', icon: '👤', kinds: ['frame', 'title', 'banner', 'avatar'] },
        { id: 'pet', name: 'Nexito', icon: '💛', kinds: ['pet-hat', 'pet-glasses', 'pet-scarf', 'pet-dome'] }
    ];
    /** Retirados (id → id que lo sustituye o Rombos de reembolso): también vienen de la base de datos. */
    const RETIRED = {};
    /** Ruletas de la Tienda (base de datos: shop/roulettes.json): { id, name, desc, items:[{id, weight}], cost, spins, startsAt, endsAt }. */
    const ROULETTES = [];
    const { LEGACY_RID } = DE;
    /** Ids de los premios de la Ruleta de títulos (compatibilidad con la versión anterior). */
    const ROULETTE = [];
    /** Paquetes de la Tienda (base de datos: shop/packs.json): { id, name, bg: 'colors' | 'image', colors: [inicio, fin],
     *  img (sha de la foto de fondo), items: [ids, en orden], startsAt, endsAt }. */
    const PACKS = [];
    /** Banners del carrusel de Inicio de la base de datos (null = los de la web: assets/home/banners.js). */
    let BANNERS = null;
    /** Dibujos SVG de las prendas y cúpulas de Nexito (id → texto del .svg). */
    const SVG = new Map();
    /** Novedades que se anuncian una vez por cuenta (pop-up al entrar y banner de Inicio). */
    // since: las cuentas creadas después ya nacen con la novedad (la ven en el banner de Inicio, sin pop-up).
    // roulette: la novedad sólo se anuncia mientras esa ruleta esté en la tienda.
    const NEWS = [{ id: 'titulos-2026-12', kind: 'titles', since: Date.UTC(2026, 11, 4), title: '¡Nuevos títulos!', text: 'Llegan cuatro títulos nuevos. Gira gratis la Ruleta de títulos de la Tienda y llévate uno.', roulette: LEGACY_RID }];

    /** Cosmético por id. */
    function item(id) { return BY_ID.get(id) || null; }

    const { RANK_REWARDS } = DE;

    // ── Misiones (plantillas y sorteo: packages/domain/missions.mjs; las colecciones de juegos son datos) ──
    const colOf = (gameId) => Nexus.games.collections.of(gameId).id;
    const templates = () => DM.templates(Nexus.games.collections.withGames().map(c => ({ id: c.id, name: c.name })), colOf);
    const { MISSION_ROMBOS, TIER_LABEL, STREAK_PRIZES, REROLLS_PER_DAY, COMMUNITY_GOALS } = DM;

    const Rewards = {
        CATALOG, KINDS, KIND_ONE, GROUPS, RANK_REWARDS, ROULETTE, ROULETTES, PACKS, NEWS, COMMUNITY_GOAL, COMMUNITY_GOALS, REROLLS_PER_DAY, MISSION_ROMBOS, TIER_LABEL, STREAK_PRIZES,
        item, seasonOf, weekKey, isWeekend,

        data() { const d = U().data(); return d ? d.rewards : null; },
        balance() { const r = this.data(); return r ? r.rombos : 0; },

        // ── Rombos ──────────────────────────────────────────
        /** Suma Rombos. opts: { double } (fin de semana ×2), { bonus } (fuera del tope diario: paquetes revelados) */
        earn(n, why, opts = {}) {
            const r = this.data(); if (!r || !(n > 0)) return 0;
            const today = keyOf();
            if (r.day.key !== today) r.day = { key: today, earned: 0 };
            if (!opts.bonus) n = DE.earnAmount(n, { double: !!opts.double, at: Nexus.clock.now(), earnedToday: r.day.earned });
            if (!n) return 0;
            r.rombos += n; r.earned += n; if (!opts.bonus) r.day.earned += n;
            r.log.unshift({ at: Nexus.clock.now(), n, why: String(why || '').slice(0, 60) });
            if (r.log.length > 30) r.log.length = 30;
            Nexus.bus.emit('rewards:change', { kind: 'rombos', n, why });
            return n;
        },
        spend(n, why) {
            const r = this.data(); if (!r || r.rombos < n) return false;
            r.rombos -= n; r.spent = (r.spent | 0) + n;
            r.log.unshift({ at: Nexus.clock.now(), n: -n, why: String(why || '').slice(0, 60) });
            if (r.log.length > 30) r.log.length = 30;
            Nexus.bus.emit('rewards:change', { kind: 'spend', n });
            return true;
        },

        // ── Cosméticos ──────────────────────────────────────
        owns(id) { const r = this.data(); return !!r && r.cosmetics.owned.includes(id); },
        /** Da un cosmético (o Rombos si es { rombos }). Devuelve el objeto ganado o null si ya se tenía. */
        grant(reward, why) {
            const r = this.data(); if (!r || !reward) return null;
            if (typeof reward === 'object' && reward.rombos) { this.earn(reward.rombos, why); return { kind: 'rombos', n: reward.rombos, name: `${reward.rombos} Rombos` }; }
            const it = item(reward);
            if (!it || r.cosmetics.owned.includes(it.id)) return null;
            r.cosmetics.owned.push(it.id);
            if (!r.cosmetics.via) r.cosmetics.via = {};
            r.cosmetics.via[it.id] = why === 'Tienda' ? 'shop' : 'earned';   // el servidor exige el pago de lo comprado
            Nexus.bus.emit('rewards:grant', { item: it, why });
            return it;
        },
        equipped(kind) { const r = this.data(); return r ? (r.cosmetics.equipped[kind] || '') : ''; },
        equip(kind, id) {
            const r = this.data(); if (!r) return false;
            if (id && (!this.owns(id) || item(id).kind !== kind)) return false;
            r.cosmetics.equipped[kind] = id || '';
            U().saveData(); this.apply();
            Nexus.bus.emit('rewards:change', { kind: 'equip' });
            if (kind === 'title' || kind === 'frame') Nexus.bus.emit('user:update', U().current());
            if (/^pet-/.test(kind) && Nexus.services.pet) { Nexus.bus.emit('pet:change', { kind: 'outfit' }); Nexus.services.pet._checkAch(); }
            return true;
        },
        title() { const id = this.equipped('title'); const it = id && item(id); return it ? it.name : ''; },
        frame() { return this.equipped('frame'); },
        /** Los cosméticos solo afectan al perfil y a Nexito: no hay nada global que aplicar. */
        apply() {},
        /** Cambia o reembolsa (una vez) los cosméticos de tipos retirados y limpia lo equipado que ya no existe. */
        migrate() {
            const r = this.data(); if (!r) return false;
            const c = r.cosmetics, eq = c.equipped; let changed = false;
            for (const id of c.owned.slice()) {
                // Los títulos de Maestría (t-master-<juego>) también se retiraron
                if (/^t-master-/.test(id)) { c.owned.splice(c.owned.indexOf(id), 1); changed = true; continue; }
                if (!(id in RETIRED)) continue;
                c.owned.splice(c.owned.indexOf(id), 1); changed = true;
                const to = RETIRED[id];
                if (typeof to === 'string') { if (!c.owned.includes(to)) c.owned.push(to); if (eq['pet-base'] === id && !eq['pet-dome']) eq['pet-dome'] = to; }
                else if (to > 0) { r.rombos += to; r.earned += to; r.log.unshift({ at: Nexus.clock.now(), n: to, why: 'Reembolso: cosmético retirado' }); }
            }
            // Del pase de temporada retirado sólo queda el periodo de la meta de comunidad
            if (r.season && ('earned' in r.season || 'level' in r.season)) { r.season = { id: r.season.id | 0, played: r.season.played | 0 }; changed = true; }
            for (const k of Object.keys(eq)) if (!KINDS[k] || (eq[k] && (!c.owned.includes(eq[k]) || (item(eq[k]) || {}).kind !== k))) { delete eq[k]; changed = true; }
            if (r.log.length > 30) r.log.length = 30;
            return changed;
        },

        // ── Logros, Maestría y rangos ───────────────────────
        /** Premio de un logro: sus Rombos (×2 en fin de semana, fuera del tope diario) y sus cosméticos (los del panel). */
        onAchievement(def) {
            const r = this.data(); if (r) r.points = A().points();
            const rw = A().rewardOf(def);
            if (rw.rombos) this.earn(rw.rombos * (this.isWeekend() ? 2 : 1), `Logro: ${def.name}`, { bonus: true });
            for (const id of rw.items) this.grant(id, def.name);
        },
        checkMastery(unlocked) {
            const r = this.data(); if (!r) return;
            const games = new Set(unlocked.map(d => d.game).filter(g => g !== 'general'));
            for (const g of games) {
                if (r.mastery[g] || !A().mastery(g).done) continue;
                r.mastery[g] = Nexus.clock.now();
                this.earn(500, `Maestría: ${(Nexus.games.registry.get(g) || {}).name || g}`, { double: false });
                this.grant('fr-mastery', 'Maestría');
                Nexus.bus.emit('rewards:mastery', { game: g });
            }
        },
        checkRanks() {
            const r = this.data(), d = U().data(); if (!r || !d) return [];
            const got = [];
            for (const lv of Object.keys(RANK_REWARDS).map(Number)) {
                if (d.xp.level < lv || r.ranks.includes(lv)) continue;
                r.ranks.push(lv);
                RANK_REWARDS[lv].forEach(id => { const it = this.grant(id, `Nivel ${lv}`); if (it) got.push(it); });
            }
            return got;
        },

        // ── Periodo de la meta de comunidad (6 semanas) ─────
        ensureSeason() {
            const r = this.data(); if (!r) return null;
            const s = seasonOf();
            if (!r.season || r.season.id !== s.id) r.season = { id: s.id, played: 0 };
            return s;
        },

        // ── Ruletas de la Tienda ────────────────────────────
        /** Definición de una ruleta por id (aunque no esté activa). */
        rouletteDef(id) { return ROULETTES.find(r => r.id === id) || null; },
        /** Giros de esta cuenta: { id: { n, got, at } } (incluye el giro de la Ruleta de títulos antigua). */
        spins() {
            const r = this.data(); if (!r) return {};
            const out = Object.assign({}, r.roulettes || {});
            if (r.roulette && r.roulette.id && !out[LEGACY_RID]) out[LEGACY_RID] = { n: 1, got: [r.roulette.id], at: r.roulette.at || 0 };
            return out;
        },
        /**
         * Ruletas que están ahora en la tienda, con su estado para esta cuenta:
         * { ...def, prizes:[cosmético], st:{n,got}, left (giros que quedan), missing (premios que aún no tienes),
         *   done (no se puede girar más), last (último premio) }
         */
        roulettes(now = Nexus.clock.now()) {
            const spins = this.spins();
            return ROULETTES.filter(ro => (!ro.startsAt || now >= ro.startsAt) && (!ro.endsAt || now < ro.endsAt)).map(ro => {
                const prizes = ro.items.map(x => item(x.id)).filter(Boolean);
                const st = spins[ro.id] || { n: 0, got: [] };
                const left = Math.max(0, ro.spins - (st.n | 0)), missing = prizes.filter(it => !this.owns(it.id)).length;
                const last = st.got && st.got.length ? item(st.got[st.got.length - 1]) : null;
                return Object.assign({}, ro, { prizes, st, left, missing, done: !left || !missing, last });
            }).filter(ro => ro.prizes.length).sort((a, b) => (a.endsAt || Infinity) - (b.endsAt || Infinity));
        },
        /** Compatibilidad: la primera ruleta activa como { used, id, item, items }. */
        roulette() {
            const ro = this.roulettes()[0];
            if (!ro) return { used: false, id: '', item: null, items: [], none: true };
            return { used: ro.done, id: ro.last ? ro.last.id : '', item: ro.last, items: ro.prizes, def: ro };
        },
        /** Premio de alguna ruleta activa (para la ficha de la tienda). */
        prizeOf(id) { return this.roulettes().find(ro => ro.items.some(x => x.id === id)) || null; },
        /** Gira una ruleta: lo decide el servidor. → { ok, item, roulette } | { ok:false, error } */
        async spinRoulette(id) {
            if (!this.data()) return { ok: false, error: 'Inicia sesión para girar la ruleta.' };
            const ro = this.roulettes().find(r => r.id === id);
            if (!ro) return { ok: false, error: 'Esa ruleta ya no está en la tienda.' };
            if (ro.done) return { ok: false, error: ro.left ? 'Ya tienes todos los premios de esta ruleta.' : 'Ya has usado tus giros de esta ruleta.' };
            if (ro.cost > this.balance()) return { ok: false, error: `Te faltan ${ro.cost - this.balance()} Rombos para girar.` };
            try {
                const r = await U().spinRoulette(id);
                const it = item(r.prize);
                Nexus.bus.emit('rewards:change', { kind: 'roulette' });
                if (it) Nexus.bus.emit('rewards:grant', { item: it, why: ro.name });
                return { ok: true, item: it, roulette: ro };
            } catch (e) { return { ok: false, error: e.message || 'No se pudo girar la ruleta.' }; }
        },
        // ── Novedades ───────────────────────────────────────
        /** Novedades que esta cuenta aún no ha visto. */
        unseenNews() {
            const r = this.data(), u = U().current(); if (!r) return [];
            const seen = r.news || [], born = (u && u.createdAt) || 0, active = this.roulettes();
            return NEWS.filter(n => !seen.includes(n.id) && !(born && born > n.since) && (!n.roulette || active.some(ro => ro.id === n.roulette)));
        },
        markNews(id) { const r = this.data(); if (!r) return; r.news = (r.news || []).filter(x => x !== id).concat(id).slice(-20); U().saveData(); },

        // ── Tienda ──────────────────────────────────────────
        /** Lo que se ve en la tienda: todo menos lo oculto y lo exclusivo (lo que no tiene precio indica cómo se consigue). */
        shopItems() { return CATALOG.filter(it => !it.exclusive && it.shop !== false); },
        /** Se puede comprar con Rombos. */
        forSale(it) { return DE.forSale(it); },
        buy(id) {
            const it = item(id), r = this.data();
            if (!it || !r || !this.forSale(it) || this.owns(id)) return { ok: false, error: this.owns(id) ? 'Ya lo tienes.' : 'No está a la venta.' };
            if (r.rombos < it.price) return { ok: false, error: `Te faltan ${it.price - r.rombos} Rombos.` };
            this.spend(it.price, `Tienda: ${it.name}`);
            this.grant(id, 'Tienda');
            U().saveData();
            return { ok: true, item: it };
        },

        // ── Paquetes (varios cosméticos con un 5 % de descuento por cada uno; regla en packages/domain/economy.mjs) ──
        /**
         * Paquetes que están ahora en la tienda, con su precio para esta cuenta:
         * { ...pack, list (cosméticos), off, total, price, pay, missing, bought, done, seen (ya revelado), imgUrl }
         */
        packs(now = Nexus.clock.now()) {
            const r = this.data(), bought = new Set(DE.packsOf(r).map(x => x.id)), seen = new Set(DE.packsSeenOf(r));
            return PACKS.filter(p => DE.packOpen(p, now)).map(p => {
                const list = p.items.map(item).filter(Boolean);
                const q = DE.packQuote({ items: list.map(it => it.id) }, (id) => (item(id) || {}).price || 0, (id) => this.owns(id));
                return Object.assign({}, p, q, { list, bought: bought.has(p.id), done: !q.missing.length, seen: seen.has(p.id) || bought.has(p.id), imgUrl: this.packImage(p) });
            }).filter(p => p.list.length >= DE.PACK_MIN);
        },
        /** Foto de fondo de un paquete (la sirve /app/packimg, por su sha) o '' (fondo de colores). */
        packImage(p) {
            return p && p.bg === 'image' && /^[0-9a-f]{40}$/.test(p.img || '') && Nexus.backend && Nexus.backend.url ? Nexus.backend.url(`/packimg/${p.id}.webp?v=${p.img}`) : '';
        },
        /** Paquetes nuevos que esta cuenta aún no ha revelado. */
        packsToReveal() { return this.data() ? this.packs().filter(p => !p.seen).length : 0; },
        /** Revela un paquete nuevo: se ve lo que trae y da PACK_REVEAL Rombos (una vez por paquete). */
        revealPack(id) {
            const r = this.data(), p = r && this.packs().find(x => x.id === id);
            if (!p) return { ok: false, error: 'Ese paquete ya no está en la tienda.' };
            if (p.seen) return { ok: true, n: 0 };
            r.packsSeen = DE.packsSeenOf(r).concat(p.id).slice(-200);
            const n = this.earn(DE.PACK_REVEAL, `Paquete descubierto: ${p.name}`, { bonus: true });
            U().saveData();
            Nexus.bus.emit('rewards:change', { kind: 'pack-reveal', id: p.id });
            return { ok: true, n, pack: p };
        },
        /** Compra un paquete: paga lo que falta con el descuento y da todos sus cosméticos. */
        buyPack(id) {
            const r = this.data(), p = this.packs().find(x => x.id === id);
            if (!r || !p) return { ok: false, error: 'Ese paquete ya no está en la tienda.' };
            if (!p.seen) return { ok: false, error: 'Descubre antes el paquete.' };
            if (p.done) return { ok: false, error: 'Ya tienes todo lo del paquete.' };
            if (r.rombos < p.pay) return { ok: false, error: `Te faltan ${p.pay - r.rombos} Rombos.` };
            if (p.pay) this.spend(p.pay, `Paquete: ${p.name}`);
            const got = [];
            for (const iid of p.missing) {
                const it = item(iid); if (!it || r.cosmetics.owned.includes(iid)) continue;
                r.cosmetics.owned.push(iid);
                if (!r.cosmetics.via) r.cosmetics.via = {};
                r.cosmetics.via[iid] = 'pack';
                got.push(it);
            }
            r.packs = DE.packsOf(r).filter(x => x.id !== p.id).concat({ id: p.id, at: Nexus.clock.now() });
            got.forEach(it => Nexus.bus.emit('rewards:grant', { item: it, why: p.name }));
            U().saveData();
            Nexus.bus.emit('rewards:change', { kind: 'pack' });
            return { ok: true, pack: p, items: got };
        },

        // ── Misiones ────────────────────────────────────────
        // Al completarse una misión NO se cobra: queda «por reclamar» (aviso, número en el menú y en Misiones) hasta que
        // el jugador la reclama y se abre el aviso de lo conseguido. Las que no se reclaman antes de cambiar el día o la
        // semana pasan a «Sin reclamar» y se pueden reclamar después.
        _daily(day) { return DM.dailyMissions(day, templates()); },
        _weekly(week) { return DM.weeklyMission(week, templates()); },
        /** Renueva las misiones si ha cambiado el día o la semana y cierra la racha del día anterior. */
        ensureMissions() {
            const r = this.data(); if (!r) return null;
            const M = r.missions, today = keyOf(), week = weekKey();
            // Cuentas de antes: las misiones hechas ya se cobraron solas; «rerolled» era un solo cambio al día
            const legacy = (m) => { if (m && m.done && m.claimed === undefined) m.claimed = true; };
            (M.list || []).forEach(legacy); legacy(M.weekly);
            if (M.rerolls === undefined) M.rerolls = M.rerolled ? 1 : 0;
            if (!Array.isArray(M.unclaimed)) M.unclaimed = [];
            const keep = (m) => { if (m && m.done && !m.claimed) M.unclaimed.push(Object.assign({}, m)); };
            if (M.day !== today) {
                DM.streakOnNewDay(M.streak, today, week);     // la racha perdona un día por semana
                (M.list || []).forEach(keep);
                M.day = today; M.list = this._daily(today); M.rerolled = false; M.rerolls = 0;
            }
            if (M.week !== week || !M.weekly) { keep(M.weekly); M.week = week; M.weekly = this._weekly(week); }
            if (M.unclaimed.length > 12) M.unclaimed = M.unclaimed.slice(-12);
            return M;
        },
        missions() {
            const M = this.ensureMissions(); if (!M) return null;
            return { daily: M.list, weekly: M.weekly, streak: M.streak, rerolls: M.rerolls, rerollsLeft: Math.max(0, REROLLS_PER_DAY - M.rerolls), rerolled: M.rerolls >= REROLLS_PER_DAY,
                completed: M.completed, unclaimed: M.unclaimed };
        },
        /** Rombos de una misión (×2 en fin de semana). */
        missionRombos(m) { return MISSION_ROMBOS[m.tier] * (this.isWeekend() ? 2 : 1); },
        /** Cambia una misión diaria sin completar (hasta REROLLS_PER_DAY veces al día). */
        reroll(index) {
            const M = this.ensureMissions(); if (!M || M.rerolls >= REROLLS_PER_DAY) return false;
            const cur = M.list[index]; if (!cur || cur.done) return false;
            const next = DM.rerollMission(M.day, index, M.list, templates(), M.rerolls);
            if (!next) return false;
            M.list[index] = next;
            M.rerolls++; M.rerolled = M.rerolls >= REROLLS_PER_DAY; U().saveData();
            Nexus.bus.emit('rewards:change', { kind: 'missions' });
            return true;
        },
        _progress(m, e, done, T = templates()) {
            if (DM.progressMission(m, e, T)) {
                const M = this.data().missions; M.completed++;
                m.claimed = false;
                done.push(m);
            }
        },
        /** Misiones y metas por reclamar: [{ kind: 'daily'|'weekly'|'old'|'community', index|stage, title, rombos, items }] */
        claimable() {
            const M = this.ensureMissions(); if (!M) return [];
            const out = [];
            M.list.forEach((m, i) => { if (m.done && !m.claimed) out.push({ kind: 'daily', index: i, mission: m, title: m.text, rombos: this.missionRombos(m), items: [] }); });
            if (M.weekly && M.weekly.done && !M.weekly.claimed) out.push({ kind: 'weekly', index: 0, mission: M.weekly, title: M.weekly.text, rombos: this.missionRombos(M.weekly), items: [] });
            M.unclaimed.forEach((m, i) => out.push({ kind: 'old', index: i, mission: m, title: m.text, rombos: MISSION_ROMBOS[m.tier], items: [] }));
            for (const st of this.communityClaimable()) out.push({ kind: 'community', index: st.stage, title: `Meta de comunidad ${st.stage}: ${st.goal.toLocaleString('es-ES')} partidas`, rombos: st.rombos, items: st.items });
            return out;
        },
        pendingClaims() { return this.claimable().length; },
        /**
         * Reclama una misión (o una meta de comunidad): da sus Rombos y cosméticos y avisa para el aviso de lo conseguido.
         * → { ok, rombos, items, title, tier } | { ok: false, error }
         */
        claim(kind, index = 0) {
            const M = this.ensureMissions(); if (!M) return { ok: false, error: 'Inicia sesión.' };
            let m = null, rombos = 0, items = [], title = '', tier = '';
            if (kind === 'community') {
                const st = this.communityClaimable().find(x => x.stage === +index);
                if (!st) return { ok: false, error: 'Esa meta no se puede reclamar.' };
                const r = this.data(); r.community.push(`${st.season}:${st.stage}`);
                rombos = this.earn(st.rombos, `Meta de comunidad ${st.stage}`);
                items = st.items.map(id => this.grant(id, 'Meta de comunidad')).filter(Boolean);
                title = `Meta de comunidad ${st.stage}`; tier = 'community';
            } else {
                m = kind === 'daily' ? M.list[index] : kind === 'weekly' ? M.weekly : kind === 'old' ? M.unclaimed[index] : null;
                if (!m || !m.done || m.claimed) return { ok: false, error: 'Esa misión no está por reclamar.' };
                rombos = this.earn(MISSION_ROMBOS[m.tier], `Misión: ${m.text}`, { double: kind !== 'old' });
                if (kind === 'old') M.unclaimed.splice(index, 1); else m.claimed = true;
                title = m.text; tier = m.tier;
            }
            U().saveData();
            const out = { ok: true, kind, rombos, items, title, tier };
            Nexus.bus.emit('rewards:claim', out);
            Nexus.bus.emit('rewards:change', { kind: 'claim' });
            return out;
        },
        /** Reclama todo lo pendiente de una vez. → { ok, rombos, items, count } */
        claimAll() {
            let rombos = 0, items = [], count = 0;
            for (let guard = 0; guard < 40; guard++) {
                const c = this.claimable()[0]; if (!c) break;
                const r = this.claim(c.kind, c.index); if (!r.ok) break;
                rombos += r.rombos; items = items.concat(r.items); count++;
            }
            return { ok: count > 0, rombos, items, count };
        },
        /** Sin premios: la racha diaria es la de Nexito (services/pet.js). Este contador sólo alimenta el logro «Disciplina». */
        _streakUpdate() {
            const M = this.data().missions;
            return DM.streakAfterAllDone(M.streak, M.list, keyOf(), weekKey());
        },

        // ── Tras cada partida ───────────────────────────────
        /** Actualiza contadores, misiones, temporada y eventos. Devuelve lo que se completó para el modal. */
        onGame(e) {
            const r = this.data(); if (!r) return null;
            const today = keyOf(new Date(e.at)), d = new Date(e.at);
            // Contadores del día y de los logros secretos
            if (r.today.key !== today) r.today = { key: today, played: 0, games: [], records: [] };
            r.today.played++;
            if (!r.today.games.includes(e.game)) r.today.games.push(e.game);
            if (e.record && !r.today.records.includes(e.game)) r.today.records.push(e.game);
            if (A().isNight && A().isNight(e.at) && !r.nights.includes(today)) { r.nights.push(today); if (r.nights.length > 31) r.nights.shift(); }
            if (!e.endless && !e.won) { r.losing++; r.lostBefore = 0; }
            else if (e.won) { r.lostBefore = r.losing; r.losing = 0; }
            if (e.score === 0) r.zeroes++;
            if (d.getDay() === 6) r.lastSat = today;
            if (d.getDay() === 0 && r.lastSat && daysBetween(r.lastSat, today) === 1) r.weekendBoth = true;
            // Eventos de temporada (Halloween, Navidad…)
            for (const def of A().all()) {
                if (!def.window || !A().inWindow(def.window, e.at)) continue;
                const ev = r.events[def.window.event] = r.events[def.window.event] || { played: 0, wins: {}, at: 0 };
                if (ev.at === e.at) continue;
                ev.at = e.at; ev.played++;
                if (e.won) { const col = colOf(e.game); ev.wins[col] = (ev.wins[col] || 0) + 1; }
            }
            // Partidas del periodo (meta de comunidad)
            this.ensureSeason(); r.season.played++;
            // Misiones
            this.ensureMissions();
            const done = [];
            const T = templates();
            r.missions.list.forEach(m => this._progress(m, e, done, T));
            if (r.missions.weekly) this._progress(r.missions.weekly, e, done, T);
            this._streakUpdate();
            if (done.length) Nexus.bus.emit('rewards:missions', { done });
            return { done };
        },

        // ── Seguir un logro y escaparate ────────────────────
        tracked() { const r = this.data(); return r ? r.tracked || '' : ''; },
        track(id) { const r = this.data(); if (!r) return; r.tracked = r.tracked === id ? '' : id; U().saveData(); Nexus.bus.emit('rewards:change', { kind: 'track' }); return r.tracked; },
        showcase() { const r = this.data(); return r ? r.showcase.filter(id => A().isUnlocked(id)).slice(0, 3) : []; },
        toggleShowcase(id) {
            const r = this.data(); if (!r || !A().isUnlocked(id)) return false;
            const i = r.showcase.indexOf(id);
            if (i >= 0) r.showcase.splice(i, 1);
            else { if (r.showcase.length >= 3) r.showcase.shift(); r.showcase.push(id); }
            U().saveData(); Nexus.bus.emit('rewards:change', { kind: 'showcase' }); Nexus.bus.emit('user:update', U().current());
            return r.showcase.includes(id);
        },

        // ── Meta de comunidad ───────────────────────────────
        // Por etapas (packages/domain/missions.mjs → COMMUNITY_GOALS): al alcanzar una aparece la siguiente. Quien haya
        // jugado esta temporada puede reclamar cada etapa alcanzada (se apunta «temporada:etapa» en rewards.community).
        _communityTotal: null, _communityNotified: 0,
        /** total: partidas de la temporada entre todos (lo calcula el ranking). */
        community(total) {
            if (typeof total === 'number') this._communityTotal = total;
            const t = this._communityTotal || 0, s = seasonOf(), st = DM.communityStage(t);
            // Aviso una vez por etapa nueva que se puede reclamar
            const ready = this.communityClaimable().map(x => x.stage), top = ready.length ? Math.max(...ready) : 0;
            if (top && top !== this._communityNotified) {
                this._communityNotified = top;
                Nexus.bus.emit('rewards:claimable', { kind: 'community', stage: top });
                Nexus.bus.emit('rewards:change', { kind: 'community' });
            }
            return { total: t, goal: st.goal, from: st.from, stage: st.stage, last: st.last, reached: st.reached.length > 0, stages: st.reached, season: s.id, known: this._communityTotal !== null };
        },
        /** Etapas alcanzadas esta temporada que aún no ha reclamado (si ha jugado esta temporada). */
        communityClaimable() {
            const r = this.data(); if (!r || this._communityTotal === null) return [];
            const s = seasonOf();
            if (!r.season || r.season.id !== s.id || !(r.season.played > 0)) return [];
            const got = new Set((r.community || []).map(x => (typeof x === 'number' ? `${x}:1` : String(x))));
            return DM.communityStage(this._communityTotal).reached.filter(n => !got.has(`${s.id}:${n}`))
                .map(n => ({ season: s.id, stage: n, goal: COMMUNITY_GOALS[n - 1].goal, rombos: COMMUNITY_GOALS[n - 1].rombos, items: COMMUNITY_GOALS[n - 1].items }));
        },

        /** Al iniciar sesión: renueva misiones y el periodo de comunidad, entrega rangos pendientes y aplica los cosméticos. */
        sync() {
            const r = this.data(); if (!r) return;
            r.points = A().points();
            if (this.migrate()) U().saveData();
            this.ensureMissions(); this.ensureSeason(); this.checkRanks();
        }
    };

    // ── Carga del catálogo desde la base de datos ──────────
    const PREFIX = { frame: 'fr-', title: 't-', banner: 'bn-', avatar: 'av:rw-', 'pet-hat': 'nx-', 'pet-glasses': 'nx-', 'pet-scarf': 'nx-', 'pet-dome': 'nx-' };
    const HEX = /^#[0-9a-fA-F]{6}$/, IMG = /^(?:data:image\/(?:png|webp|jpeg|gif);base64,[A-Za-z0-9+/]+=*|https:\/\/[A-Za-z0-9._~:/?#@!$&()*+,;=%-]{4,400})$/;
    const CAT_KEY = 'nexus:cosmetics';
    let loadedSig = '';
    let loadedAt = 0;               // updatedAt del catálogo aplicado (la copia de respaldo sólo entra si es más nueva)
    /** Aplica un catálogo { items:[…], retired:{…}, svg:{id: texto} } (el de la base de datos). */
    function applyBundle(b) {
        if (!b || typeof b !== 'object' || !Array.isArray(b.items) || !b.items.length) return false;
        const sig = b.version || ((b.updatedAt || 0) + ':' + b.items.length + ':' + JSON.stringify(b.items).length + ':' + JSON.stringify(b.svg || {}).length);
        if (sig === loadedSig) return false;
        loadedSig = sig;
        loadedAt = Math.max(0, +b.updatedAt || 0);
        const list = [];
        for (const x of b.items) {
            if (!x || typeof x !== 'object' || !PREFIX[x.kind] || !String(x.id || '').startsWith(PREFIX[x.kind])) continue;
            const o = { id: x.id, kind: x.kind, name: String(x.name || x.id).slice(0, 40), desc: String(x.desc || '').slice(0, 160), price: Math.max(0, Math.floor(+x.price || 0)) };
            if (x.exclusive) o.exclusive = true;
            else if (x.shop === false) o.shop = false;
            if (x.earn) o.earn = true;
            if (x.roulette) o.roulette = true;
            if (typeof x.icon === 'string' && /^[a-zA-Z][a-zA-Z0-9]{1,30}$/.test(x.icon)) o.icon = x.icon;
            if (typeof x.tone === 'string' && /^[a-z]{2,12}$/.test(x.tone)) o.tone = x.tone;
            const colors = Array.isArray(x.colors) ? x.colors.filter(c => HEX.test(c)) : [];
            if (colors.length) o.colors = colors.slice(0, 5);
            if (typeof x.pattern === 'string') o.pattern = x.pattern;
            if (typeof x.css === 'string' && !/[<@\\]/.test(x.css)) o.css = x.css;
            if (x.dome && Array.isArray(x.dome.glass) && Array.isArray(x.dome.base)) o.dome = { glass: x.dome.glass.filter(c => HEX.test(c)).slice(0, 4), base: x.dome.base.filter(c => HEX.test(c)).slice(0, 5) };
            if (typeof x.image === 'string' && IMG.test(x.image)) o.image = x.image;
            if (x.fit && typeof x.fit === 'object') o.fit = { x: +x.fit.x || 0, y: +x.fit.y || 0, s: +x.fit.s || 1 };
            // Imagen de Nexito subida desde el panel (WebP en la base de datos, por su sha): la sirve /app/nximg
            if (/^[0-9a-f]{40}$/.test(x.img || '')) o.img = x.img;
            if (/^[0-9a-f]{40}$/.test(x.imgFront || '')) o.imgFront = x.imgFront;
            if (x.nest && typeof x.nest === 'object' && [x.nest.x, x.nest.y, x.nest.s].every(v => Number.isFinite(+v))) o.nest = { x: +x.nest.x, y: +x.nest.y, s: +x.nest.s };
            // Dibujo propio (cosmetics/svg/<id>.svg): el icono de los títulos y los SVG de Nexito
            if (typeof x.svg === 'string' && /^svg\/[a-z0-9:_-]+\.svg$/i.test(x.svg)) o.svg = x.svg;
            if (x.custom) o.custom = true;
            list.push(o);
        }
        if (!list.length) return false;
        CATALOG.length = 0; CATALOG.push(...list);
        BY_ID.clear(); for (const c of list) BY_ID.set(c.id, c);
        for (const k of Object.keys(RETIRED)) delete RETIRED[k];
        for (const [id, v] of Object.entries(b.retired || {})) RETIRED[id] = typeof v === 'string' ? v : Math.max(0, Math.floor(+v || 0));
        // Ruletas: las de la base de datos o, con un catálogo anterior, la Ruleta de títulos (títulos con roulette)
        ROULETTES.length = 0;
        if (Array.isArray(b.roulettes)) {
            for (const r of b.roulettes) {
                if (!r || typeof r !== 'object' || !/^[a-z0-9-]{2,40}$/.test(r.id || '')) continue;
                const items = (Array.isArray(r.items) ? r.items : []).filter(x => x && BY_ID.has(x.id)).map(x => ({ id: x.id, weight: Math.max(1, +x.weight || 1) }));
                if (items.length) ROULETTES.push({ id: r.id, name: String(r.name || 'Ruleta').slice(0, 40), desc: String(r.desc || '').slice(0, 160), items, cost: Math.max(0, Math.floor(+r.cost || 0)), spins: Math.max(1, Math.floor(+r.spins || 1)), startsAt: +r.startsAt || 0, endsAt: +r.endsAt || 0 });
            }
        } else {
            const old = list.filter(c => c.roulette);
            old.forEach(c => { c.exclusive = true; delete c.earn; });
            if (old.length) ROULETTES.push({ id: LEGACY_RID, name: 'Ruleta de títulos', desc: 'Un giro gratis por cuenta: te tocará uno de estos títulos exclusivos.', items: old.map(c => ({ id: c.id, weight: 1 })), cost: 0, spins: 1, startsAt: 0, endsAt: 0 });
        }
        ROULETTE.length = 0; const legacy = ROULETTES.find(r => r.id === LEGACY_RID); if (legacy) ROULETTE.push(...legacy.items.map(x => x.id));
        PACKS.length = 0;
        for (const p of Array.isArray(b.packs) ? b.packs : []) {
            if (!p || typeof p !== 'object' || !/^[a-z0-9-]{2,40}$/.test(p.id || '')) continue;
            const items = (Array.isArray(p.items) ? p.items : []).filter(x => typeof x === 'string' && BY_ID.has(x) && (BY_ID.get(x).price || 0) > 0 && !BY_ID.get(x).exclusive).slice(0, DE.PACK_MAX);
            const colors = (Array.isArray(p.colors) ? p.colors : []).filter(c => HEX.test(c)).slice(0, 2);
            const img = typeof p.img === 'string' && /^[0-9a-f]{40}$/.test(p.img) ? p.img : '';
            if (items.length >= DE.PACK_MIN) PACKS.push({ id: p.id, name: String(p.name || 'Paquete').slice(0, 40), bg: p.bg === 'image' && img ? 'image' : 'colors', colors: colors.length === 2 ? colors : ['#7B4DFF', '#3DE0F5'], img, items,
                startsAt: Math.max(0, Math.floor(+p.startsAt || 0)), endsAt: Math.max(0, Math.floor(+p.endsAt || 0)) });
        }
        // Logros de la base de datos (cambios del panel y logros nuevos): services/achievements.js
        if (A() && A().applyDb) A().applyDb(Array.isArray(b.achievements) ? b.achievements : []);
        BANNERS = Array.isArray(b.banners) ? b.banners.filter(x => x && /^[a-z0-9-]{2,24}$/.test(x.id || '') && typeof x.html === 'string') : null;
        SVG.clear(); for (const [id, s] of Object.entries(b.svg || {})) if (typeof s === 'string' && BY_ID.has(id)) SVG.set(id, s);
        // Iconos de perfil de serie (también en la base de datos: avatars/catalog.json)
        if (b.avatars && Nexus.services.avatars && Nexus.services.avatars.applyDb) Nexus.services.avatars.applyDb(b.avatars);
        // Iconos de recompensa: sólo los que siguen en el catálogo y en el orden elegido en el panel
        if (Nexus.services.avatars && Nexus.services.avatars.syncRewards) Nexus.services.avatars.syncRewards(list.filter(c => c.kind === 'avatar').map(c => ({ id: String(c.id).slice(3), name: c.name, image: c.image })));
        Nexus.bus.emit('rewards:catalog', { count: list.length });
        return true;
    }
    Rewards.svg = (id) => SVG.get(id) || '';
    /** Banners de Inicio de la base de datos (o null). */
    Rewards.banners = () => BANNERS;
    /** Aplica el catálogo recibido, lo guarda para la próxima vez y revisa la cuenta (retirados). */
    Rewards.applyBundle = (b, { save = true } = {}) => {
        if (!applyBundle(b)) return false;
        try { if (save && typeof localStorage !== 'undefined') localStorage.setItem(CAT_KEY, JSON.stringify(b)); } catch (e) { /* lleno o privado */ }
        if (Rewards.data()) { if (Rewards.migrate()) U().saveData(); }
        Nexus.bus.emit('rewards:change', { kind: 'catalog' });
        return true;
    };
    /**
     * Pide el catálogo a la base de datos (vía Worker) sólo si hace falta: se guarda en este navegador con su versión
     * y se comprueba al cargar, cada 5 min con la web abierta mandando ?v=<versión>; si no cambió, el
     * servidor responde { unchanged } y no se descarga nada. force: comprobar ya (p. ej. al abrir la tienda).
     */
    const CHECK_KEY = 'nexus:cosmetics:checked', CHECK_EVERY = 5 * 60 * 1000;
    let checking = null;
    Rewards.loadCatalog = (force = false) => {
        // Comandos del servidor en el propio sitio (/app, ver core/backend.js). Sin respuesta se sigue con lo que ya hay:
        // la última copia recibida (localStorage) o la de respaldo de la web (assets/cosmetics/catalog.js)
        const API = (typeof Nexus !== 'undefined' && Nexus.backend && Nexus.backend.base) || '';
        if (typeof fetch === 'undefined') return Promise.resolve(false);
        let last = 0;
        try { last = +sessionStorage.getItem(CHECK_KEY) || 0; } catch (e) { /* sin sessionStorage */ }
        if (!force && Date.now() - last < CHECK_EVERY) return Promise.resolve(false);
        if (force && Date.now() - last < 5000) return Promise.resolve(false);
        if (checking) return checking;
        const have = loadedSig && !loadedSig.includes(':') ? loadedSig : '';
        checking = (async () => {
            try {
                if (!API) return false;
                // Si el servidor no contesta en 8 s (red que lo bloquea), se sigue con la copia que ya hay
                const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
                const timer = ctl ? setTimeout(() => ctl.abort(), 8000) : 0;
                let res;
                try { res = await fetch(API + '/cosmetics' + (have ? '?v=' + encodeURIComponent(have) : ''), { cache: 'no-cache', signal: ctl ? ctl.signal : undefined }); }
                finally { clearTimeout(timer); }
                if (!res.ok) return false;
                const j = await res.json();
                try { sessionStorage.setItem(CHECK_KEY, String(Date.now())); } catch (e) { /* sin sessionStorage */ }
                return j.unchanged ? false : Rewards.applyBundle(j);
            } catch (e) { return false; } finally { checking = null; }
        })();
        return checking;
    };
    // Arranque: última copia recibida de la base de datos → si no hay, la copia de respaldo de la web
    {
        let cached = null;
        try { cached = typeof localStorage !== 'undefined' ? JSON.parse(localStorage.getItem(CAT_KEY) || 'null') : null; } catch (e) { /* dañada */ }
        const backup = typeof window !== 'undefined' ? window.NEXUS_COSMETICS : (typeof NEXUS_COSMETICS !== 'undefined' ? NEXUS_COSMETICS : null);
        if (!applyBundle(cached)) applyBundle(backup);
        if (typeof localStorage !== 'undefined') {
            setTimeout(() => Rewards.loadCatalog(true), 0);     // al cargar la web: siempre se mira si hay versión nueva
            setInterval(() => Rewards.loadCatalog(), 5 * 60 * 1000);
        }
    }

    Nexus.services.rewards = Rewards;
    if (A() && A().setColOf) A().setColOf((g) => { try { return colOf(g); } catch (e) { return ''; } });
    Nexus.bus.on('user:login', () => setTimeout(() => Rewards.sync(), 0));
    Nexus.bus.on('progress:update', () => { if (Rewards.checkRanks().length) U().saveData(); });
})();
