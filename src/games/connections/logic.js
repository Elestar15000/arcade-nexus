import { Nexus } from '../../core/namespace.js';
import { connectionsBank } from './bank.js';
/* ============================================================
   NEXUS ARCADE · games/connections/logic.js
   Reglas de Conexiones, sin interfaz (se prueban en Node).
   7 colecciones de 7 cartas. La mesa son 4 montones (boca abajo salvo
   la última carta) y un mazo que se puede repasar sin límite. Una carta
   va a un hueco de colección (vacío = la abre) o sobre otra del mismo
   tema. Con 7, la colección se descarta y el hueco queda libre.

   Estado: { cards: [{ w, g }], groups: [{ name, words }], cols: [{ down: [id], up: [id] }],
             deck: [id], waste: [id], slots: [{ g, ids } | null], done: [g], left }
   `up` es siempre una pila de un solo tema: se mueve entera.
   ============================================================ */
(function () {
    'use strict';
    const N = 7;
    /** De dónde salen las colecciones y cómo se reparte. name: cuántas cartas hacen falta para ver el tema (0 = al completarla). */
    const LEVELS = {
        facil:   { mix: { F: 7 },       cols: [4, 5, 6, 7],  slots: 4, lives: 7, undos: 5, hints: 4, name: 2 },      // con 4 huecos y 4 montones nunca falta sitio
        medio:   { mix: { F: 2, M: 5 }, cols: [4, 5, 6, 7],  slots: 3, lives: 5, undos: 3, hints: 3, name: 4 },
        dificil: { mix: { M: 2, D: 5 }, cols: [7, 8, 9, 10], slots: 3, lives: 4, undos: 2, hints: 2, name: 0 },
        diario:  { mix: { F: 3, M: 4 }, cols: [5, 6, 7, 8],  slots: 3, lives: 5, undos: 3, hints: 2, name: 4 }
    };

    /** Elige 7 colecciones compatibles entre sí. */
    function choose(r, mix) {
        const { CATS, compatible } = connectionsBank;
        const plan = Object.entries(mix).flatMap(([lv, n]) => Array(n).fill(lv));
        for (let t = 0; t < 400; t++) {
            const out = [];
            for (const lv of r.shuffle(plan)) {
                const opts = CATS.filter(c => c.lv === lv && out.every(x => compatible(x, c)));
                if (!opts.length) break;
                out.push(r.pick(opts));
            }
            if (out.length === N) return out;
        }
        throw new Error('[conexiones] no salen 7 colecciones compatibles');
    }

    /** Reparto con solución garantizada. */
    function deal(r, level) {
        const L = LEVELS[level], cats = choose(r, L.mix);
        const groups = cats.map(c => ({ id: c.id, name: c.name, words: r.sample(c.words, N) }));
        const cards = groups.flatMap((g, k) => g.words.map(w => ({ w, g: k })));
        for (let t = 0; t < 500; t++) {
            const ids = r.shuffle(cards.map((_, i) => i)), cols = [];
            for (const n of L.cols) { const c = ids.splice(0, n); cols.push({ up: [c.pop()], down: c }); }
            const st = { cards, groups, cols, deck: ids, waste: [], slots: Array(L.slots).fill(null), done: [] };
            if (solve(st)) return st;
        }
        throw new Error('[conexiones] sin reparto con solución');
    }

    // ── Movimientos ─────────────────────────────────────────
    const topG = (st, col) => (col.up.length ? st.cards[col.up[0]].g : -1);
    /** Cartas que se mueven desde un origen: { t: 'waste' } o { t: 'col', i }. */
    const source = (st, from) => (from.t === 'waste' ? st.waste.slice(-1) : from.t === 'col' && st.cols[from.i] ? st.cols[from.i].up.slice() : []);
    /** Qué pasaría: 'ok', 'miss' (no es del tema), 'open' (ese tema ya tiene otro hueco) o null (movimiento sin sentido). */
    function check(st, from, to) {
        const ids = source(st, from); if (!ids.length) return null;
        const g = st.cards[ids[0]].g;
        if (to.t === 'slot') { if (to.i >= st.slots.length) return null; const s = st.slots[to.i]; return !s ? (st.slots.some(x => x && x.g === g) ? 'open' : 'ok') : s.g === g ? 'ok' : 'miss'; }
        if (to.t === 'col') {
            if (from.t === 'col' && from.i === to.i) return null;
            const c = st.cols[to.i]; if (!c) return null;
            if (!c.up.length) return from.t === 'col' && !st.cols[from.i].down.length ? null : 'ok';
            return topG(st, c) === g ? 'ok' : 'miss';
        }
        return null;
    }
    /** Aplica un movimiento ya comprobado. Devuelve { flipped: columna | -1, completed: grupo | -1 }. */
    function move(st, from, to) {
        const ids = source(st, from), g = st.cards[ids[0]].g; let flipped = -1, completed = -1;
        if (from.t === 'waste') st.waste.pop();
        else { const c = st.cols[from.i]; c.up = []; if (c.down.length) { c.up = [c.down.pop()]; flipped = from.i; } }
        if (to.t === 'col') st.cols[to.i].up.push(...ids);
        else {
            const s = st.slots[to.i] || (st.slots[to.i] = { g, ids: [] }); s.ids.push(...ids);
            if (s.ids.length === N) { st.slots[to.i] = null; st.done.push(g); completed = g; }
        }
        return { flipped, completed };
    }
    /** Roba del mazo; si está vacío, le da la vuelta. */
    function draw(st) {
        if (st.deck.length) { st.waste.push(st.deck.pop()); return 'draw'; }
        if (st.waste.length) { st.deck = st.waste.reverse(); st.waste = []; return 'recycle'; }
        return null;
    }
    const won = (st) => st.done.length === N;

    // ── Solucionador ────────────────────────────────────────
    /* Todo lo del mazo está siempre a mano, así que sólo hay tres decisiones: qué tema abrir, qué pila juntar con otra y qué pila llevar
       a un montón vacío. Meter cartas en su colección abierta nunca perjudica: se hace siempre. */
    function pack(st) {
        const G = (id) => st.cards[id].g, deck = Array(N).fill(0), got = Array(N).fill(0);
        st.deck.concat(st.waste).forEach(id => deck[G(id)]++);
        let open = 0, done = 0; st.slots.forEach(s => { if (s) { open |= 1 << s.g; got[s.g] = s.ids.length; } }); st.done.forEach(g => { done |= 1 << g; });
        return { cols: st.cols.map(c => ({ g: topG(st, c), n: c.up.length, down: c.down.map(G) })), deck, got, open, done, slots: st.slots.length };
    }
    const flip = (c) => { if (c.down.length) { c.g = c.down.pop(); c.n = 1; } else { c.g = -1; c.n = 0; } };
    const bits = (x) => { let n = 0; while (x) { n += x & 1; x >>= 1; } return n; };
    function settle(s) {
        for (let again = true; again;) {
            again = false;
            for (const c of s.cols) while (c.g >= 0 && s.open >> c.g & 1) { s.got[c.g] += c.n; flip(c); again = true; }
            for (let g = 0; g < N; g++) if (s.open >> g & 1) {
                if (s.deck[g]) { s.got[g] += s.deck[g]; s.deck[g] = 0; }
                if (s.got[g] === N) { s.open &= ~(1 << g); s.done |= 1 << g; again = true; }
            }
        }
        return s;
    }
    function options(s) {
        const out = [];
        for (let i = 0; i < s.cols.length; i++) for (let j = 0; j < s.cols.length; j++) if (i !== j && s.cols[i].g >= 0 && s.cols[i].g === s.cols[j].g) out.push({ k: 'join', i, j });
        const empty = s.cols.findIndex(c => c.g < 0);
        if (empty >= 0) s.cols.forEach((c, i) => { if (c.g >= 0 && c.down.length) out.push({ k: 'join', i, j: empty }); });
        if (bits(s.open) < s.slots) for (let g = 0; g < N; g++) if (!(s.done >> g & 1) && !(s.open >> g & 1) && (s.deck[g] || s.cols.some(c => c.g === g))) out.push({ k: 'open', g });
        return out;
    }
    const copy = (s) => ({ cols: s.cols.map(c => ({ g: c.g, n: c.n, down: c.down.slice() })), deck: s.deck.slice(), got: s.got.slice(), open: s.open, done: s.done, slots: s.slots });
    function apply(s, o) {
        const n = copy(s);
        if (o.k === 'open') n.open |= 1 << o.g;
        else { const a = n.cols[o.i], b = n.cols[o.j]; b.g = a.g; b.n += a.n; flip(a); }
        return settle(n);
    }
    /** Primera decisión de una partida ganadora ({} si ya va sola) o null si desde aquí no se puede ganar. */
    function solve(st) {
        const seen = new Set(), ALL = (1 << N) - 1;
        const key = (s) => s.cols.map(c => c.down.length + ':' + c.g).sort().join() + '|' + s.open + '|' + s.done;
        let budget = 60000;
        const go = (s) => {
            if (s.done === ALL) return {};
            const k = key(s); if (seen.has(k) || !budget--) return null; seen.add(k);
            for (const o of options(s)) if (go(apply(s, o))) return o;
            return null;
        };
        return go(settle(pack(st)));
    }
    /** Pista concreta: { from?, to?, deck? } (deck: lo que hace falta está en el mazo) o null si no hay salida. */
    function hint(st) {
        const w = st.waste.length ? st.cards[st.waste[st.waste.length - 1]].g : -1;
        const slotOf = (g) => st.slots.findIndex(s => s && s.g === g);
        const src = (g) => { const i = st.cols.findIndex(c => topG(st, c) === g); return i >= 0 ? { t: 'col', i } : w === g ? { t: 'waste' } : null; };
        for (let g = 0; g < N; g++) if (slotOf(g) >= 0 && src(g)) return { from: src(g), to: { t: 'slot', i: slotOf(g) } };
        const best = solve(st); if (!best) return null;
        const inDeck = st.deck.concat(st.waste).find(id => slotOf(st.cards[id].g) >= 0);
        if (inDeck !== undefined) return { deck: st.cards[inDeck].g };
        if (best.k === 'join') return { from: { t: 'col', i: best.i }, to: { t: 'col', i: best.j } };
        const f = src(best.g); return f ? { from: f, to: { t: 'slot', i: st.slots.indexOf(null) } } : { deck: best.g };
    }
    /** ¿Queda alguna jugada que haga avanzar la partida? (sin contar dar vueltas al mazo) */
    function stuck(st) {
        const s = pack(st), before = JSON.stringify([s.cols, s.deck]); settle(s);
        return JSON.stringify([s.cols, s.deck]) === before && !options(s).length && s.done !== (1 << N) - 1;
    }

    Nexus.games.connectionsLogic = { N, LEVELS, choose, deal, source, check, move, draw, won, solve, hint, stuck, topG };
})();
export const connectionsLogic = Nexus.games.connectionsLogic;
