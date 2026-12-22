import { Nexus } from '../../core/namespace.js';
import { arcade } from '../sdk.js';
import { cardCore } from './core.js';
/* ============================================================
   NEXUS ARCADE · games/cardgames/rules-tricks.js
   Reglas (puras, sin DOM) de los juegos de bazas con baraja
   española: Brisca (1 contra 1) y Guiñote (4 jugadores, por
   parejas 2 contra 2). Comparten el motor de bazas:
     · Se reparte, se vuelve una carta («muestra») que marca el
       triunfo y queda bajo el mazo; tras cada baza se roba
       empezando por quien la gana.
     · Gana la baza el triunfo más alto o, si no hay, la carta más
       alta del palo de salida.
   Brisca: 3 cartas, sin obligación de asistir; el 7 de triunfo se
     cambia por la muestra si es as, tres o figura, y el 2 si es
     4, 5, 6 o 7. 120 puntos: gana quien pasa de 60.
   Guiñote: 6 cartas; orden As, 3, Rey, Sota, Caballo, 7…2; cantes
     (Rey + Sota: 20, o 40 en triunfo) por quien gana una baza, una
     vez por baza y palo; cambio del 7 por la muestra (si ésta vale
     puntos) tras ganar una baza mientras queda mazo; en el arrastre
     hay que asistir, montar y fallar; 10 de últimas.
     Puntuación a 101: los 50 primeros puntos son «malas» y, al
     pasarlas, se cuentan las «buenas» (gana quien pasa de 50 buenas).
     Los puntos se ven en vivo. La primera mano (idas) se juega
     entera; si nadie pasa de 100 se juegan «vueltas», en las que
     hay que declarar «¡Fuera!» tras ganar una baza (los bots lo
     hacen solos). Para salir hacen falta 30 puntos de cartas (sin
     cantes); si las dos parejas los tienen, deciden las últimas.
     Se juega a cotos: 3 partidas ganan el coto.
   Brisca: con 4 jugadores, por parejas; partido al mejor de 3
     manos; los puntos no se ven durante la mano salvo con el ajuste
     «marcador visible».
   ============================================================ */
(function () {
    'use strict';

    const K = cardCore;
    const { suitOf, rankOf } = K;

    const CFG = {
        brisca: {
            id: 'brisca', handSize: 3, teams: false, cantes: false, arrastre: false, lastBonus: 0, target: 0,
            order: [1, 3, 12, 11, 10, 7, 6, 5, 4, 2], pts: { 1: 11, 3: 10, 12: 4, 11: 3, 10: 2 }
        },
        guinote: {
            id: 'guinote', handSize: 6, teams: true, cantes: true, arrastre: true, lastBonus: 10, target: 101,
            order: [1, 3, 12, 10, 11, 7, 6, 5, 4, 2], pts: { 1: 11, 3: 10, 12: 4, 10: 3, 11: 2 }
        }
    };
    const SUITW = { o: 'oros', c: 'copas', e: 'espadas', b: 'bastos' };

    const setting = (k) => { try { return arcade.settings.get(k); } catch (_) { return undefined; } };

    function make(cfg) {
        const strength = (c) => 10 - cfg.order.indexOf(rankOf(c));
        const pts = (c) => cfg.pts[rankOf(c)] || 0;
        // Brisca a 4: por parejas (compañero enfrente), como el Guiñote pero sin asistir ni cantes
        const teamsOf = (n) => cfg.teams || n === 4;
        const side = (st, s) => (teamsOf(st.n) ? s % 2 : s);
        const sides = (n) => (teamsOf(n) ? 2 : n);
        const CARDS_MIN = 30;           // Guiñote: mínimo de puntos de cartas para salir
        const COTO = 3;                 // Guiñote: partidas que ganan el coto
        const BRISCA_BEST = 2;          // Brisca: manos ganadas para llevarse el partido (al mejor de 3)

        /** Carta (y asiento) que gana ahora mismo la baza. */
        function winning(trick, trump) {
            let best = trick[0];
            for (const t of trick.slice(1)) {
                const bs = suitOf(best.c), ts = suitOf(t.c);
                if (ts === bs && strength(t.c) > strength(best.c)) best = t;
                else if (ts === trump && bs !== trump) best = t;
            }
            return best;
        }
        const beats = (card, cur, trump) => winning([cur, { s: -1, c: card }], trump).s === -1;

        function log(st, text) { st.log.push(text); if (st.log.length > 8) st.log.shift(); }

        function deal(st) {
            const d = K.shuffle(K.deck40());
            st.hands = Array.from({ length: st.n }, () => []);
            for (let k = 0; k < cfg.handSize; k++) for (let i = 0; i < st.n; i++) st.hands[(st.dealer + 1 + i) % st.n].push(d.pop());
            st.muestra = d.shift();                  // boca arriba, debajo del mazo: se roba la última
            st.trump = suitOf(st.muestra);
            st.deck = d;
            st.trick = []; st.lastTrick = null; st.trickWinner = null; st.lastWinner = null;
            st.pts = new Array(sides(st.n)).fill(0);
            st.cantePts = new Array(sides(st.n)).fill(0);
            st.canFuera = null;
            st.sung = {};
            st.tricks = new Array(sides(st.n)).fill(0);
            st.turnSeat = (st.dealer + 1) % st.n;
            st.phase = 'play';
            log(st, `Mano ${st.handNo}: triunfo de ${SUITW[st.trump]} (${K.cardName(st.muestra)}).`);
        }

        function setup(n, names, kinds) {
            const st = { game: cfg.id, n, names: names || null, dealer: Math.floor(Math.random() * n), handNo: 1, log: [], pause: 0, over: null,
                kinds: kinds || Array.from({ length: n }, (_, i) => (i ? 'bot' : 'me')),
                totals: new Array(sides(n)).fill(0), cardTotals: new Array(sides(n)).fill(0), games: new Array(sides(n)).fill(0), gameNo: 1,
                showScore: cfg.id !== 'brisca' || !!setting('brisca.showScore'),
                partnerCante: cfg.id === 'guinote' && !!setting('guinote.partnerCante'),
                stats: Array.from({ length: n }, () => ({ cantes: 0, sang40: false, swaps: 0, tricks: 0 })) };
            deal(st);
            return st;
        }

        /** Puntos en vivo de cada bando: manos anteriores + bazas y cantes de la mano en curso. */
        const live = (st) => st.totals.map((t, i) => t + st.pts[i] + st.cantePts[i]);
        const MALAS = 50;

        /** Puntos de cartas (sin cantes) de la partida: hacen falta 30 para salir. */
        const cardsOf = (st, sd) => st.cardTotals[sd] + st.pts[sd];
        const canOut = (st, sd) => live(st)[sd] >= cfg.target && cardsOf(st, sd) >= CARDS_MIN;
        const allBots = (st, sd) => { for (let s = 0; s < st.n; s++) if (side(st, s) === sd && st.kinds[s] !== 'bot') return false; return true; };

        /** Vueltas: tras ganar una baza (o cantar) la pareja puede declarar «¡Fuera!». Las parejas de bots lo hacen solas;
         *  si en la pareja hay alguien, se le ofrece el botón (declarar con la cuenta mal hace perder). */
        function checkVueltas(st, sd) {
            if (!cfg.target || st.handNo < 2 || st.over) return false;
            if (allBots(st, sd)) {
                if (!canOut(st, sd)) return false;
                declareOut(st, sd, null);
                return true;
            }
            st.canFuera = sd;
            return false;
        }
        function declareOut(st, sd, seat) {
            const sc = live(st);
            if (canOut(st, sd)) {
                finishGame(st, sd, sc, `${seat !== null ? `¡Fuera! ${who(st, seat)}: ` : ''}gana la pareja ${sd === 0 ? 'A' : 'B'} con ${sc[sd] - MALAS} buenas (${cardsOf(st, sd)} de cartas) en las vueltas`);
            } else {
                const why = sc[sd] < cfg.target ? `no pasaba de ${MALAS} buenas (${mbt(sc[sd])})` : `sólo tenía ${cardsOf(st, sd)} de cartas (hacen falta ${CARDS_MIN})`;
                finishGame(st, 1 - sd, sc, `¡Fuera! mal declarado por ${who(st, seat)}: ${why}. Gana la pareja ${sd === 0 ? 'B' : 'A'}`);
            }
        }
        const mbt = (t) => (t > MALAS ? `${t - MALAS} buenas` : `${t} malas`);
        /** Fin de una partida. En el Guiñote se juega a cotos: hasta que una pareja gana COTO partidas se reparte otra. */
        function finishGame(st, win, sc, text) {
            st.turnSeat = null; st.canFuera = null;
            st.games[win]++;
            if (cfg.id === 'guinote' && st.games[win] < COTO) {
                log(st, `${text}. Partidas: A ${st.games[0]} – B ${st.games[1]} (el coto es a ${COTO}).`);
                st.lastGame = { win, scores: sc.slice(), text, games: st.games.slice() };
                st.phase = 'gameEnd'; st.pause = 4500;
                return;
            }
            st.phase = 'over'; st.pause = 0;
            const seats = []; for (let s = 0; s < st.n; s++) if (side(st, s) === win) seats.push(s);
            st.over = { winners: seats, draw: false, scores: sc.slice(), games: st.games.slice(), text: cfg.id === 'guinote' ? `${text}. ¡Coto para la pareja ${win === 0 ? 'A' : 'B'}! (${st.games[0]} – ${st.games[1]})` : text };
            log(st, st.over.text + '.');
        }

        const inArrastre = (st) => cfg.arrastre && st.deck.length === 0 && !st.muestra;

        function legalCards(st, seat) {
            const hand = st.hands[seat];
            if (st.phase !== 'play' || st.turnSeat !== seat) return [];
            if (!st.trick.length || !inArrastre(st)) return hand.slice();
            const led = suitOf(st.trick[0].c), cur = winning(st.trick, st.trump);
            const partner = teamsOf(st.n) && side(st, cur.s) === side(st, seat);
            const same = hand.filter(c => suitOf(c) === led);
            if (same.length) {
                if (partner) return same;
                const higher = same.filter(c => beats(c, cur, st.trump));
                return higher.length ? higher : same;
            }
            if (partner) return hand.slice();
            const winTrumps = hand.filter(c => suitOf(c) === st.trump && beats(c, cur, st.trump));
            return winTrumps.length ? winTrumps : hand.slice();
        }

        /** ¿Puede cambiar el 7 (o el 2 en la Brisca) de triunfo por la muestra? Devuelve la carta o null. */
        function swapCard(st, seat) {
            if (st.phase !== 'play' || st.turnSeat !== seat || st.trick.length || !st.muestra) return null;
            // Brisca: se puede cambiar hasta el último robo, mientras la muestra siga en la mesa (variante elegida, explicada en la ayuda).
            // Guiñote: mientras quede mazo además de la muestra.
            if (cfg.id !== 'brisca' && !st.deck.length) return null;
            if (cfg.id === 'guinote' && st.lastWinner !== seat) return null;
            const m = rankOf(st.muestra);
            const need = [1, 3, 10, 11, 12].includes(m) ? 7 : (cfg.id === 'brisca' && [4, 5, 6, 7].includes(m) ? 2 : 0);
            const c = st.trump + need;
            return need && st.hands[seat].includes(c) ? c : null;
        }

        /** Palos que puede cantar (Rey + Sota en la mano) tras ganar la baza anterior. Con «canta la pareja», también el
         *  compañero de quien la ganó, antes de que éste salga. */
        function canteSuits(st, seat) {
            if (!cfg.cantes || st.phase !== 'play' || st.trick.length || !st.hands[seat].length || st.lastWinner === null || st.lastWinner === undefined) return [];
            const own = st.turnSeat === seat && st.lastWinner === seat;
            const mate = st.partnerCante && st.turnSeat === st.lastWinner && side(st, seat) === side(st, st.lastWinner) && seat !== st.lastWinner;
            if (!own && !mate) return [];
            if (st.cantedThisTrick) return [];
            const h = st.hands[seat], sd = side(st, seat);
            return K.SUITS.filter(s => h.includes(s + 12) && h.includes(s + 10) && !st.sung[sd + s])
                .sort((a, b) => (b === st.trump) - (a === st.trump));
        }

        function validate(st, seat, a) {
            if (!a || st.over) return false;
            if (a.type === 'play') return legalCards(st, seat).includes(a.card);
            if (a.type === 'swap') return !!swapCard(st, seat);
            if (a.type === 'cante') return canteSuits(st, seat).includes(a.suit);
            if (a.type === 'fuera') return st.phase === 'play' && st.canFuera !== null && st.canFuera === side(st, seat) && (st.kinds[seat] !== 'bot' || canOut(st, st.canFuera));
            return false;
        }

        const who = (st, seat) => (st.names ? st.names[seat] : `Jugador ${seat + 1}`);

        function apply(st, seat, a) {
            if (a.type === 'fuera') { declareOut(st, side(st, seat), seat); return; }
            if (a.type === 'play') st.canFuera = null;          // el «¡Fuera!» se declara antes de seguir jugando
            if (a.type === 'swap') {
                const c = swapCard(st, seat);
                K.removeCard(st.hands[seat], c);
                st.hands[seat].push(st.muestra);
                log(st, `${who(st, seat)} cambia el ${K.cardName(c)} por la muestra.`);
                st.muestra = c; st.stats[seat].swaps++;
                return;
            }
            if (a.type === 'cante') {
                const sd = side(st, seat), v = a.suit === st.trump ? 40 : 20;
                st.sung[sd + a.suit] = true; st.cantedThisTrick = true;
                st.cantePts[sd] += v; st.stats[seat].cantes++; if (v === 40) st.stats[seat].sang40 = true;
                st.lastCante = { seat, suit: a.suit, v, at: Date.now() };
                log(st, `🎵 ${who(st, seat)} canta las ${v} en ${SUITW[a.suit]}.`);
                checkVueltas(st, sd);
                return;
            }
            K.removeCard(st.hands[seat], a.card);
            st.trick.push({ s: seat, c: a.card });
            if (st.trick.length < st.n) { st.turnSeat = (seat + 1) % st.n; return; }
            const w = winning(st.trick, st.trump).s;
            st.trickWinner = w; st.phase = 'trickEnd'; st.turnSeat = null; st.pause = 1250;
        }

        function draw(st) {
            if (st.deck.length) return st.deck.pop();
            if (st.muestra) { const m = st.muestra; st.muestra = null; return m; }
            return null;
        }

        function step(st) {
            st.pause = 0;
            if (st.phase === 'gameEnd') {
                // Nueva partida del coto: se pone a cero el marcador de malas y buenas
                st.totals = st.totals.map(() => 0); st.cardTotals = st.cardTotals.map(() => 0);
                st.handNo = 1; st.gameNo++; st.dealer = (st.dealer + 1) % st.n; st.arrastreLogged = false; st.lastGame = null;
                log(st, `Partida ${st.gameNo} del coto.`);
                deal(st);
                return;
            }
            if (st.phase === 'trickEnd') {
                const w = st.trickWinner, sd = side(st, w);
                const p = st.trick.reduce((s, t) => s + pts(t.c), 0);
                st.pts[sd] += p; st.tricks[sd]++; st.stats[w].tricks++;
                st.lastTrick = st.trick; st.trick = []; st.trickWinner = null; st.cantedThisTrick = false;
                const last = st.hands.every(h => !h.length) && !st.deck.length && !st.muestra;
                if (last && cfg.lastBonus) { st.pts[sd] += cfg.lastBonus; log(st, `${who(st, w)} se lleva las últimas (+${cfg.lastBonus}).`); }
                else if (p >= 10) log(st, `${who(st, w)} gana la baza (${p} puntos).`);
                if (last) st.lastSide = sd;
                if (checkVueltas(st, sd)) return;
                if (!last) for (let k = 0; k < st.n; k++) { const c = draw(st); if (c) st.hands[(w + k) % st.n].push(c); }
                if (last) { endHand(st); return; }
                if (inArrastre(st) && !st.arrastreLogged) { st.arrastreLogged = true; if (cfg.arrastre) log(st, '⚠️ Se acabó el mazo: arrastre (hay que asistir, montar y fallar).'); }
                st.lastWinner = w; st.turnSeat = w; st.phase = 'play';
                return;
            }
            if (st.phase === 'handEnd') {
                st.handNo++; st.dealer = (st.dealer + 1) % st.n; st.arrastreLogged = false;
                deal(st);
            }
        }

        function endHand(st) {
            const S = sides(st.n);
            const hand = st.pts.map((p, i) => p + st.cantePts[i]);
            if (!cfg.target) {
                // Brisca: gana la mano quien pasa de 60; el partido es al mejor de 3 manos (un empate no cuenta)
                const best = Math.max(...st.pts);
                const draw_ = st.pts.filter(p => p === best).length > 1;
                const ws = draw_ ? -1 : st.pts.indexOf(best);
                const label = (sd) => (teamsOf(st.n) ? `la pareja ${sd === 0 ? 'A' : 'B'}` : who(st, sd));
                if (ws >= 0) st.games[ws]++;
                st.lastHand = { pts: st.pts.slice(), win: ws, games: st.games.slice() };
                st.turnSeat = null;
                if (ws >= 0 && st.games[ws] >= BRISCA_BEST) {
                    st.phase = 'over';
                    const winners = []; for (let s = 0; s < st.n; s++) if (side(st, s) === ws) winners.push(s);
                    st.over = { winners, draw: false, scores: st.pts.slice(), games: st.games.slice(), text: `${label(ws)} gana el partido ${st.games[ws]}–${st.games[1 - ws]} (última mano: ${best} puntos)` };
                    log(st, st.over.text + '.');
                } else {
                    log(st, `${draw_ ? `Mano ${st.handNo}: empate a ${best}` : `Mano ${st.handNo} para ${label(ws)} con ${best} puntos`}. Partido: ${st.games.join(' – ')} (al mejor de 3).`);
                    st.phase = 'handEnd'; st.pause = 3800;
                }
                return;
            }
            const sc = live(st);
            st.lastHand = { pts: st.pts.slice(), cantes: st.cantePts.slice(), hand, before: st.totals.slice(), cards: [0, 1].map(i => cardsOf(st, i)) };
            // Para salir hay que pasar de 50 buenas y tener 30 de cartas; si las dos parejas lo cumplen, deciden las últimas
            const over = [0, 1].filter(i => canOut(st, i));
            if (over.length) {
                const win = over.length === 1 ? over[0] : st.lastSide;
                finishGame(st, win, sc, `Gana la pareja ${win === 0 ? 'A' : 'B'} con ${sc[win] - MALAS} buenas y ${cardsOf(st, win)} de cartas (${sc[win]} a ${sc[1 - win]})${over.length === 2 ? ', por hacer las últimas' : ''}`);
            } else {
                for (let i = 0; i < S; i++) { st.totals[i] = sc[i]; st.cardTotals[i] += st.pts[i]; }
                st.pts = st.pts.map(() => 0); st.cantePts = st.cantePts.map(() => 0);
                st.phase = 'handEnd'; st.turnSeat = null; st.pause = 4200;
                const d = (t) => (t > MALAS ? `${t - MALAS} buenas` : `${t} malas`);
                const short = [0, 1].filter(i => sc[i] >= cfg.target);
                log(st, `Fin de la mano: A ${d(st.totals[0])}, B ${d(st.totals[1])}. ${short.length ? `La pareja ${short.map(i => (i === 0 ? 'A' : 'B')).join(' y ')} no llega a ${CARDS_MIN} de cartas` : 'Nadie pasa de 50 buenas'}: ¡de vueltas!`);
            }
        }

        function view(st, seat) {
            const legal = legalCards(st, seat);
            const buttons = [];
            const sw = swapCard(st, seat);
            if (sw) buttons.push({ label: `🔄 Cambiar ${K.cardName(sw)} por la muestra`, action: { type: 'swap' } });
            for (const s of canteSuits(st, seat)) buttons.push({ label: `🎵 Cantar las ${s === st.trump ? 40 : 20} (${SUITW[s]})`, action: { type: 'cante', suit: s }, kind: 'primary' });
            if (validate(st, seat, { type: 'fuera' })) buttons.push({ label: '✋ ¡Fuera!', action: { type: 'fuera' }, kind: 'primary', title: 'Declara que tu pareja pasa de 50 buenas con 30 de cartas (si te equivocas, perdéis)' });
            const hide = !st.showScore && st.phase !== 'over';
            return {
                game: cfg.id, n: st.n, me: seat, phase: st.phase, turn: st.turnSeat, handNo: st.handNo,
                hand: K.sortHand(st.hands[seat], st.trump), legal, buttons,
                trump: st.trump, muestra: st.muestra, deck: st.deck.length + (st.muestra ? 1 : 0),
                trick: st.trick.slice(), trickWinner: st.trickWinner, lastTrick: st.lastTrick,
                players: st.hands.map((h, i) => ({ count: h.length, side: side(st, i) })),
                pts: hide ? null : st.pts.slice(), cantes: st.cantePts.slice(), totals: st.totals.slice(), target: cfg.target, tricks: st.tricks.slice(),
                score: cfg.target ? live(st) : null, malas: MALAS, vueltas: st.handNo > 1, games: st.games.slice(), gameNo: st.gameNo, coto: COTO,
                cards: cfg.target ? [0, 1].map(i => cardsOf(st, i)) : null, cardsMin: CARDS_MIN, lastGame: st.lastGame || null, hiddenScore: hide,
                teams: teamsOf(st.n), canFuera: st.canFuera,
                lastCante: st.lastCante || null, lastHand: st.lastHand || null, arrastre: inArrastre(st),
                log: st.log.slice(), over: st.over, stats: st.stats[seat], mySide: side(st, seat)
            };
        }

        // ── Bot ─────────────────────────────────────────────
        function bot(st, seat) {
            // Un bot de una pareja mixta declara el «¡Fuera!» si la cuenta es buena (nunca se equivoca)
            if (st.canFuera === side(st, seat) && canOut(st, st.canFuera)) return { type: 'fuera' };
            const cs = canteSuits(st, seat).filter(() => st.lastWinner === seat);
            if (cs.length) return { type: 'cante', suit: cs[0] };
            if (swapCard(st, seat)) return { type: 'swap' };
            const legal = legalCards(st, seat), trump = st.trump;
            const cost = (c) => pts(c) * 10 + (suitOf(c) === trump ? 45 + strength(c) : strength(c));
            const cheapest = (list) => list.slice().sort((a, b) => cost(a) - cost(b))[0];
            if (!st.trick.length) {
                // Salida: la carta que menos duele perder (evita triunfos y ases)
                return { type: 'play', card: cheapest(legal) };
            }
            const cur = winning(st.trick, trump);
            const trickPts = st.trick.reduce((s, t) => s + pts(t.c), 0);
            const lastToPlay = st.trick.length === st.n - 1;
            const partner = teamsOf(st.n) && side(st, cur.s) === side(st, seat);
            if (partner) {
                // Si mi compañero gana y es seguro, cargo puntos sin gastar triunfos
                const safe = lastToPlay || suitOf(cur.c) === trump || strength(cur.c) >= 9;
                const loads = legal.filter(c => suitOf(c) !== trump && pts(c) > 0);
                if (safe && loads.length) return { type: 'play', card: loads.sort((a, b) => pts(b) - pts(a))[0] };
                return { type: 'play', card: cheapest(legal) };
            }
            const winners = legal.filter(c => beats(c, cur, trump));
            if (winners.length) {
                const w = cheapest(winners);
                const usesTrump = suitOf(w) === trump && suitOf(cur.c) !== trump;
                if (!usesTrump || trickPts >= 10 || (lastToPlay && trickPts >= 4) || st.deck.length < 4) return { type: 'play', card: w };
            }
            return { type: 'play', card: cheapest(legal) };
        }

        const turn = (st) => (st.phase === 'play' ? st.turnSeat : null);

        return { id: cfg.id, cfg, setup, validate, apply, step, view, bot, turn, legalCards, winning, pts, strength, swapCard, canteSuits };
    }

    Nexus.games.cardRules = Nexus.games.cardRules || {};
    Nexus.games.cardRules.brisca = make(CFG.brisca);
    Nexus.games.cardRules.guinote = make(CFG.guinote);
})();
