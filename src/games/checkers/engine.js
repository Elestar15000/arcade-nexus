import { Nexus } from '../../core/namespace.js';
/* ============================================================
   NEXUS ARCADE · games/checkers/engine.js
   Motor de Damas españolas (sin dependencias):
     · Tablero 8×8, 12 piezas por bando sobre las casillas oscuras.
       Empiezan las blancas (abajo).
     · El peón avanza y captura sólo en diagonal hacia delante; al
       llegar a la última fila corona en dama.
     · La dama es «voladora»: se mueve y captura a cualquier
       distancia en diagonal y aterriza en cualquier casilla libre
       detrás de la pieza capturada.
     · Captura obligatoria con LEY DE CANTIDAD (hay que capturar el
       máximo de piezas) y, a igualdad, LEY DE CALIDAD (capturar con
       dama antes que con peón y, después, el máximo de damas). Las
       piezas capturadas se retiran al final de la jugada: no se
       pueden saltar dos veces ni atravesar.
     · Pierde quien no puede mover (sin piezas o bloqueado). Tablas
       por triple repetición o por 25 jugadas de cada bando seguidas
       sólo con damas y sin capturas.
     · Notación: casillas 1–32 (de arriba a la izquierda, desde el
       lado de las negras); «22-18» mueve y «22x15x8» captura.
     · IA: negamax alfa-beta con profundización iterativa, extensión
       de capturas (obligatorias) y evaluación de material, avance,
       centro, retaguardia y finales de damas.
   CheckersCore es una función AUTOCONTENIDA (no usa nada de fuera)
   para poder enviarla como texto a un Web Worker.
   ============================================================ */
(function () {
    'use strict';

    function CheckersCore() {
        // Piezas: 1 peón blanco, 2 dama blanca, 3 peón negro, 4 dama negra. Turno: 0 blancas, 1 negras.
        const WM = 1, WK = 2, BM = 3, BK = 4, WHITE = 0, BLACK = 1;
        const side = (p) => (p === WM || p === WK ? WHITE : p ? BLACK : -1);
        const isKing = (p) => p === WK || p === BK;
        const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
        const FWD = [[[-1, -1], [-1, 1]], [[1, -1], [1, 1]]];      // hacia delante: blancas suben, negras bajan
        const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
        const dark = (i) => (((i >> 3) + (i & 7)) & 1) === 1;
        /** Número de casilla (1–32) ↔ índice 0–63. */
        const num = (i) => (i >> 3) * 4 + ((i & 7) >> 1) + 1;
        const IDX = []; for (let i = 0; i < 64; i++) if (dark(i)) IDX[num(i)] = i;
        const sqOf = (n) => IDX[n];

        function startBoard() {
            const b = new Int8Array(64);
            for (let i = 0; i < 64; i++) if (dark(i)) { const r = i >> 3; if (r <= 2) b[i] = BM; else if (r >= 5) b[i] = WM; }
            return b;
        }

        class Position {
            constructor(b, turn = WHITE) {
                this.b = b; this.turn = turn;
                this.quiet = 0;                // medias jugadas seguidas sólo con damas y sin capturas
                this.ply = 0;
                this.stack = [];
                this.keys = [this.key()];
            }
            static start() { return new Position(startBoard(), WHITE); }
            clone() {
                const p = new Position(Int8Array.from(this.b), this.turn);
                p.quiet = this.quiet; p.ply = this.ply; p.keys = this.keys.slice();
                return p;
            }
            key() { return this.turn + ':' + Array.prototype.join.call(this.b, ''); }

            /** Capturas de la pieza en `from` (todas las secuencias completas). */
            capturesFrom(from, out) {
                const b = this.b, p = b[from], me = side(p), king = isKing(p);
                const dirs = king ? DIRS : FWD[me];
                const capd = [];
                let kc = 0;
                b[from] = 0;                                 // la pieza que salta deja su casilla libre
                const dfs = (cur, path) => {
                    let more = false;
                    const r0 = cur >> 3, c0 = cur & 7;
                    for (const [dr, dc] of dirs) {
                        let r = r0 + dr, c = c0 + dc;
                        if (king) while (inside(r, c) && b[r * 8 + c] === 0) { r += dr; c += dc; }
                        if (!inside(r, c)) continue;
                        const v = r * 8 + c, q = b[v];
                        if (!q || side(q) === me || capd.includes(v)) continue;
                        let lr = r + dr, lc = c + dc;
                        while (inside(lr, lc) && b[lr * 8 + lc] === 0) {
                            const land = lr * 8 + lc;
                            capd.push(v); if (isKing(q)) kc++;
                            more = true;
                            dfs(land, path.concat(land));
                            capd.pop(); if (isKing(q)) kc--;
                            if (!king) break;                // el peón aterriza justo detrás
                            lr += dr; lc += dc;
                        }
                    }
                    if (!more && path.length) {
                        const to = path[path.length - 1], last = me === WHITE ? 0 : 7;
                        out.push({ from, to, path, caps: capd.slice(), kc, king, promo: !king && (to >> 3) === last });
                    }
                };
                dfs(from, []);
                b[from] = p;
            }

            /** Jugadas legales (con las leyes de cantidad y calidad). */
            legal() {
                const b = this.b, me = this.turn;
                let caps = [];
                for (let i = 0; i < 64; i++) if (b[i] && side(b[i]) === me) this.capturesFrom(i, caps);
                if (caps.length) {
                    const max = Math.max(...caps.map(m => m.caps.length));
                    caps = caps.filter(m => m.caps.length === max);
                    if (caps.some(m => m.king)) caps = caps.filter(m => m.king);
                    const mk = Math.max(...caps.map(m => m.kc));
                    caps = caps.filter(m => m.kc === mk);
                    // Sin duplicados (dos caminos con las mismas piezas capturadas y el mismo final cuentan como una)
                    const seen = new Set();
                    return caps.filter(m => { const k = m.from + '>' + m.to + ':' + m.caps.slice().sort((x, y) => x - y).join(','); if (seen.has(k)) return false; seen.add(k); return true; });
                }
                const out = [];
                for (let i = 0; i < 64; i++) {
                    const p = b[i]; if (!p || side(p) !== me) continue;
                    const king = isKing(p), r0 = i >> 3, c0 = i & 7, last = me === WHITE ? 0 : 7;
                    for (const [dr, dc] of (king ? DIRS : FWD[me])) {
                        let r = r0 + dr, c = c0 + dc;
                        while (inside(r, c) && b[r * 8 + c] === 0) {
                            const to = r * 8 + c;
                            out.push({ from: i, to, path: [to], caps: [], kc: 0, king, promo: !king && r === last });
                            if (!king) break;
                            r += dr; c += dc;
                        }
                    }
                }
                return out;
            }

            make(m) {
                const b = this.b, p = b[m.from];
                const taken = m.caps.map(s => b[s]);
                this.stack.push({ m, p, taken, quiet: this.quiet });
                b[m.from] = 0;
                for (const s of m.caps) b[s] = 0;
                b[m.to] = m.promo ? (p === WM ? WK : BK) : p;
                this.quiet = m.caps.length || !isKing(p) ? 0 : this.quiet + 1;
                this.turn ^= 1; this.ply++;
                this.keys.push(this.key());
            }
            unmake() {
                const u = this.stack.pop(); if (!u) return;
                const b = this.b, m = u.m;
                b[m.to] = 0;
                m.caps.forEach((s, k) => { b[s] = u.taken[k]; });
                b[m.from] = u.p;
                this.quiet = u.quiet; this.turn ^= 1; this.ply--;
                this.keys.pop();
            }
            /** Versión rápida para la búsqueda (sin claves de repetición). */
            fastMake(m) {
                const b = this.b, p = b[m.from];
                const u = { m, p, taken: m.caps.map(s => b[s]), quiet: this.quiet };
                b[m.from] = 0; for (const s of m.caps) b[s] = 0;
                b[m.to] = m.promo ? (p === WM ? WK : BK) : p;
                this.quiet = m.caps.length || !isKing(p) ? 0 : this.quiet + 1;
                this.turn ^= 1;
                return u;
            }
            fastUnmake(u) {
                const b = this.b, m = u.m;
                b[m.to] = 0; m.caps.forEach((s, k) => { b[s] = u.taken[k]; }); b[m.from] = u.p;
                this.quiet = u.quiet; this.turn ^= 1;
            }

            count() {
                const n = { [WM]: 0, [WK]: 0, [BM]: 0, [BK]: 0 };
                for (let i = 0; i < 64; i++) if (this.b[i]) n[this.b[i]]++;
                return { wm: n[WM], wk: n[WK], bm: n[BM], bk: n[BK], w: n[WM] + n[WK], bl: n[BM] + n[BK] };
            }

            /** ¿Ha terminado? { over, winner (0/1/null), reason } */
            status() {
                if (!this.legal().length) return { over: true, winner: this.turn ^ 1, reason: this.count()[this.turn === WHITE ? 'w' : 'bl'] ? 'blocked' : 'nopieces' };
                const k = this.keys[this.keys.length - 1];
                if (this.keys.filter(x => x === k).length >= 3) return { over: true, winner: null, reason: 'repetition' };
                if (this.quiet >= 50) return { over: true, winner: null, reason: 'quiet' };
                return { over: false };
            }

            /** Texto de una jugada: «22-18» o «22x15x8». */
            str(m) { return [m.from, ...m.path].map(num).join(m.caps.length ? 'x' : '-'); }
            fromStr(s) { return this.legal().find(m => this.str(m) === s) || null; }
        }

        function replay(moves) {
            const pos = Position.start();
            for (const s of moves) {
                const m = pos.fromStr(s);
                if (!m) throw new Error('Jugada ilegal: ' + s);
                pos.make(m);
            }
            return pos;
        }

        // ── Evaluación (desde el punto de vista de quien mueve) ──
        const CENTER = new Set([27, 28, 35, 36, 26, 29, 34, 37].filter(dark));
        function evaluate(pos) {
            const b = pos.b, n = pos.count();
            let s = 0;
            const total = n.w + n.bl;
            for (let i = 0; i < 64; i++) {
                const p = b[i]; if (!p) continue;
                const r = i >> 3, c = i & 7;
                let v;
                if (p === WM || p === BM) {
                    const adv = p === WM ? 7 - r : r;                 // filas avanzadas
                    v = 100 + adv * (total <= 10 ? 7 : 3);
                    if ((p === WM && r === 7) || (p === BM && r === 0)) v += total > 12 ? 10 : 2;   // guarda la retaguardia
                    if (c === 0 || c === 7) v -= 4;
                } else {
                    v = 300;
                    if (CENTER.has(i)) v += 8;
                    // diagonal mayor (a1-h8): la dama domina el tablero desde ahí
                    if (r + c === 7) v += 12;
                }
                if (CENTER.has(i)) v += 5;
                s += side(p) === WHITE ? v : -v;
            }
            // Final: con ventaja, simplificar (cambiar piezas) sube la puntuación
            const diff = (n.w - n.bl);
            if (diff !== 0 && total <= 8) s += diff * (24 - total * 2) * 4;
            return pos.turn === WHITE ? s : -s;
        }

        const WIN = 100000;
        /**
         * Busca la mejor jugada. opts: { depth, time (ms), noise (puntos de ruido en la raíz) }.
         * Devuelve { move: 'texto', score, depth }.
         */
        function search(pos0, opts = {}) {
            const pos = pos0.clone();
            const maxDepth = opts.depth || 6, deadline = Date.now() + (opts.time || 1000), noise = opts.noise || 0;
            let nodes = 0, stop = false;
            const hist = new Map();
            const order = (ms) => ms.map(m => ({ m, o: (m.caps.length * 1000) + (m.promo ? 500 : 0) + (hist.get(m.from * 64 + m.to) || 0) })).sort((a, b) => b.o - a.o).map(x => x.m);
            function nega(depth, alpha, beta, ply) {
                if ((++nodes & 1023) === 0 && Date.now() > deadline) stop = true;
                if (stop) return 0;
                const ms = pos.legal();
                if (!ms.length) return -WIN + ply;
                if (pos.quiet >= 50) return 0;
                const forced = ms[0].caps.length > 0;
                if (depth <= 0 && !forced) return evaluate(pos);
                if (depth <= -8) return evaluate(pos);               // tope de la extensión de capturas
                const d = ms.length === 1 ? depth : depth - 1;      // jugada única: no cuenta
                let best = -Infinity;
                for (const m of order(ms)) {
                    const u = pos.fastMake(m);
                    const sc = -nega(d, -beta, -alpha, ply + 1);
                    pos.fastUnmake(u);
                    if (stop) return 0;
                    if (sc > best) best = sc;
                    if (sc > alpha) alpha = sc;
                    if (alpha >= beta) { const k = m.from * 64 + m.to; hist.set(k, (hist.get(k) || 0) + depth * depth); break; }
                }
                return best;
            }
            const root = pos.legal();
            if (!root.length) return { move: null, score: -WIN, depth: 0 };
            if (root.length === 1) return { move: pos.str(root[0]), score: 0, depth: 0 };
            let best = root[0], bestScore = -Infinity, done = 0;
            let list = order(root);
            for (let depth = 1; depth <= maxDepth; depth++) {
                let iterBest = null, iterScore = -Infinity, alpha = -Infinity;
                const scored = [];
                for (const m of list) {
                    const u = pos.fastMake(m);
                    // Con ruido se puntúa cada jugada con ventana completa (para poder desordenarlas)
                    let sc = -nega(depth - 1, -Infinity, noise ? Infinity : -alpha, 1);
                    pos.fastUnmake(u);
                    if (stop) break;
                    if (noise) sc += Math.random() * noise;
                    scored.push({ m, sc });
                    if (sc > iterScore) { iterScore = sc; iterBest = m; }
                    if (sc > alpha) alpha = sc;
                }
                if (stop && !iterBest) break;
                if (iterBest && (!stop || scored.length === list.length)) { best = iterBest; bestScore = iterScore; done = depth; }
                else if (iterBest && iterScore > bestScore) { best = iterBest; bestScore = iterScore; }
                if (stop || Math.abs(bestScore) > WIN - 500) break;
                // La mejor primero en la siguiente vuelta
                list = [best, ...list.filter(m => m !== best)];
            }
            return { move: pos.str(best), score: Math.round(bestScore), depth: done };
        }

        return { WM, WK, BM, BK, WHITE, BLACK, Position, replay, search, evaluate, num, sqOf, side, isKing, dark };
    }

    Nexus.games.CheckersCore = CheckersCore;
})();

export const CheckersCore = Nexus.games.CheckersCore;
