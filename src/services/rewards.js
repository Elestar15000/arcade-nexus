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
(function () {
    'use strict';

    const { dayKey, daysBetween } = Nexus.util;
    const U = () => Nexus.services.users;
    const A = () => Nexus.services.achievements;

    const DAILY_CAP = 3000;            // Rombos máximos por día (salvo compras)
    const SEASON_DAYS = 42;            // periodo de la meta de comunidad
    const SEASON_EPOCH = '2026-11-02'; // lunes en que empieza la temporada 1
    const COMMUNITY_GOAL = 2000;       // partidas entre todos por temporada

    // ── Utilidades de fechas y azar con semilla ──────────────
    const keyOf = (d) => dayKey(d);
    const weekKey = (d = new Date()) => { const x = new Date(d); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); return keyOf(x); };
    const addDays = (k, n) => { const [y, m, dd] = k.split('-').map(Number); const x = new Date(y, m - 1, dd + n); return keyOf(x); };
    const isWeekend = (d = new Date()) => d.getDay() === 0 || d.getDay() === 6;
    function rng(seed) {
        let h = 1779033703 ^ seed.length;
        for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
        let a = h >>> 0;
        return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }
    const pick = (r, list) => list[Math.floor(r() * list.length)];
    function seasonOf(d = new Date()) {
        const days = daysBetween(SEASON_EPOCH, keyOf(d));
        const id = Math.max(1, Math.floor(Math.max(0, days) / SEASON_DAYS) + 1);
        const start = addDays(SEASON_EPOCH, (id - 1) * SEASON_DAYS);
        return { id, start, end: addDays(start, SEASON_DAYS - 1), daysLeft: Math.max(0, SEASON_DAYS - (days - (id - 1) * SEASON_DAYS)) };
    }

    // ── Catálogo de cosméticos (viene de la BASE DE DATOS) ──
    // Los cosméticos ya no están en el código: se guardan en el repo de datos (cosmetics/catalog.json
    // + cosmetics/svg/<id>.svg) y el Worker los sirve en GET /api/cosmetics. Mientras llega (o sin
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
    const GROUPS = [
        { id: 'player', name: 'Jugador', icon: '👤', kinds: ['frame', 'title', 'banner', 'avatar'] },
        { id: 'pet', name: 'Nexito', icon: '💛', kinds: ['pet-hat', 'pet-glasses', 'pet-scarf', 'pet-dome'] }
    ];
    /** Retirados (id → id que lo sustituye o Rombos de reembolso): también vienen de la base de datos. */
    const RETIRED = {};
    /** Ruletas de la Tienda (base de datos: shop/roulettes.json): { id, name, desc, items:[{id, weight}], cost, spins, startsAt, endsAt }. */
    const ROULETTES = [];
    const LEGACY_RID = 'titulos-2026-12';
    /** Ids de los premios de la Ruleta de títulos (compatibilidad con la versión anterior). */
    const ROULETTE = [];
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

    // ── Rangos ──────────────────────────────────────────────
    const RANK_REWARDS = { 5: ['fr-silver'], 10: ['bn-arcade'], 15: ['fr-gold'], 20: ['av:rw-crown-neon'], 25: ['nx-cupula-espacio'], 30: ['av:rw-legend'] };

    // ── Misiones ────────────────────────────────────────────
    const isDailyMode = (e) => /diari|daily|phrase|frase/.test(e.mode || '');
    const colOf = (e) => Nexus.games.collections.of(e.game).id;
    const COLS = () => Nexus.games.collections.withGames().map(c => ({ id: c.id, name: c.name }));
    /** Plantillas: inc(evento, misión) → +n, o 'reset' para volver a 0. */
    function templates() {
        const T = [];
        const add = (tier, id, text, n, inc) => T.push({ tier, id, text, n, inc });
        add('easy', 'e_play3', 'Juega 3 partidas', 3, () => 1);
        add('easy', 'e_win1', 'Gana 1 partida', 1, (e) => (e.won ? 1 : 0));
        add('easy', 'e_daily1', 'Juega un reto diario', 1, (e) => (isDailyMode(e) ? 1 : 0));
        for (const c of COLS()) add('easy', 'e_col_' + c.id, `Juega 2 partidas de ${c.name}`, 2, (e) => (colOf(e) === c.id ? 1 : 0));
        add('medium', 'm_win3', 'Gana 3 partidas', 3, (e) => (e.won ? 1 : 0));
        add('medium', 'm_distinct3', 'Juega a 3 juegos distintos', 3, (e, m) => distinct(e, m));
        add('medium', 'm_daily2', 'Completa 2 retos diarios', 2, (e) => (isDailyMode(e) && (e.won || e.endless) ? 1 : 0));
        for (const c of COLS()) add('medium', 'm_colwin_' + c.id, `Gana 2 partidas de ${c.name}`, 2, (e) => (e.won && colOf(e) === c.id ? 1 : 0));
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
    function distinct(e, m) { m.seen = m.seen || []; if (m.seen.includes(e.game)) return 0; m.seen.push(e.game); return 1; }
    const MISSION_ROMBOS = { easy: 20, medium: 40, hard: 70, weekly: 250 };
    const TIER_LABEL = { easy: 'Fácil', medium: 'Media', hard: 'Difícil', weekly: 'Semanal' };
    const STREAK_PRIZES = { 3: 60, 7: 200, 30: 1000 };

    const Rewards = {
        CATALOG, KINDS, GROUPS, RANK_REWARDS, ROULETTE, ROULETTES, NEWS, COMMUNITY_GOAL, MISSION_ROMBOS, TIER_LABEL, STREAK_PRIZES,
        item, seasonOf, weekKey, isWeekend,

        data() { const d = U().data(); return d ? d.rewards : null; },
        balance() { const r = this.data(); return r ? r.rombos : 0; },

        // ── Rombos ──────────────────────────────────────────
        /** Suma Rombos. opts: { double } (fin de semana ×2), { silent } */
        earn(n, why, opts = {}) {
            const r = this.data(); if (!r || !(n > 0)) return 0;
            const today = keyOf();
            if (r.day.key !== today) r.day = { key: today, earned: 0 };
            if (opts.double && isWeekend()) n *= 2;
            n = Math.max(0, Math.min(n, DAILY_CAP - r.day.earned));
            if (!n) return 0;
            r.rombos += n; r.earned += n; r.day.earned += n;
            r.log.unshift({ at: Date.now(), n, why: String(why || '').slice(0, 60) });
            if (r.log.length > 30) r.log.length = 30;
            Nexus.bus.emit('rewards:change', { kind: 'rombos', n, why });
            return n;
        },
        spend(n, why) {
            const r = this.data(); if (!r || r.rombos < n) return false;
            r.rombos -= n; r.spent = (r.spent | 0) + n;
            r.log.unshift({ at: Date.now(), n: -n, why: String(why || '').slice(0, 60) });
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
                else if (to > 0) { r.rombos += to; r.earned += to; r.log.unshift({ at: Date.now(), n: to, why: 'Reembolso: cosmético retirado' }); }
            }
            // Del pase de temporada retirado sólo queda el periodo de la meta de comunidad
            if (r.season && ('earned' in r.season || 'level' in r.season)) { r.season = { id: r.season.id | 0, played: r.season.played | 0 }; changed = true; }
            for (const k of Object.keys(eq)) if (!KINDS[k] || (eq[k] && (!c.owned.includes(eq[k]) || (item(eq[k]) || {}).kind !== k))) { delete eq[k]; changed = true; }
            if (r.log.length > 30) r.log.length = 30;
            return changed;
        },

        // ── Logros, Maestría y rangos ───────────────────────
        onAchievement(def) {
            const r = this.data(); if (r) r.points = A().points();
            this.earn(def.rombos, `Logro: ${def.name}`, { double: true });
            if (def.reward) this.grant(def.reward, def.name);
        },
        checkMastery(unlocked) {
            const r = this.data(); if (!r) return;
            const games = new Set(unlocked.map(d => d.game).filter(g => g !== 'general'));
            for (const g of games) {
                if (r.mastery[g] || !A().mastery(g).done) continue;
                r.mastery[g] = Date.now();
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
        roulettes(now = Date.now()) {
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
        /**
         * El giro tal y como lo hace el servidor (backend/worker.js → spinRoulette), para el modo local sin servidor.
         * Modifica rw y devuelve { id } o { error, status }.
         */
        spinOn(rw, ro, now = Date.now(), rand = Math.random) {
            if (ro.startsAt && now < ro.startsAt) return { error: 'Esta ruleta aún no ha empezado.', status: 409 };
            if (ro.endsAt && now >= ro.endsAt) return { error: 'Esta ruleta ya ha terminado.', status: 409 };
            const c = rw.cosmetics;
            rw.roulettes = rw.roulettes || {};
            if (rw.roulette && rw.roulette.id && !rw.roulettes[LEGACY_RID]) rw.roulettes[LEGACY_RID] = { n: 1, got: [rw.roulette.id], at: rw.roulette.at || 0 };
            const st = rw.roulettes[ro.id] || { n: 0, got: [], at: 0 };
            if (st.n >= ro.spins) return { error: ro.spins === 1 ? 'Ya has girado esta ruleta.' : `Ya has usado tus ${ro.spins} giros de esta ruleta.`, status: 409 };
            const pool = ro.items.filter(x => item(x.id) && !c.owned.includes(x.id));
            if (!pool.length) return { error: 'Ya tienes todos los premios de esta ruleta.', status: 409 };
            if (ro.cost > rw.rombos) return { error: `Te faltan ${ro.cost - rw.rombos} Rombos para girar.`, status: 400 };
            const total = pool.reduce((n, x) => n + x.weight, 0);
            let t = rand() * total, pick = pool[pool.length - 1];
            for (const x of pool) { if (t < x.weight) { pick = x; break; } t -= x.weight; }
            if (ro.cost) { rw.rombos -= ro.cost; rw.spent = (rw.spent | 0) + ro.cost; rw.log.unshift({ at: now, n: -ro.cost, why: `Ruleta: ${ro.name}`.slice(0, 60) }); if (rw.log.length > 30) rw.log.length = 30; }
            c.owned.push(pick.id);
            if (c.via) delete c.via[pick.id];
            rw.roulettes[ro.id] = { n: st.n + 1, got: (st.got || []).concat(pick.id).slice(-100), at: now };
            return { id: pick.id };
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
        forSale(it) { return !!(it && it.price && !it.exclusive && it.shop !== false); },
        buy(id) {
            const it = item(id), r = this.data();
            if (!it || !r || !this.forSale(it) || this.owns(id)) return { ok: false, error: this.owns(id) ? 'Ya lo tienes.' : 'No está a la venta.' };
            if (r.rombos < it.price) return { ok: false, error: `Te faltan ${it.price - r.rombos} Rombos.` };
            this.spend(it.price, `Tienda: ${it.name}`);
            this.grant(id, 'Tienda');
            U().saveData();
            return { ok: true, item: it };
        },

        // ── Misiones ────────────────────────────────────────
        _make(tpl) { return { id: tpl.id, tier: tpl.tier, text: tpl.text, n: tpl.n, prog: 0, done: false, seen: [] }; },
        _daily(day) {
            const T = templates(), r = rng('missions:' + day);
            return ['easy', 'medium', 'hard'].map(t => this._make(pick(r, T.filter(x => x.tier === t))));
        },
        _weekly(week) { const T = templates().filter(x => x.tier === 'weekly'); return this._make(pick(rng('weekly:' + week), T)); },
        /** Renueva las misiones si ha cambiado el día o la semana y cierra la racha del día anterior. */
        ensureMissions() {
            const r = this.data(); if (!r) return null;
            const M = r.missions, today = keyOf(), week = weekKey();
            if (M.day !== today) {
                const st = M.streak;
                if (st.last && st.last !== today) {
                    const gap = daysBetween(st.last, today);
                    // La racha perdona un día por semana
                    if (gap === 2 && st.freezeWeek !== week) st.freezeWeek = week;
                    else if (gap > 1) st.count = 0;
                }
                M.day = today; M.list = this._daily(today); M.rerolled = false;
            }
            if (M.week !== week || !M.weekly) { M.week = week; M.weekly = this._weekly(week); }
            return M;
        },
        missions() { const M = this.ensureMissions(); return M ? { daily: M.list, weekly: M.weekly, streak: M.streak, rerolled: M.rerolled, completed: M.completed } : null; },
        /** Cambia una misión diaria sin completar (una vez al día). */
        reroll(index) {
            const M = this.ensureMissions(); if (!M || M.rerolled) return false;
            const cur = M.list[index]; if (!cur || cur.done) return false;
            const options = templates().filter(t => t.tier === cur.tier && !M.list.some(m => m.id === t.id));
            if (!options.length) return false;
            M.list[index] = this._make(pick(rng('reroll:' + M.day + ':' + index), options));
            M.rerolled = true; U().saveData();
            Nexus.bus.emit('rewards:change', { kind: 'missions' });
            return true;
        },
        _progress(m, e, done) {
            if (m.done) return;
            const tpl = templates().find(t => t.id === m.id); if (!tpl) return;
            const v = tpl.inc(e, m);
            if (v === 'reset') m.prog = 0; else m.prog = Math.min(m.n, m.prog + (v | 0));
            if (m.prog >= m.n) {
                m.done = true;
                const M = this.data().missions; M.completed++;
                this.earn(MISSION_ROMBOS[m.tier], `Misión: ${m.text}`, { double: true });
                m.food = Nexus.services.pet ? Nexus.services.pet.giveFood(m.tier) : null;   // cada misión da una comida a Nexito
                done.push(m);
            }
        },
        _streakUpdate() {
            const M = this.data().missions, st = M.streak, today = keyOf();
            if (!M.list.length || !M.list.every(m => m.done) || st.last === today) return null;
            const gap = st.last ? daysBetween(st.last, today) : 0;
            st.count = gap === 1 || (gap === 2 && st.freezeWeek === weekKey()) ? st.count + 1 : 1;
            st.last = today; st.best = Math.max(st.best, st.count);
            // Sin premios: la racha diaria es la de Nexito (services/pet.js). Este contador sólo alimenta el logro «Disciplina».
            return st.count;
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
                if (e.won) { const col = colOf(e); ev.wins[col] = (ev.wins[col] || 0) + 1; }
            }
            // Partidas del periodo (meta de comunidad)
            this.ensureSeason(); r.season.played++;
            // Misiones
            this.ensureMissions();
            const done = [];
            r.missions.list.forEach(m => this._progress(m, e, done));
            if (r.missions.weekly) this._progress(r.missions.weekly, e, done);
            this._streakUpdate();
            // Las 3 misiones diarias rescatan la racha de Nexito si está en peligro
            const rescued = r.missions.list.length && r.missions.list.every(m => m.done) && Nexus.services.pet ? Nexus.services.pet.onAllMissions(e.at) : false;
            if (done.length) Nexus.bus.emit('rewards:missions', { done, rescued });
            return { done, rescued };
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
        /** total: partidas de la temporada entre todos (lo calcula el ranking). */
        community(total) {
            const r = this.data(), s = seasonOf();
            const reached = total >= COMMUNITY_GOAL;
            if (reached && r && r.season.played > 0 && !r.community.includes(s.id)) {
                r.community.push(s.id); this.grant('bn-comunidad', 'Meta de comunidad'); this.earn(300, 'Meta de comunidad');
                U().saveData();
            }
            return { total, goal: COMMUNITY_GOAL, reached, season: s.id };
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
    /**
     * Copia de respaldo del catálogo publicada junto a la web (GitHub Pages) por el panel de escritorio cada vez
     * que se guarda. Se usa cuando el servidor (Cloudflare Workers) no responde: redes de universidades o
     * empresas que bloquean *.workers.dev, cortes de Cloudflare en España durante el fútbol…
     */
    const MIRROR = 'assets/cosmetics/bundle.json';
    async function loadMirror() {
        if (typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return false;     // abierta como archivo: no hay copia
        try {
            const res = await fetch(MIRROR + '?t=' + Math.floor(Date.now() / 60000), { cache: 'no-cache' });
            if (!res.ok) return false;
            const j = await res.json();
            if (!j || !(+j.updatedAt > loadedAt)) return false;
            return Rewards.applyBundle(j);
        } catch (e) { return false; }
    }
    Rewards.loadMirror = loadMirror;
    let checking = null;
    Rewards.loadCatalog = (force = false) => {
        const cfg = (typeof window !== 'undefined' && window.NEXUS_CONFIG) || {};
        const API = String(cfg.API_URL || '').trim().replace(/\/+$/, '');
        if (typeof fetch === 'undefined') return Promise.resolve(false);
        let last = 0;
        try { last = +sessionStorage.getItem(CHECK_KEY) || 0; } catch (e) { /* sin sessionStorage */ }
        if (!force && Date.now() - last < CHECK_EVERY) return Promise.resolve(false);
        if (force && Date.now() - last < 5000) return Promise.resolve(false);
        if (checking) return checking;
        const have = loadedSig && !loadedSig.includes(':') ? loadedSig : '';
        checking = (async () => {
            try {
                if (!API) return await loadMirror();
                // Si el servidor no contesta en 8 s (red que lo bloquea), se usa la copia de la web
                const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
                const timer = ctl ? setTimeout(() => ctl.abort(), 8000) : 0;
                let res;
                try { res = await fetch(API + '/api/cosmetics' + (have ? '?v=' + encodeURIComponent(have) : ''), { cache: 'no-cache', signal: ctl ? ctl.signal : undefined }); }
                finally { clearTimeout(timer); }
                if (!res.ok) return await loadMirror();
                const j = await res.json();
                try { sessionStorage.setItem(CHECK_KEY, String(Date.now())); } catch (e) { /* sin sessionStorage */ }
                return j.unchanged ? false : Rewards.applyBundle(j);
            } catch (e) { return await loadMirror(); } finally { checking = null; }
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
    Nexus.bus.on('user:login', () => setTimeout(() => Rewards.sync(), 0));
    Nexus.bus.on('progress:update', () => { if (Rewards.checkRanks().length) U().saveData(); });
})();
