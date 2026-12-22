/* ============================================================
   NEXUS ARCADE · games/parchis/logic.js — Reglas del parchís
   (reglamento clásico español) para tablero de 4 o de 6 colores.
   Compatible con TableSession (cartas/table.js): setup, validate,
   apply, step, turn, view, bot.

   Tablero: 17 casillas por brazo → 68 (4 colores) o 102 (6).
     · Salida del color c: 17c + 5. Entrada a su pasillo: 17c
       (la del primer color es la última, 68 o 102).
     · Seguros: casillas 17k, 17k + 5 y 17k + 12.
     · Pasillo de 7 casillas y la meta (exacta).
   Ficha: p = -1 en casa; 0 … E en el recorrido común (0 = salida,
   E = entrada); E+1 … E+7 en el pasillo; FIN = E + 8 en la meta.
   Reglas:
     · Un 5 saca ficha de casa (obligatorio si se puede). Si en la
       salida hay dos fichas y alguna es rival, se come la última
       que llegó.
     · El 6 repite tirada; si no queda ninguna ficha en casa vale 7.
       Con un 6 hay que abrir barrera si se puede. Tres 6 seguidos:
       la última ficha movida vuelve a casa (si no está en el
       pasillo) y se pasa el turno.
     · Comer (casilla normal con una ficha rival) premia con 20
       casillas para cualquier ficha; llegar a la meta, con 10.
     · Barrera: dos fichas del mismo color en una casilla; nadie
       la puede cruzar. Máximo dos fichas por casilla. La barrera que
       se abre con un 6 no se puede volver a formar con las mismas dos
       fichas en el mismo turno. En el pasillo no hay barreras (sólo el
       límite de dos fichas por casilla).
     · Empieza quien saca más en una tirada inicial (los empates
       vuelven a tirar).
     · Gana quien mete antes sus cuatro fichas; con «hasta el final»
       se sigue jugando por los demás puestos.
   Con DOS DADOS (opts.dice = 2):
     · Cada dado se juega por separado y en el orden que se quiera
       (una ficha puede usar los dos: avanza en dos tramos).
     · Se sale con un 5 en un dado o con dos dados que sumen 5
       (gasta los dos); con dobles 5 salen dos fichas. Salir es
       obligatorio si se puede.
     · Dobles: se vuelve a tirar y, si tienes barrera, el primer
       movimiento debe abrirla. Tres dobles seguidos: la última ficha
       movida vuelve a casa (salvo en el pasillo) y se pierde el turno.
     · Hay que usar los dos dados si se puede; si sólo cabe uno, el
       mayor. El 6 no vale 7. Los premios (+20, +10) se cuentan al
       terminar los dos dados. Empieza quien más suma en la tirada
       inicial.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
(function () {
    'use strict';

    const ARM = 17, TOKENS = 4;
    const COLORS = [
        { id: 'yellow', name: 'Amarillo', hex: '#facc15', dark: '#a16207' },
        { id: 'blue', name: 'Azul', hex: '#3b82f6', dark: '#1e3a8a' },
        { id: 'red', name: 'Rojo', hex: '#ef4444', dark: '#7f1d1d' },
        { id: 'green', name: 'Verde', hex: '#22c55e', dark: '#14532d' },
        { id: 'purple', name: 'Morado', hex: '#a855f7', dark: '#581c87' },
        { id: 'orange', name: 'Naranja', hex: '#f97316', dark: '#7c2d12' }
    ];
    const LEVELS = ['easy', 'normal', 'hard'];

    const geo = (size) => { const track = ARM * size, E = track - 5; return { size, track, E, FIN: E + 8 }; };
    const exitSq = (c) => ARM * c + 5;
    /** Casilla del recorrido común (1 … track) de una ficha del color c con progreso p (0 … E). */
    const square = (g, c, p) => ((exitSq(c) - 1 + p) % g.track) + 1;
    const isSafe = (sq) => [0, 5, 12].includes(sq % ARM);

    function rng(st) {
        // mulberry32 con el estado dentro de la partida (se puede guardar y reanudar)
        let t = (st.rs = (st.rs + 0x6D2B79F5) >>> 0);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    // ── Partida ─────────────────────────────────────────────
    /** opts: { size: 4|6, colors: [color de cada asiento] (orden de colores = orden de turno), level, seed } */
    function setup(n, names, kinds, opts = {}) {
        const size = +opts.size === 6 ? 6 : 4;
        let colors = Array.isArray(opts.colors) && opts.colors.length === n ? opts.colors.map(Number) : null;
        if (!colors || new Set(colors).size !== n || colors.some(c => !(c >= 0 && c < size))) colors = Array.from({ length: n }, (_, i) => Math.floor(i * size / n));
        const st = {
            game: 'parchis', n, size, colors, names: names || colors.map(c => COLORS[c].name), kinds: kinds || colors.map((_, i) => (i ? 'bot' : 'me')),
            level: LEVELS.includes(opts.level) ? opts.level : 'normal',
            tokens: colors.map(() => Array(TOKENS).fill(-1)),
            at: colors.map(() => Array(TOKENS).fill(0)),    // orden de llegada a su casilla (para comer en la salida)
            clock: 0,
            turn: 0, phase: 'roll', die: null, steps: 0, sixes: 0, bonus: [], lastMoved: null,
            pause: 0, pending: null, over: false, winner: null, seq: 0, ev: null, log: [],
            stats: colors.map(() => ({ rolls: 0, sixes: 0, captures: 0, captured: 0, homes: 0, tripleSix: 0, barriers: 0 })),
            full: !!opts.full, ranking: [], reform: null,
            two: +opts.dice === 2, dice: null, left: [], dbl: 0, isDouble: false,
            rs: (opts.seed >>> 0) || ((Math.random() * 2 ** 32) >>> 0)
        };
        // Tirada inicial: empieza quien saca más; los empatados vuelven a tirar
        let cand = colors.map((_, i) => i);
        const rounds = [];
        for (let r = 0; r < 12 && cand.length > 1; r++) {
            const dice = {}; cand.forEach(s => { dice[s] = st.two ? [1 + Math.floor(rng(st) * 6), 1 + Math.floor(rng(st) * 6)] : 1 + Math.floor(rng(st) * 6); });
            rounds.push(dice);
            const val = (s) => st.two ? dice[s][0] + dice[s][1] : dice[s];
            const max = Math.max(...cand.map(val));
            cand = cand.filter(s => val(s) === max);
        }
        st.turn = cand[0];
        st.opening = rounds;
        st.ev = { type: 'opening', rounds, seat: st.turn, seq: ++st.seq };
        const last = rounds[rounds.length - 1];
        const lv = last ? (st.two ? `${last[st.turn][0]} + ${last[st.turn][1]}` : last[st.turn]) : '';
        log(st, `Tirada inicial: empieza ${st.names[st.turn]}${last ? ` (saca ${st.two ? lv : 'un ' + lv})` : ''}.`);
        st.phase = 'wait'; st.pending = 'again'; st.pause = 1400 + 700 * rounds.length;
        return st;
    }
    function log(st, s) { st.log.push(s); if (st.log.length > 60) st.log.splice(0, st.log.length - 60); }
    const who = (st, s) => st.names[s];

    /** Fichas (de todos) en la casilla común sq: [{ s, k }] ordenadas por llegada. */
    function occupants(st, g, sq) {
        const out = [];
        for (let s = 0; s < st.n; s++) for (let k = 0; k < TOKENS; k++) {
            const p = st.tokens[s][k];
            if (p >= 0 && p <= g.E && square(g, st.colors[s], p) === sq) out.push({ s, k });
        }
        return out.sort((a, b) => st.at[a.s][a.k] - st.at[b.s][b.k]);
    }
    const inHall = (st, s, p) => st.tokens[s].filter(q => q === p).length;
    const isBarrier = (occ) => occ.length === 2 && occ[0].s === occ[1].s;

    /** Movimientos legales del asiento s con n casillas (o 'exit' con un 5). bonus: premio de 20 o 10. */
    function legalMoves(st, s, n, bonus = false) {
        const g = geo(st.size), c = st.colors[s], toks = st.tokens[s], moves = [];
        // Sacar ficha con un 5 (obligatorio si se puede)
        if (!bonus && n === 5 && toks.includes(-1)) {
            const occ = occupants(st, g, exitSq(c));
            const k = toks.indexOf(-1);
            if (occ.length < 2) moves.push({ k, from: -1, to: 0, exit: true, cap: null });
            else {
                const rivals = occ.filter(o => o.s !== s);
                if (rivals.length) { const v = rivals[rivals.length - 1]; moves.push({ k, from: -1, to: 0, exit: true, cap: { s: v.s, k: v.k } }); }
            }
            if (moves.length) return moves;
        }
        for (let k = 0; k < TOKENS; k++) {
            const p = toks[k];
            if (p < 0 || p >= g.FIN) continue;
            const to = p + n;
            if (to > g.FIN) continue;
            let ok = true;
            for (let i = p + 1; i <= to && ok; i++) {
                if (i <= g.E) {
                    const occ = occupants(st, g, square(g, c, i));
                    if (isBarrier(occ) || (i === to && occ.length >= 2)) ok = false;
                } else if (i === to && i < g.FIN && inHall(st, s, i) >= 2) ok = false;   // pasillo: sin barreras, máx. 2 por casilla
            }
            if (!ok) continue;
            if (moves.some(m => m.from === p && m.to === to)) continue;          // dos fichas iguales: un solo movimiento
            // La barrera abierta con un 6 no se vuelve a formar con las mismas fichas en este turno
            const rf = st.reform;
            if (rf && rf.s === s && (rf.a === k || rf.b === k) && to <= g.E) { const o = rf.a === k ? rf.b : rf.a; if (toks[o] === to) continue; }
            let cap = null;
            if (to <= g.E) {
                const sq = square(g, c, to), occ = occupants(st, g, sq);
                if (!isSafe(sq) && occ.length === 1 && occ[0].s !== s) cap = { s: occ[0].s, k: occ[0].k };
            }
            moves.push({ k, from: p, to, cap });
        }
        // Con un 6 (o 7) —o con dobles, en el primer movimiento— hay que abrir una barrera propia si se puede
        if (!bonus && mustOpen(st, n)) {
            const barrierPs = new Set();
            for (let k = 0; k < TOKENS; k++) {
                const p = toks[k];
                if (p < 0 || p >= g.FIN) continue;
                if (p <= g.E && isBarrier(occupants(st, g, square(g, c, p)))) barrierPs.add(p);
            }
            const open = moves.filter(m => barrierPs.has(m.from));
            if (open.length) return open;
        }
        return moves;
    }

    /** ¿Este movimiento está obligado a abrir barrera? Un dado: con 6/7. Dos dados: el primero de una tirada doble. */
    function mustOpen(st, n) { return st.two ? (st.isDouble && st.left.length === 2) : (n === 6 || n === 7); }

    // ── Dos dados ───────────────────────────────────────────
    /** Simula un movimiento en una copia ligera (para comprobar el segundo dado y para la IA). */
    function simMove(st, s, m) {
        const c = { ...st, tokens: st.tokens.map(a => a.slice()), at: st.at.map(a => a.slice()), clock: st.clock };
        c.tokens[s][m.k] = m.to; c.at[s][m.k] = ++c.clock;
        if (m.cap) c.tokens[m.cap.s][m.cap.k] = -1;
        return c;
    }
    /** Movimientos de dos dados: cada uno con su dado (d) o la salida con dos dados que suman 5 (d: 'sum'). */
    function rawTwo(st, s) {
        const g = geo(st.size), toks = st.tokens[s], left = st.left, out = [];
        // Sacar con dos dados que suman 5 (1+4, 2+3): obligatorio si se puede
        if (left.length === 2 && left[0] + left[1] === 5 && !left.includes(5) && toks.includes(-1)) {
            const ex = legalMoves(st, s, 5).filter(m => m.exit);
            if (ex.length) return ex.map(m => ({ ...m, d: 'sum' }));
        }
        for (const d of [...new Set(left)]) for (const m of legalMoves(st, s, d)) out.push({ ...m, d });
        return out;
    }
    /** Con dos dados distintos o dobles: si se pueden usar los dos, sólo valen los primeros movimientos que lo permiten;
     *  si sólo cabe uno, el mayor. */
    function twoMoves(st) {
        const s = st.turn, all = rawTwo(st, s);
        if (st.left.length < 2 || !all.length || all.some(m => m.d === 'sum')) return all;
        const both = all.filter(m => {
            const c = simMove(st, s, m);
            const rest = st.left.slice(); rest.splice(rest.indexOf(m.d), 1);
            c.left = rest; c.reform = st.reform; c.isDouble = st.isDouble;
            return legalMoves(c, s, rest[0]).length > 0;
        });
        if (both.length) return both;
        const hi = Math.max(...all.map(m => m.d));
        return all.filter(m => m.d === hi);
    }

    function turn(st) {
        if (st.over || st.pause || !['roll', 'move', 'bonus'].includes(st.phase)) return null;
        return st.turn;
    }
    function current(st) {
        if (st.phase === 'move') return st.two ? twoMoves(st) : legalMoves(st, st.turn, st.steps);
        return st.phase === 'bonus' ? legalMoves(st, st.turn, st.steps, true) : [];
    }
    /** El movimiento elegido: por ficha y, con dos dados, por dado (si no se indica, el primero posible). */
    const pick = (st, a) => current(st).find(m => m.k === a.k && (a.d === undefined || m.d === undefined || String(m.d) === String(a.d)));

    function validate(st, seat, a) {
        if (!a || st.over || st.pause || seat !== turn(st)) return false;
        if (a.type === 'roll') return st.phase === 'roll';
        if (a.type === 'move') return (st.phase === 'move' || st.phase === 'bonus') && !!pick(st, a);
        return false;
    }

    function apply(st, seat, a) {
        const g = geo(st.size);
        if (!st.ranking) st.ranking = [];          // partidas guardadas con una versión anterior
        if (a.type === 'roll' && st.two) {
            const f = Array.isArray(a.forceDice) && st.allowForce ? a.forceDice : null;
            const d1 = f ? f[0] : 1 + Math.floor(rng(st) * 6), d2 = f ? f[1] : 1 + Math.floor(rng(st) * 6);
            st.dice = [d1, d2]; st.left = [d1, d2]; st.isDouble = d1 === d2; st.die = d1; st.steps = 0;
            st.stats[seat].rolls++;
            if (st.isDouble) { st.dbl++; st.stats[seat].doubles = (st.stats[seat].doubles || 0) + 1; }
            st.ev = { type: 'roll', seat, die: d1, dice: [d1, d2], seq: ++st.seq };
            st.phase = 'rolled'; st.pending = 'rolled'; st.pause = 800;
            return;
        }
        if (a.type === 'roll') {
            const d = typeof a.forceDie === 'number' && st.allowForce ? a.forceDie : 1 + Math.floor(rng(st) * 6);
            st.die = d; st.stats[seat].rolls++;
            if (d === 6) { st.sixes++; st.stats[seat].sixes++; }
            st.steps = d === 6 && !st.tokens[seat].includes(-1) ? 7 : d;
            st.ev = { type: 'roll', seat, die: d, seq: ++st.seq };
            st.phase = 'rolled'; st.pending = 'rolled'; st.pause = 700;
            return;
        }
        // Mover ficha
        const m = pick(st, a);
        const bonus = st.phase === 'bonus';
        const toks = st.tokens[seat];
        const n = st.two && !bonus ? (m.d === 'sum' ? 5 : m.d) : st.steps;
        // ¿Abre una barrera propia con el 6 (o con dobles)? Se apunta la pareja para que no la vuelva a formar este turno
        if (!bonus && (st.two ? mustOpen(st, n) : (st.steps === 6 || st.steps === 7)) && m.from >= 0 && m.from <= g.E) {
            const mate = toks.findIndex((p, i) => i !== m.k && p === m.from);
            if (mate >= 0) st.reform = { s: seat, a: m.k, b: mate };
        }
        toks[m.k] = m.to; st.at[seat][m.k] = ++st.clock;
        st.lastMoved = m.to <= g.E ? m.k : null;
        // Dos dados: se gasta el dado (o los dos, si sale sumando 5)
        if (st.two && !bonus) { if (m.d === 'sum') st.left = []; else st.left.splice(st.left.indexOf(m.d), 1); }
        const ev = { type: 'move', seat, k: m.k, from: m.from, to: m.to, exit: !!m.exit, bonus: bonus ? st.steps : 0, seq: ++st.seq, cap: null, home: m.to === g.FIN, d: m.d };
        let txt = m.exit ? `${who(st, seat)} saca ficha${m.d === 'sum' ? ` (${st.dice[0]} + ${st.dice[1]})` : ''}` : `${who(st, seat)} mueve ${bonus ? st.steps + ' (premio)' : n}`;
        if (m.cap) {
            const vp = st.tokens[m.cap.s][m.cap.k];
            st.tokens[m.cap.s][m.cap.k] = -1;
            st.stats[seat].captures++; st.stats[m.cap.s].captured++;
            ev.cap = { s: m.cap.s, k: m.cap.k, from: vp };
            st.bonus.push(20);
            txt += ` y se come una de ${who(st, m.cap.s)} (+20)`;
        }
        let finished = false;
        if (m.to === g.FIN) {
            st.stats[seat].homes++;
            if (toks.every(p => p === g.FIN)) {
                finished = true; st.ranking.push(seat); st.bonus = [];
                if (st.winner === null) st.winner = seat;
                txt += ` y mete su última ficha: ${st.ranking.length}º puesto`;
                if (!st.full || endFull(st)) st.over = true;
            } else { st.bonus.push(10); txt += ' y llega a la meta (+10)'; }
        }
        if (m.to <= g.E && isBarrier(occupants(st, g, square(g, st.colors[seat], m.to)))) st.stats[seat].barriers++;
        st.ev = ev;
        log(st, txt + '.');
        if (st.over) {
            log(st, st.ranking.length > 1 ? `🏁 Fin de la partida: gana ${who(st, st.winner)}.` : `🏆 ¡${who(st, seat)} mete sus cuatro fichas y gana!`);
            fillRanking(st); st.phase = 'over'; st.pause = 0; st.pending = null; return;
        }
        if (finished) log(st, `🏆 ${who(st, seat)} termina ${st.ranking.length}º. La partida sigue.`);
        st.phase = 'moving'; st.pending = 'moved';
        st.pause = Math.min(1500, 260 + 55 * (m.to - Math.max(0, m.from)) + (m.cap ? 350 : 0));
    }

    function nextTurn(st) {
        // Los que ya han terminado (modo «hasta el final») no tiran
        for (let i = 0; i < st.n; i++) { st.turn = (st.turn + 1) % st.n; if (!st.ranking.includes(st.turn)) break; }
        st.sixes = 0; st.lastMoved = null; st.die = null; st.bonus = []; st.reform = null;
        st.dice = null; st.left = []; st.dbl = 0; st.isDouble = false;
        st.phase = 'roll';
    }
    /** «Hasta el final»: se acaba cuando sólo queda uno por terminar o ya no queda ninguna persona jugando. */
    function endFull(st) {
        const left = st.colors.map((_, i) => i).filter(i => !st.ranking.includes(i));
        return left.length <= 1 || !left.some(i => st.kinds && st.kinds[i] !== 'bot');
    }
    /** Completa la clasificación con los que no han terminado, por lo avanzado. */
    function fillRanking(st) {
        const g = geo(st.size), prog = (i) => st.tokens[i].reduce((a, p) => a + (p < 0 ? 0 : p + 1), 0);
        const rest = st.colors.map((_, i) => i).filter(i => !st.ranking.includes(i)).sort((a, b) => prog(b) - prog(a) || a - b);
        st.ranking.push(...rest);
        void g;
    }

    function step(st) {
        if (!st.ranking) st.ranking = [];
        st.pause = 0;
        const g = geo(st.size), s = st.turn, pend = st.pending;
        st.pending = null;
        if (pend === 'next') { nextTurn(st); return; }
        if (pend === 'again') { st.phase = 'roll'; return; }
        if (pend === 'rolled' && st.two) {
            if (st.isDouble && st.dbl >= 3) { burn(st, g, s, 'tres dobles seguidos'); return; }
            if (!twoMoves(st).length) {
                log(st, `${who(st, s)} saca ${st.dice[0]} y ${st.dice[1]} y no puede mover.`);
                st.left = [];
                st.phase = 'wait'; st.pending = st.isDouble ? 'again' : 'next'; st.pause = 900;
                return;
            }
            st.phase = 'move';
            return;
        }
        if (pend === 'moved' && st.two) {
            if (st.ranking.includes(s)) { nextTurn(st); return; }
            // Queda un dado: se juega si se puede (si no, se pierde)
            if (st.left.length) {
                if (twoMoves(st).length) { st.phase = 'move'; return; }
                log(st, `${who(st, s)} no puede usar el ${st.left[0]}.`);
                st.left = [];
            }
            while (st.bonus.length) {
                const b = st.bonus.shift();
                if (legalMoves(st, s, b, true).length) { st.phase = 'bonus'; st.steps = b; return; }
                log(st, `${who(st, s)} no puede contar ${b}: pierde el premio.`);
            }
            if (st.isDouble) { st.phase = 'roll'; st.left = []; return; }
            nextTurn(st);
            return;
        }
        if (pend === 'rolled') {
            if (st.die === 6 && st.sixes >= 3) {
                st.stats[s].tripleSix++;
                const k = st.lastMoved;
                if (k !== null && st.tokens[s][k] >= 0 && st.tokens[s][k] <= g.E) {
                    const from = st.tokens[s][k];
                    st.tokens[s][k] = -1;
                    st.ev = { type: 'burn', seat: s, k, from, seq: ++st.seq };
                    log(st, `${who(st, s)} saca tres 6 seguidos: su última ficha vuelve a casa.`);
                } else log(st, `${who(st, s)} saca tres 6 seguidos y pierde el turno.`);
                st.phase = 'wait'; st.pending = 'next'; st.pause = 1100;
                return;
            }
            if (!legalMoves(st, s, st.steps).length) {
                log(st, `${who(st, s)} saca un ${st.die} y no puede mover.`);
                st.phase = 'wait'; st.pending = st.die === 6 ? 'again' : 'next'; st.pause = 900;
                return;
            }
            st.phase = 'move';
            return;
        }
        if (pend === 'moved') {
            if (st.ranking.includes(s)) { nextTurn(st); return; }
            while (st.bonus.length) {
                const b = st.bonus.shift();
                if (legalMoves(st, s, b, true).length) { st.phase = 'bonus'; st.steps = b; return; }
                log(st, `${who(st, s)} no puede contar ${b}: pierde el premio.`);
            }
            if (st.die === 6) { st.phase = 'roll'; return; }
            nextTurn(st);
        }
    }

    /** Tres 6 (o tres dobles) seguidos: la última ficha movida vuelve a casa si no está en el pasillo, y se pierde el turno. */
    function burn(st, g, s, what) {
        st.stats[s].tripleSix++;
        const k = st.lastMoved;
        if (k !== null && st.tokens[s][k] >= 0 && st.tokens[s][k] <= g.E) {
            const from = st.tokens[s][k];
            st.tokens[s][k] = -1;
            st.ev = { type: 'burn', seat: s, k, from, seq: ++st.seq };
            log(st, `${who(st, s)} saca ${what}: su última ficha vuelve a casa.`);
        } else log(st, `${who(st, s)} saca ${what} y pierde el turno.`);
        st.left = [];
        st.phase = 'wait'; st.pending = 'next'; st.pause = 1100;
    }

    /** Colores repartidos alrededor del tablero (2 jugadores: enfrentados). mine: color fijo de quien elige; rand: azar 0–1. */
    function spreadColors(size, n, mine = 0, rand = Math.random) {
        const dir = rand() < 0.5 ? 1 : -1;
        const out = [];
        for (let i = 0; i < n; i++) out.push(((mine + dir * Math.round(i * size / n)) % size + size) % size);
        return out;
    }

    // ── Vista para cada asiento (no hay información oculta) ──
    function view(st, seat) {
        const g = geo(st.size);
        const t = turn(st);
        return {
            game: 'parchis', n: st.n, size: st.size, me: seat, colors: st.colors.slice(), names: st.names.slice(), kinds: st.kinds.slice(),
            tokens: st.tokens.map(a => a.slice()), turn: st.turn, phase: st.phase, die: st.die, steps: st.steps, sixes: st.sixes,
            bonus: st.bonus.slice(), myTurn: t === seat, legal: t === seat ? current(st).map(m => ({ k: m.k, to: m.to, cap: !!m.cap, exit: !!m.exit, d: m.d })) : [],
            two: !!st.two, dice: st.dice ? st.dice.slice() : null, left: (st.left || []).slice(), isDouble: !!st.isDouble, dbl: st.dbl || 0,
            ev: st.ev, over: st.over, winner: st.winner, log: st.log.slice(-30), stats: st.stats.map(x => Object.assign({}, x)),
            progress: st.tokens.map(a => a.reduce((sum, p) => sum + (p < 0 ? 0 : p + 1), 0) / (TOKENS * (g.FIN + 1))), FIN: g.FIN, E: g.E,
            full: !!st.full, ranking: (st.ranking || []).slice()
        };
    }

    // ── Bot ─────────────────────────────────────────────────
    /** Dos dados: probabilidad de poder recorrer d casillas en una tirada (un dado o la suma). */
    const P2 = (() => { const p = Array(13).fill(0); for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) { const hit = new Set([a, b, a + b]); hit.forEach(d => { p[d] += 1 / 36; }); } return p; })();
    /** Peligro de una casilla común para el asiento s: cuántas fichas rivales la alcanzan con una tirada (1-7). */
    function danger(st, g, s, sq) {
        if (isSafe(sq)) return 0;
        let n = 0;
        for (let o = 0; o < st.n; o++) {
            if (o === s) continue;
            const c = st.colors[o];
            for (let k = 0; k < TOKENS; k++) {
                const p = st.tokens[o][k];
                if (p < 0) { if (exitSq(c) === sq) n += 0.5; continue; }        // al salir con un 5 come en su salida
                if (p > g.E) continue;
                const maxD = st.two ? 12 : 7;
                for (let d = 1; d <= maxD; d++) { if (p + d <= g.E && square(g, c, p + d) === sq) { n += st.two ? P2[d] * 3 : d === 7 ? 0.4 : 1; break; } }
            }
        }
        return n;
    }
    function scoreMove(st, s, m) {
        const g = geo(st.size), c = st.colors[s];
        let v = 0;
        if (m.cap) v += 120;
        if (m.to === g.FIN) v += 90;
        else if (m.to > g.E) v += 45 + (m.from <= g.E ? 20 : 0);
        if (m.exit) v += 60;
        const fromSq = m.from >= 0 && m.from <= g.E ? square(g, c, m.from) : null;
        const toSq = m.to <= g.E ? square(g, c, m.to) : null;
        if (fromSq !== null) v += danger(st, g, s, fromSq) * 28 * (0.4 + m.from / g.E);
        if (toSq !== null) {
            v -= danger(st, g, s, toSq) * 34 * (0.4 + m.to / g.E);
            if (isSafe(toSq)) v += 18;
            const occ = occupants(st, g, toSq);
            if (occ.length === 1 && occ[0].s === s) v += 12;                // barrera propia
        }
        v += (m.to - Math.max(0, m.from)) * 0.6 + m.to * 0.08;
        return v;
    }
    // Difícil: evalúa la posición resultante (avance de todos y riesgo de cada ficha propia de ser comida en la próxima vuelta)
    function riskAt(st, g, s, sq) {
        if (isSafe(sq)) return 0;
        let keep = 1;
        for (let o = 0; o < st.n; o++) {
            if (o === s) continue;
            const c = st.colors[o], home = st.tokens[o].includes(-1);
            for (let k = 0; k < TOKENS; k++) {
                const p = st.tokens[o][k];
                if (p < 0 || p > g.E) continue;
                for (let d = 1; d <= (st.two ? 12 : 7); d++) {
                    if (p + d > g.E) break;
                    if (square(g, c, p + d) === sq) {
                        if (st.two) keep *= 1 - P2[d];
                        else if (d <= 6 && !(d === 6 && !home)) keep *= 5 / 6; else if (d === 7 && !home) keep *= 5 / 6;
                        break;
                    }
                }
            }
        }
        return 1 - keep;
    }
    function evaluate(st, s) {
        const g = geo(st.size);
        const tokVal = (o, p) => p < 0 ? 0 : p >= g.FIN ? g.FIN + 30 : p > g.E ? p + 18 : p + 6;
        let mine = 0, opp = 0;
        for (let o = 0; o < st.n; o++) for (let k = 0; k < TOKENS; k++) {
            const p = st.tokens[o][k], v = tokVal(o, p);
            if (o === s) {
                mine += v;
                if (p >= 0 && p <= g.E) mine -= riskAt(st, g, s, square(g, st.colors[s], p)) * (p + 14);
            } else opp += v;
        }
        // El rival que más avanza pesa más (en partidas de varios, frenar al líder)
        let lead = 0; for (let o = 0; o < st.n; o++) if (o !== s) lead = Math.max(lead, st.tokens[o].reduce((a, p) => a + tokVal(o, p), 0));
        return mine - (opp / Math.max(1, st.n - 1)) * 0.6 - lead * 0.4;
    }
    function hardMove(st, seat, moves) {
        let best = moves[0], bv = -Infinity;
        // Dos dados: cada primer movimiento se valora con la mejor respuesta posible con el otro dado
        if (st.two && st.phase === 'move' && st.left.length === 2) {
            for (const m of moves) {
                const c = simMove(st, seat, m);
                let v;
                if (m.d === 'sum') v = evaluate(c, seat);
                else {
                    const rest = st.left.slice(); rest.splice(rest.indexOf(m.d), 1);
                    c.left = rest; c.phase = 'move'; c.turn = seat;
                    const seconds = legalMoves(c, seat, rest[0]);
                    v = seconds.length ? Math.max(...seconds.map(m2 => evaluate(simMove(c, seat, m2), seat) + (m2.cap ? 18 : 0) + (m2.to === geo(st.size).FIN ? 9 : 0))) : evaluate(c, seat);
                }
                if (m.cap) v += 20 * 0.9;
                if (m.to === geo(st.size).FIN) v += 10 * 0.9;
                if (v > bv) { bv = v; best = m; }
            }
            return best;
        }
        for (const m of moves) {
            const c = JSON.parse(JSON.stringify(st));
            const toks = c.tokens[seat];
            toks[m.k] = m.to; c.at[seat][m.k] = ++c.clock;
            if (m.cap) c.tokens[m.cap.s][m.cap.k] = -1;
            let v = evaluate(c, seat);
            if (m.cap) v += 20 * 0.9;                       // premio de 20 casillas
            if (m.to === geo(st.size).FIN) v += 10 * 0.9;   // premio de 10
            if (v > bv) { bv = v; best = m; }
        }
        return best;
    }
    function bot(st, seat) {
        if (st.phase === 'roll') return { type: 'roll' };
        const moves = current(st);
        if (!moves.length) return { type: 'roll' };
        const lv = st.kinds && st.kinds[seat] === 'bot' ? st.level : 'normal';
        const act = (m) => ({ type: 'move', k: m.k, d: m.d });
        if (lv === 'easy' && rng(st) < 0.55) return act(moves[Math.floor(rng(st) * moves.length)]);
        if (lv === 'hard') return act(hardMove(st, seat, moves));
        let best = null, bv = -Infinity;
        for (const m of moves) {
            const v = scoreMove(st, seat, m) + (lv === 'hard' ? 0 : (rng(st) - 0.5) * (lv === 'easy' ? 80 : 30));
            if (v > bv) { bv = v; best = m; }
        }
        return act(best);
    }

    Nexus.games.parchisLogic = {
        id: 'parchis', ARM, TOKENS, COLORS, LEVELS, geo, exitSq, square, isSafe, setup, validate, apply, step, turn, view, bot,
        legalMoves, current, occupants, danger, spreadColors, autoAction: bot, turnTime: 25, twoMoves
    };
})();

export const parchisLogic = Nexus.games.parchisLogic;
