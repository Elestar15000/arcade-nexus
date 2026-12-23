/* ============================================================
   NEXUS ARCADE · games/checkers/game.js
   Damas españolas: contra la máquina (4 niveles), 2 jugadores en
   el mismo dispositivo u online 1 contra 1.
     · Tocar una pieza y después su destino. En las capturas en
       cadena basta con tocar la casilla final (o ir tocando cada
       salto si hay varios caminos). Se marcan las piezas que están
       obligadas a capturar y los destinos legales.
     · Animación salto a salto; las piezas capturadas desaparecen.
     · La IA piensa en un Web Worker (si el navegador no lo permite,
       en el hilo principal).
     · Online por turnos sobre el vestíbulo compartido: jugadas con
       número de orden (se resincroniza si algo se pierde), rendirse,
       ofrecer tablas y revancha alternando colores.
     · Las partidas contra la máquina y a 2 jugadores se guardan.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
import { arcade, definePlugin } from '../sdk.js';
import { kit } from '../shared/kit.js';
import { CheckersCore } from './engine.js';
import { OnlineLobby } from '../shared/online.js';
import { players } from '../shared/players.js';
export default (function () {
    'use strict';

    const { esc, formatNumber } = Nexus.util;
    const Kit = kit;
    const Core = CheckersCore;
    const C = Core();
    const { WHITE, BLACK, WK, BK } = C;

    const LEVELS = [
        { id: 'easy', emoji: '🌱', label: 'Fácil', desc: 'Mira una sola jugada y se despista a menudo.', depth: 1, time: 250, noise: 160, mult: 1 },
        { id: 'normal', emoji: '⚔️', label: 'Normal', desc: 'Calcula 3 jugadas, con algún despiste.', depth: 3, time: 450, noise: 45, mult: 1.6 },
        { id: 'hard', emoji: '🔥', label: 'Difícil', desc: 'Calcula 6 jugadas y no regala piezas.', depth: 6, time: 900, noise: 8, mult: 2.5 },
        { id: 'master', emoji: '💀', label: 'Maestro', desc: 'Hasta 2 s de cálculo por jugada. Juega para ganar.', depth: 30, time: 2000, noise: 0, mult: 4 }
    ];
    const REASONS = {
        nopieces: 'Sin piezas', blocked: 'Sin movimientos posibles', repetition: 'Triple repetición',
        quiet: '25 jugadas de cada bando sólo con damas y sin capturas', resign: 'Abandono',
        agreement: 'Tablas de mutuo acuerdo', forfeit: 'El rival se desconectó'
    };
    const COLOR = ['blancas', 'negras'];
    const CROWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18h18l1-11-5.5 4L12 4 7.5 11 2 7z" fill="currentColor"/><rect x="3" y="19" width="18" height="2.4" rx="1" fill="currentColor"/></svg>';

    // ── IA en un Web Worker (con alternativa en el hilo principal) ──
    const Engine = {
        worker: null, failed: false, pending: null, seq: 0,
        ensure() {
            if (this.worker || this.failed) return;
            try {
                const src = `const CheckersCore = ${Core.toString()};
                    const C = CheckersCore();
                    self.onmessage = (e) => {
                        const d = e.data;
                        try { self.postMessage({ id: d.id, r: C.search(C.replay(d.moves), d.opts) }); }
                        catch (err) { self.postMessage({ id: d.id, error: String(err) }); }
                    };`;
                this.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
                this.worker.onmessage = (e) => {
                    const p = this.pending;
                    if (!p || p.id !== e.data.id) return;
                    this.pending = null;
                    if (e.data.error) p.reject(new Error(e.data.error)); else p.resolve(e.data.r);
                };
                this.worker.onerror = (e) => {
                    e.preventDefault && e.preventDefault();
                    this.failed = true; this.worker = null;
                    const p = this.pending; this.pending = null;
                    if (p) this.local(p);
                };
            } catch (_) { this.failed = true; this.worker = null; }
        },
        local(p) { setTimeout(() => { try { p.resolve(C.search(C.replay(p.moves), p.opts)); } catch (err) { p.reject(err); } }, 30); },
        think(moves, opts) {
            this.ensure();
            return new Promise((resolve, reject) => {
                const p = { id: ++this.seq, moves: moves.slice(), opts, resolve, reject };
                if (this.worker) { this.pending = p; this.worker.postMessage({ id: p.id, moves: p.moves, opts }); }
                else this.local(p);
            });
        },
        cancel() {
            if (this.pending && this.worker) { this.worker.terminate(); this.worker = null; }
            this.pending = null;
        }
    };

    class CheckersGame {
        constructor(root) {
            this.root = root;
            this.destroyed = false;
            this.timers = new Set();
            this.level = LEVELS[1];
            this.colorPref = 'white';
            this.kind = 'cpu';
            this.state = 'menu';
            this.myColor = WHITE;
            this.pos = C.Position.start();
            this.moves = [];
            this.lastMove = null;
            this.sel = null;                       // { from, path: [] }
            this.pieceEls = new Map();
            this.thinkSeq = 0; this.thinking = false; this.animating = false;
            this.stats = this.newStats();
            this.build();
            this.bind();
            this.lobby = new OnlineLobby({
                game: 'checkers', el: this.$('#dm-online'), title: 'DAMAS ONLINE',
                roomNote: 'Los colores se sortean en la primera partida y se alternan en cada revancha. Empiezan las blancas.',
                startOptions: (round) => {
                    this.hostWhite = round === 1 ? Math.random() < 0.5 : !this.hostWhite;
                    return { hostWhite: this.hostWhite };
                },
                onStart: (ctx) => this.startOnline(ctx),
                onMessage: (m) => this.onNet(m),
                onLost: (info) => this.onPeerLost(info),
                onExit: () => this.showHome(),
                onStatus: () => this.updateSide()
            });
            this.renderBoard();
            this.updateSide();
            const code = OnlineLobby.inviteCode('checkers');
            if (code) { this.kind = 'online'; this.overlay.hidden = true; this.lobby.show(); this.lobby.join(code); }
            else if (!this.resumeSaved()) this.showHome();
            this.unsubSettings = arcade.on('settings:change', () => this.renderBoard());
        }

        newStats() { return { crowned: 0, bestChain: 0, captures: 0, maxKings: 0 }; }

        // ── Plantilla ───────────────────────────────────────
        build() {
            this.root.innerHTML = `
            <div class="game ax-game checkers" style="--ax-accent:#fb923c;--ol-a:#fde68a;--ol-b:#fb923c">
                ${Kit.header({ emoji: Nexus.ui.icons.logo('checkers'), title: 'Damas', pills: [
                    { id: 'turn', icon: '⚪', init: 'Blancas', title: 'Turno' },
                    { id: 'move', icon: '#', init: '1', title: 'Jugada' },
                    { id: 'ping', icon: '📶', init: '–', title: 'Latencia' }] })}
                <div class="dm-body" id="dm-body">
                    <div class="dm-main justify-content-center">
                        <div class="dm-player" id="dm-top"></div>
                        <div class="dm-board-wrap" id="dm-wrap">
                            <div class="dm-board" id="dm-board" role="grid" aria-label="Tablero de damas">
                                <div class="dm-squares" id="dm-squares"></div>
                                <div class="dm-pieces" id="dm-pieces" aria-hidden="true"></div>
                            </div>
                        </div>
                        <div class="dm-player" id="dm-bottom"></div>
                    </div>
                    <aside class="dm-side">
                        <div class="ax-card">
                            <div class="dm-status" id="dm-status" role="status" aria-live="polite">–</div>
                            <div class="dm-offer" id="dm-offer" hidden></div>
                        </div>
                        <div class="ax-card dm-moves-card flex-fill">
                            <h3>Jugadas</h3>
                            <ol class="dm-moves" id="dm-moves"></ol>
                        </div>
                        <div class="ax-card">
                            <div class="dm-actions">
                                <button class="btn btn-ghost" id="dm-undo" type="button" title="Deshace tu última jugada">↶ Deshacer</button>
                                <button class="btn btn-ghost" id="dm-flip" type="button" title="Girar el tablero">🔄 Girar</button>
                                <button class="btn btn-ghost" id="dm-draw" type="button">🤝 Ofrecer tablas</button>
                                <button class="btn btn-ghost" id="dm-resign" type="button">🏳️ Rendirse</button>
                                <button class="btn btn-ghost" id="dm-menu" type="button">☰ Menú</button>
                            </div>
                        </div>
                    </aside>
                    <div class="ax-overlay overflow-y-auto dm-overlay" id="dm-overlay"></div>
                    <div class="ol-overlay justify-content-center overflow-y-auto" id="dm-online" hidden></div>
                </div>
            </div>`;
            this.$ = (s) => this.root.querySelector(s);
            this.overlay = this.$('#dm-overlay');
            this.boardEl = this.$('#dm-board');
            this.squaresEl = this.$('#dm-squares');
            this.piecesEl = this.$('#dm-pieces');
            this.squaresEl.innerHTML = '<div class="dm-sq"></div>'.repeat(64);
        }

        // ── Coordenadas de pantalla ─────────────────────────
        get flipped() { return this.kind !== 'local' && this.myColor === BLACK ? !this.userFlip : !!this.userFlip; }
        xy(i) { const r = i >> 3, c = i & 7; return this.flipped ? { x: 7 - c, y: 7 - r } : { x: c, y: r }; }
        sqAt(x, y) { return this.flipped ? (7 - y) * 8 + (7 - x) : y * 8 + x; }
        sqFromPoint(cx, cy) {
            const rc = this.boardEl.getBoundingClientRect();
            const x = Math.floor((cx - rc.left) / rc.width * 8), y = Math.floor((cy - rc.top) / rc.height * 8);
            if (x < 0 || x > 7 || y < 0 || y > 7) return -1;
            return this.sqAt(x, y);
        }

        // ── Reglas a mano ───────────────────────────────────
        legalCache() {
            const k = this.moves.length + ':' + this.pos.key();
            if (this._legalKey !== k) { this._legal = this.pos.legal(); this._legalKey = k; }
            return this._legal;
        }
        /** Color que mueve quien está delante de la pantalla (a 2 jugadores, el que tenga el turno). */
        side() { return this.kind === 'local' ? this.pos.turn : this.myColor; }
        canMove() { return this.state === 'playing' && !this.thinking && !this.animating && this.pos.turn === this.side(); }
        /** Jugadas de la pieza seleccionada que siguen el camino ya tocado. */
        candidates() {
            if (!this.sel) return [];
            const { from, path } = this.sel;
            return this.legalCache().filter(m => m.from === from && path.every((s, k) => m.path[k] === s));
        }

        // ── Pintado del tablero ─────────────────────────────
        renderBoard() {
            const showLegal = arcade.settings.get('checkers.showLegal') !== false;
            const mine = this.canMove() ? this.legalCache() : [];
            const forced = mine.length && mine[0].caps.length > 0;
            const movable = new Set(mine.map(m => m.from));
            const cands = this.candidates(), k = this.sel ? this.sel.path.length : 0;
            const next = new Set(), finals = new Set();
            for (const m of cands) { if (m.path[k] !== undefined) next.add(m.path[k]); finals.add(m.to); }
            const victims = new Set(cands.flatMap(m => m.caps.slice(0, k)));
            const last = this.lastMove ? new Set([this.lastMove.from, ...this.lastMove.path]) : new Set();
            const cells = this.squaresEl.children;
            for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
                const s = this.sqAt(x, y), el = cells[y * 8 + x];
                const dk = C.dark(s);
                let cls = 'dm-sq ' + (dk ? 'dark' : 'light');
                if (dk) {
                    if (last.has(s)) cls += ' dm-last';
                    if (this.sel && s === this.sel.from) cls += ' dm-sel';
                    if (this.sel && this.sel.path.includes(s)) cls += ' dm-step';
                    if (forced && movable.has(s) && !this.sel) cls += ' dm-must';
                    if (showLegal && next.has(s)) cls += finals.has(s) ? ' dm-dest' : ' dm-hop';
                    if (victims.has(s)) cls += ' dm-victim';
                }
                el.className = cls;
                el.dataset.sq = s;
                const html = dk && arcade.settings.get('checkers.numbers') ? `<i>${C.num(s)}</i>` : '';
                if (el.innerHTML !== html) el.innerHTML = html;
                const p = this.pos.b[s];
                el.setAttribute('aria-label', dk ? `Casilla ${C.num(s)}${p ? ` · ${C.isKing(p) ? 'dama' : 'peón'} ${C.side(p) === WHITE ? 'blanco' : 'negro'}` : ''}` : '');
            }
            if (!this.animating) this.syncPieces();
        }

        /** Coloca las piezas reutilizando los elementos (así se animan). */
        syncPieces() {
            const old = this.pieceEls, next = new Map();
            for (let s = 0; s < 64; s++) {
                const p = this.pos.b[s]; if (!p) continue;
                let el = old.get(s);
                if (el) old.delete(s);
                else {
                    el = document.createElement('span');
                    el.className = 'dm-piece appear';
                    this.piecesEl.appendChild(el);
                    this.later(() => el.classList.remove('appear'), 20);
                }
                this.paintPiece(el, p);
                const { x, y } = this.xy(s);
                el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
                next.set(s, el);
            }
            for (const el of old.values()) this.fadeOut(el);
            this.pieceEls = next;
        }
        paintPiece(el, p) {
            if (Number(el.dataset.p) === p) return;
            el.dataset.p = p;
            el.classList.toggle('w', C.side(p) === WHITE); el.classList.toggle('b', C.side(p) === BLACK);
            el.classList.toggle('king', C.isKing(p));
            el.innerHTML = `<i class="dm-disc">${C.isKing(p) ? CROWN : ''}</i>`;
        }
        fadeOut(el) { el.classList.add('gone'); setTimeout(() => el.remove(), 260); }

        // ── Entrada ─────────────────────────────────────────
        bind() {
            this.boardEl.addEventListener('pointerdown', (e) => this.onDown(e));
            this.$('#dm-undo').addEventListener('click', () => this.undo());
            this.$('#dm-flip').addEventListener('click', () => { this.userFlip = !this.userFlip; this.renderBoard(); this.syncPieces(); this.renderPlayers(); });
            this.$('#dm-resign').addEventListener('click', () => this.resign());
            this.$('#dm-draw').addEventListener('click', () => this.offerDraw());
            this.$('#dm-menu').addEventListener('click', () => this.openMenu());
            this.$('#dm-offer').addEventListener('click', (e) => {
                const b = e.target.closest('[data-offer]'); if (b) this.answerDraw(b.dataset.offer === 'yes');
            });
            this.overlay.addEventListener('click', (e) => this.onOverlay(e));
            this.onKey = (e) => {
                if (this.destroyed || document.querySelector('.modal-overlay.active')) return;
                if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
                if (e.key === 'Escape' && this.sel) { this.sel = null; this.renderBoard(); }
                if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.undo(); }
            };
            document.addEventListener('keydown', this.onKey);
        }

        onDown(e) {
            if (e.button !== undefined && e.button !== 0) return;
            const s = this.sqFromPoint(e.clientX, e.clientY);
            if (s < 0 || !this.canMove()) return;
            e.preventDefault();
            this.tap(s);
        }

        /** Toque en una casilla: elegir pieza, avanzar el camino de la captura o mover. */
        tap(s) {
            const legal = this.legalCache();
            const p = this.pos.b[s];
            // Pieza propia que puede mover: se selecciona (o se suelta si ya estaba)
            if (p && C.side(p) === this.side() && legal.some(m => m.from === s)) {
                this.sel = this.sel && this.sel.from === s && !this.sel.path.length ? null : { from: s, path: [] };
                arcade.audio.play('click');
                this.renderBoard(); return;
            }
            if (!this.sel) {
                if (p && C.side(p) === this.side() && legal.length && legal[0].caps.length) Nexus.ui.toast('Captura obligatoria: mueve una de las piezas marcadas', { icon: '⛀' });
                return;
            }
            const cands = this.candidates(), k = this.sel.path.length;
            // Destino final directo
            const toHere = cands.filter(m => m.to === s);
            if (toHere.length === 1) { this.commit(toHere[0], 'me'); return; }
            // Siguiente salto del camino
            const step = cands.filter(m => m.path[k] === s);
            if (step.length) {
                this.sel.path.push(s);
                const done = step.filter(m => m.path.length === k + 1);
                if (step.length === 1 || done.length === 1 && step.length === done.length) { this.commit(step[0], 'me'); return; }
                this.renderBoard(); return;
            }
            this.sel = null; this.renderBoard();
        }

        // ── Jugadas ─────────────────────────────────────────
        commit(m, by) {
            const pos = this.pos, txt = pos.str(m), mover = pos.b[m.from];
            const isMine = this.kind === 'local' || C.side(mover) === this.myColor;
            const el = this.pieceEls.get(m.from);
            const victims = m.caps.map(s => this.pieceEls.get(s));
            pos.make(m);
            this.moves.push(txt);
            this.sel = null;
            this.lastMove = { from: m.from, path: m.path.slice() };
            if (isMine && this.kind !== 'local') {
                if (m.promo) this.stats.crowned++;
                this.stats.captures += m.caps.length;
                this.stats.bestChain = Math.max(this.stats.bestChain, m.caps.length);
                const n = pos.count(); this.stats.maxKings = Math.max(this.stats.maxKings, this.myColor === WHITE ? n.wk : n.bk);
            }
            if (this.kind === 'online' && by === 'me') this.lobby.send({ t: 'mv', n: this.moves.length, u: txt });
            if (this.offerShown && by !== 'sync') this.clearOffer();
            this.animate(m, el, victims, () => {
                arcade.audio.play(m.promo ? 'dmCrown' : m.caps.length ? 'dmCapture' : 'dmMove');
                this.save();
                this.updateSide();
                const st = pos.status();
                if (st.over) { this.finish(st.winner, st.reason); return; }
                if (this.kind === 'cpu' && pos.turn !== this.myColor) this.think();
            });
            this.updateSide();
        }

        /** Mueve la pieza salto a salto; cada pieza saltada desaparece al pasar por encima. */
        animate(m, el, victims, done) {
            const hop = m.caps.length ? 190 : 0;
            if (!el || !hop || matchMedia('(prefers-reduced-motion: reduce)').matches) {
                this.renderBoard(); this.syncPieces(); done(); return;
            }
            this.animating = true;
            this.renderBoard();
            el.classList.add('moving');
            m.path.forEach((s, k) => this.later(() => {
                const { x, y } = this.xy(s);
                el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
                if (victims[k]) this.later(() => this.fadeOut(victims[k]), hop * .5);
                arcade.audio.play('dmCapture');
            }, k * hop));
            this.later(() => {
                el.classList.remove('moving');
                // Los elementos ya movidos pasan a su casilla nueva antes de sincronizar
                this.pieceEls.delete(m.from); m.caps.forEach(s => this.pieceEls.delete(s));
                this.pieceEls.set(m.to, el);
                this.animating = false;
                this.renderBoard(); this.syncPieces();
                done();
            }, m.path.length * hop + 40);
        }

        think() {
            const token = ++this.thinkSeq;
            this.thinking = true;
            this.updateSide();
            const L = this.level, t0 = Date.now();
            Engine.think(this.moves, { depth: L.depth, time: L.time, noise: L.noise }).then((r) => {
                if (token !== this.thinkSeq || this.destroyed || this.state !== 'playing') return;
                this.later(() => {
                    if (token !== this.thinkSeq || this.state !== 'playing') return;
                    this.thinking = false;
                    const m = r && r.move ? this.pos.fromStr(r.move) : null;
                    if (m) this.commit(m, 'cpu'); else this.updateSide();
                }, Math.max(0, 420 - (Date.now() - t0)));
            }).catch((err) => {
                console.error('[checkers] IA', err);
                if (token !== this.thinkSeq) return;
                this.thinking = false;
                const legal = this.pos.legal();
                if (legal.length && this.state === 'playing') this.commit(legal[Math.floor(Math.random() * legal.length)], 'cpu');
            });
        }

        undo() {
            if (this.state !== 'playing' || !this.moves.length || this.animating) return;
            if (this.kind === 'local') { this.rebuild(this.moves.slice(0, -1)); arcade.audio.play('flip'); this.save(); return; }
            if (this.kind !== 'cpu') return;
            if (this.thinking) { this.thinkSeq++; Engine.cancel(); this.thinking = false; }
            const list = this.moves.slice();
            do { list.pop(); } while (list.length && C.replay(list).turn !== this.myColor);
            if (C.replay(list).turn !== this.myColor) return;
            this.rebuild(list);
            arcade.audio.play('flip');
            this.save();
        }

        rebuild(list) {
            this.pos = C.replay(list);
            this.moves = list.slice();
            const last = list[list.length - 1];
            if (last) { const nums = last.split(/[-x]/).map(Number).map(C.sqOf); this.lastMove = { from: nums[0], path: nums.slice(1) }; }
            else this.lastMove = null;
            this.sel = null;
            this.renderBoard(); this.syncPieces(); this.updateSide();
        }

        // ── Partidas ────────────────────────────────────────
        newGame(kind, myColor) {
            if (this.resultModal) { this.resultModal.close(); this.resultModal = null; }
            this.thinkSeq++; Engine.cancel(); this.thinking = false; this.animating = false;
            this.kind = kind;
            this.myColor = myColor;
            this.userFlip = false;
            this.pos = C.Position.start();
            this.moves = []; this.lastMove = null; this.sel = null;
            this.stats = this.newStats();
            this.clearOffer();
            this.state = 'playing';
            this.overlay.hidden = true;
            this.renderBoard(); this.syncPieces(); this.updateSide();
            arcade.audio.play('tdRound');
            if (kind !== 'online') this.save();
            if (kind === 'cpu' && this.pos.turn !== this.myColor) this.think();
        }
        startCpu() {
            const c = this.colorPref === 'random' ? (Math.random() < 0.5 ? WHITE : BLACK) : this.colorPref === 'black' ? BLACK : WHITE;
            this.newGame('cpu', c);
        }

        saveKey() { const u = arcade.player(); return u ? `run:${u.id}:checkers` : null; }
        save() {
            const k = this.saveKey(); if (!k) return;
            if ((this.kind !== 'cpu' && this.kind !== 'local') || this.state !== 'playing') { arcade.local.remove(k); return; }
            arcade.local.set(k, { v: 1, at: Date.now(), kind: this.kind, level: this.level.id, color: this.myColor, moves: this.moves, stats: this.stats });
        }
        resumeSaved() {
            const k = this.saveKey(); if (!k) return false;
            const r = arcade.local.get(k);
            if (!r || r.v !== 1 || !Array.isArray(r.moves)) return false;
            try {
                this.level = LEVELS.find(l => l.id === r.level) || this.level;
                this.kind = r.kind === 'local' ? 'local' : 'cpu';
                this.myColor = r.color === BLACK ? BLACK : WHITE;
                this.stats = Object.assign(this.newStats(), r.stats || {});
                this.state = 'playing';
                this.overlay.hidden = true;
                this.rebuild(r.moves);
                Nexus.ui.toast('Partida recuperada', { icon: '⛀' });
                if (this.pos.status().over) { arcade.local.remove(k); this.showHome(); return true; }
                if (this.kind === 'cpu' && this.pos.turn !== this.myColor) this.think();
                return true;
            } catch (_) { arcade.local.remove(k); return false; }
        }

        resign() {
            if (this.state !== 'playing') return;
            Nexus.ui.modal.confirm({
                title: 'Rendirse', icon: '🏳️', danger: true, confirmLabel: 'Rendirme',
                message: this.kind === 'local' ? `Se rinden las ${COLOR[this.pos.turn]}.` : 'La partida contará como derrota.'
            }).then(ok => {
                if (!ok || this.destroyed || this.state !== 'playing') return;
                if (this.kind === 'online') this.lobby.send({ t: 'resign' });
                this.finish((this.kind === 'local' ? this.pos.turn : this.myColor) ^ 1, 'resign');
            });
        }

        offerDraw() {
            if (this.state !== 'playing' || this.animating) return;
            if (this.kind === 'local') {
                Nexus.ui.modal.confirm({ title: 'Tablas', icon: '🤝', confirmLabel: 'Tablas', message: '¿Acordáis tablas los dos jugadores?' })
                    .then(ok => { if (ok && this.state === 'playing') this.finish(null, 'agreement'); });
                return;
            }
            if (this.kind === 'cpu') {
                if (this.thinking) return;
                const r = C.search(this.pos, { depth: 4, time: 300 });
                const cpuScore = this.pos.turn === this.myColor ? -r.score : r.score;
                if (cpuScore <= 40 && this.moves.length >= 30) { Nexus.ui.toast('La CPU acepta las tablas', { icon: '🤝' }); this.finish(null, 'agreement'); }
                else Nexus.ui.toast(this.moves.length < 30 ? 'La CPU no acepta tablas tan pronto' : 'La CPU rechaza las tablas: cree que va ganando', { icon: '🤖' });
                return;
            }
            if (this.drawSent) return;
            this.drawSent = true;
            this.lobby.send({ t: 'draw?' });
            Nexus.ui.toast('Has ofrecido tablas', { icon: '🤝' });
            this.updateSide();
        }
        answerDraw(yes) {
            this.clearOffer();
            if (this.state !== 'playing') return;
            this.lobby.send({ t: yes ? 'draw!' : 'draw-no' });
            if (yes) this.finish(null, 'agreement');
        }
        clearOffer() { this.offerShown = false; this.drawSent = false; const o = this.$('#dm-offer'); if (o) { o.hidden = true; o.innerHTML = ''; } }

        // ── Online ──────────────────────────────────────────
        startOnline({ role, opts }) {
            const hostWhite = !!opts.hostWhite;
            this.newGame('online', (role === 'host') === hostWhite ? WHITE : BLACK);
            clearInterval(this.plyBeat);
            this.plyBeat = setInterval(() => { if (this.state === 'playing' && this.kind === 'online') this.lobby.send({ t: 'ply', n: this.moves.length }); }, 4000);
            Nexus.ui.toast(this.myColor === WHITE ? 'Juegas con blancas: empiezas tú' : 'Juegas con negras', { icon: this.myColor === WHITE ? '⚪' : '⚫' });
        }
        onNet(m) {
            if (m.t === 'mv') {
                if (this.state !== 'playing' || typeof m.n !== 'number') return;
                if (m.n <= this.moves.length) return;
                if (m.n > this.moves.length + 1 || this.pos.turn === this.myColor || this.animating) { this.lobby.send({ t: 'sync?' }); return; }
                const mv = this.pos.fromStr(String(m.u || ''));
                if (!mv) { this.lobby.send({ t: 'sync?' }); return; }
                this.commit(mv, 'peer');
            } else if (m.t === 'ply') {
                if (this.state === 'playing' && typeof m.n === 'number' && m.n > this.moves.length) this.lobby.send({ t: 'sync?' });
            } else if (m.t === 'sync?') {
                this.lobby.send({ t: 'sync', moves: this.moves });
            } else if (m.t === 'sync') {
                if (!Array.isArray(m.moves) || this.state !== 'playing') return;
                const mine = this.moves;
                const extends_ = m.moves.length > mine.length && mine.every((u, i) => m.moves[i] === u);
                if (this.lobby.role === 'guest' || extends_) {
                    try {
                        this.animating = false;
                        this.rebuild(m.moves.map(String));
                        const st = this.pos.status(); if (st.over) this.finish(st.winner, st.reason);
                    } catch (_) { /* lista inválida */ }
                }
            } else if (m.t === 'resign') {
                if (this.state === 'playing') this.finish(this.myColor, 'resign');
            } else if (m.t === 'draw?') {
                if (this.state !== 'playing') return;
                this.offerShown = true;
                const o = this.$('#dm-offer');
                o.hidden = false;
                o.innerHTML = `<p>🤝 <b>${esc((this.lobby.peer && this.lobby.peer.name) || 'Tu rival')}</b> ofrece tablas</p>
                    <div class="dm-offer-btns"><button class="btn btn-primary" data-offer="yes" type="button">Aceptar</button><button class="btn btn-ghost" data-offer="no" type="button">Rechazar</button></div>`;
                arcade.audio.play('achievement');
            } else if (m.t === 'draw!') {
                if (this.state === 'playing') { Nexus.ui.toast('Tablas aceptadas', { icon: '🤝' }); this.finish(null, 'agreement'); }
            } else if (m.t === 'draw-no') {
                this.drawSent = false;
                Nexus.ui.toast('Tu rival rechaza las tablas', { icon: '✋' });
                this.updateSide();
            }
        }
        onPeerLost({ wasPlaying }) {
            if (wasPlaying && this.state === 'playing' && this.kind === 'online') this.finish(this.myColor, 'forfeit');
            this.updateSide();
        }

        // ── Fin ─────────────────────────────────────────────
        /** winner: 0 blancas · 1 negras · null tablas. */
        finish(winner, reason) {
            if (this.state !== 'playing') return;
            this.state = 'over';
            this.thinkSeq++; Engine.cancel(); this.thinking = false;
            clearInterval(this.plyBeat);
            this.clearOffer();
            this.sel = null;
            const online = this.kind === 'online';
            if (online) this.lobby.gameOver();
            this.save();
            this.renderBoard();
            if (this.kind === 'local') { this.finishLocal(winner, reason); return; }
            const draw = winner === null;
            const won = !draw && winner === this.myColor;
            const mode = online ? 'online' : this.level.id;
            const mult = online ? 2 : this.level.mult;
            const myMoves = Math.ceil(this.moves.length / 2);
            const n = this.pos.count();
            const mine = this.myColor === WHITE ? n.w : n.bl, theirs = this.myColor === WHITE ? n.bl : n.w;
            const lost = 12 - mine;
            const score = Math.round((won ? 1000 + Math.max(0, 50 - myMoves) * 12 + mine * 40 : draw ? 300 : 40 + (12 - theirs) * 10) * mult);
            const xp = Math.round((won ? 55 : draw ? 22 : 10) * mult);
            const result_ = arcade.finish({
                game: 'checkers', mode, won, score, time: 0, xp,
                extra: { draw, reason, moves: myMoves, online, level: mode, color: this.myColor === WHITE ? 'w' : 'b', lost, ...this.stats },
                updateExtra: (x) => { if (draw) x.draws = (x.draws || 0) + 1; }
            });
            this.updateSide();
            arcade.audio.play(won ? 'win' : draw ? 'achievement' : 'lose');
            const foe = online ? ((this.lobby.peer && this.lobby.peer.name) || 'tu rival') : `la CPU (${this.level.label})`;
            const actions = online ? [
                { label: '🔄 Revancha', kind: 'primary', onClick: () => this.later(() => this.lobby.ready(), 50) },
                { label: '🚪 Salir de la sala', kind: 'ghost', onClick: () => this.later(() => { this.lobby.leave(); this.lobby.show(); }, 50) }
            ] : [
                { label: '🔄 Otra partida', kind: 'primary', onClick: () => this.later(() => this.startCpu(), 50) },
                { label: '☰ Cambiar nivel', kind: 'ghost', onClick: () => this.later(() => this.showCpu(), 50) },
                { label: '🏠 Biblioteca', kind: 'ghost', onClick: () => { location.hash = '#/library'; } }
            ];
            this.later(() => {
                if (this.destroyed) return;
                const rm = this.resultModal = Nexus.ui.modal.resultModal({
                    emoji: won ? '🏆' : draw ? '🤝' : '⛀', kind: won ? 'win' : draw ? '' : 'lose', title: won ? '¡VICTORIA!' : draw ? 'TABLAS' : 'DERROTA',
                    subtitle: `${REASONS[reason] || ''} · contra ${foe}`,
                    stats: [
                        { label: 'Te quedan', value: `${mine} pieza${mine === 1 ? '' : 's'}` },
                        { label: 'Capturas', value: String(this.stats.captures) },
                        { label: 'Jugadas', value: String(myMoves) },
                        { label: 'Puntuación', value: formatNumber(score) }
                    ],
                    result: result_, actions
                });
                if (online && rm && rm.closed) rm.closed.then(() => { if (this.resultModal === rm) this.resultModal = null; if (!this.destroyed && this.state === 'over' && this.lobby.active === false) this.lobby.afterGame(); });
            }, 650);
        }
        /** Fin a 2 jugadores: no cuenta para estadísticas ni logros. */
        finishLocal(winner, reason) {
            this.updateSide();
            arcade.audio.play('win');
            this.later(() => {
                if (this.destroyed) return;
                this.resultModal = Nexus.ui.modal.resultModal({
                    emoji: winner === null ? '🤝' : '🏆', kind: '', title: winner === null ? 'TABLAS' : `GANAN LAS ${COLOR[winner].toUpperCase()}`,
                    subtitle: REASONS[reason] || '',
                    stats: [{ label: 'Jugadas', value: String(Math.ceil(this.moves.length / 2)) }, { label: 'Quedan', value: (() => { const n = this.pos.count(); return `${n.w} blancas · ${n.bl} negras`; })() }],
                    result: { xp: 0, unlocked: [], records: {} },
                    actions: [
                        { label: '🔄 Otra partida', kind: 'primary', onClick: () => this.later(() => this.newGame('local', WHITE), 50) },
                        { label: '☰ Menú', kind: 'ghost', onClick: () => this.later(() => this.showHome(), 50) }
                    ]
                });
            }, 650);
        }

        // ── Menús ───────────────────────────────────────────
        showHome() {
            this.state = this.state === 'playing' ? 'playing' : 'menu';
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                <div class="dm-logo lh-1"><span class="dm-logo-disc"></span> DAMAS</div>
                <p class="ax-sub">Damas españolas: captura todas las piezas rivales o déjalas sin movimientos.</p>
                <div class="dm-choices">
                    <button type="button" class="dm-choice" data-do="go-cpu"><span>🤖</span><strong>Contra la máquina</strong><small>4 niveles, de Fácil a Maestro</small></button>
                    <button type="button" class="dm-choice" data-do="go-online"><span>🌐</span><strong>Online 1 contra 1</strong><small>Crea una sala o entra con un código</small></button>
                    <button type="button" class="dm-choice dm-choice-wide" data-do="go-local"><span>👥</span><strong>2 jugadores</strong><small>En el mismo dispositivo, por turnos (no cuenta para estadísticas)</small></button>
                </div>
                <details class="dm-rules text-start"><summary>📖 Reglas</summary><ul>
                    <li>Se juega en las casillas oscuras. <b>Empiezan las blancas.</b></li>
                    <li>El <b>peón</b> avanza una casilla en diagonal y <b>captura sólo hacia delante</b>, saltando la pieza rival a una casilla libre.</li>
                    <li><b>Capturar es obligatorio</b>, y se puede encadenar. Hay que capturar el <b>máximo de piezas</b>; a igualdad, con la <b>dama</b> y llevándose el máximo de damas.</li>
                    <li>El peón que llega a la última fila <b>corona en dama</b>. La dama es <b>voladora</b>: se mueve y captura a cualquier distancia en diagonal.</li>
                    <li>Pierde quien se queda <b>sin piezas o sin movimientos</b>. Tablas por triple repetición o 25 jugadas por bando sólo con damas y sin capturas.</li>
                    <li>Toca una pieza y después su destino; en una captura en cadena basta con tocar la casilla final.</li>
                </ul></details>
                ${this.state === 'playing' ? '<div class="ax-play-row"><button class="btn btn-ghost" data-do="close" type="button">▶ Volver a la partida</button></div>' : ''}
            </div>`;
        }
        showCpu() {
            if (this.state !== 'playing') this.state = 'menu';
            const ms = arcade.stats('checkers').byMode[this.level.id];
            const rec = ms && ms.played ? `Contra ${esc(this.level.label)}: <b>${ms.wins}</b> victorias en ${ms.played} partidas` : `Aún no has jugado contra el nivel ${esc(this.level.label)}`;
            const col = (id, label) => `<button type="button" class="btn ${this.colorPref === id ? 'active' : ''}" data-color="${id}" role="radio" aria-checked="${this.colorPref === id}">${label}</button>`;
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                <h2 class="ax-big m-0">CONTRA LA MÁQUINA</h2>
                ${Kit.modeCards(LEVELS.map(l => ({ ...l, desc: l.desc + ' (×' + String(l.mult).replace('.', ',') + ')' })), this.level.id)}
                <div class="align-self-center btn-group segmented" role="radiogroup" aria-label="Color">${col('white', '⚪ Blancas')}${col('random', '🎲 Al azar')}${col('black', '⚫ Negras')}</div>
                <div class="ax-best">${rec}</div>
                <div class="ax-play-row">
                    <button class="btn btn-ghost" data-do="home" type="button">← Volver</button>
                    <button class="btn btn-primary btn-glow" data-do="start" type="button">▶ Jugar · ${esc(this.level.label)}</button>
                </div>
            </div>`;
        }
        openMenu() {
            if (this.kind === 'online' && this.state === 'playing') { Nexus.ui.toast('En una partida online puedes rendirte u ofrecer tablas', { icon: 'ℹ️' }); return; }
            if (this.kind === 'online' && this.lobby.net) { this.lobby.showRoom(); return; }
            this.showHome();
        }
        onOverlay(e) {
            const lv = e.target.closest('[data-mode]');
            if (lv) { this.level = LEVELS.find(l => l.id === lv.dataset.mode) || this.level; arcade.audio.play('click'); this.showCpu(); return; }
            const col = e.target.closest('[data-color]');
            if (col) { this.colorPref = col.dataset.color; arcade.audio.play('click'); this.showCpu(); return; }
            const b = e.target.closest('[data-do]'); if (!b) return;
            arcade.audio.play('click');
            const d = b.dataset.do;
            if (d === 'go-cpu') this.showCpu();
            else if (d === 'go-local') this.newGame('local', WHITE);
            else if (d === 'go-online') {
                if (this.state === 'playing' && this.kind !== 'online') this.save();
                this.overlay.hidden = true; this.lobby.show();
            } else if (d === 'home') this.showHome();
            else if (d === 'start') this.startCpu();
            else if (d === 'close') this.overlay.hidden = true;
        }

        // ── Panel lateral y jugadores ───────────────────────
        renderPlayers() {
            const me = OnlineLobby.myInfo();
            const online = this.kind === 'online', local = this.kind === 'local';
            const peer = online ? (this.lobby.peer || { name: 'Rival', avatar: '❔' }) : local ? me : { name: `CPU · ${this.level.label}`, avatar: '🤖', bot: true };
            const n = this.pos.count();
            const card = (info, color, isMe) => {
                const alive = color === WHITE ? n.w : n.bl, kings = color === WHITE ? n.wk : n.bk;
                const took = 12 - (color === WHITE ? n.bl : n.w);
                const turn = this.state === 'playing' && this.pos.turn === color;
                return `<span class="dm-pl-av">${players.av(info, 'sm')}</span>
                    <span class="dm-pl-info"><span class="dm-pl-name"><b>${esc(local ? (color === WHITE ? 'Blancas' : 'Negras') : info.name)}${local ? '' : isMe ? ' <small>(tú)</small>' : ''}</b>${local ? '' : players.tags(info, 'checkers', { level: false, of: false, hideUnranked: true })}</span>
                        <span class="dm-pl-count">${alive} pieza${alive === 1 ? '' : 's'}${kings ? ` · ${kings} dama${kings === 1 ? '' : 's'}` : ''}${took ? ` · <em>${took} capturada${took === 1 ? '' : 's'}</em>` : ''}</span></span>
                    <span class="dm-pl-color ${color === WHITE ? 'w' : 'b'}${turn ? ' turn' : ''}" title="${color === WHITE ? 'Blancas' : 'Negras'}"></span>
                    ${!isMe && this.thinking ? '<span class="dm-thinking"><i></i><i></i><i></i></span>' : ''}`;
            };
            const topColor = this.flipped ? WHITE : BLACK, bottomColor = topColor ^ 1;
            const top = this.$('#dm-top'), bottom = this.$('#dm-bottom');
            const mineTop = topColor === this.myColor;
            const ti = mineTop ? me : peer, bi = mineTop ? peer : me;
            players.paint(top, ti, card(ti, topColor, local || mineTop));
            players.paint(bottom, bi, card(bi, bottomColor, local || !mineTop));
            top.classList.toggle('turn', this.state === 'playing' && this.pos.turn === topColor);
            bottom.classList.toggle('turn', this.state === 'playing' && this.pos.turn === bottomColor);
        }

        updateSide() {
            const pos = this.pos, playing = this.state === 'playing';
            const set = (sel, v) => { const el = this.root.querySelector(sel); if (el && el.textContent !== v) el.textContent = v; };
            const turnW = pos.turn === WHITE;
            const pill = this.root.querySelector('[data-pill="turn"]');
            if (pill) {
                pill.textContent = turnW ? 'Blancas' : 'Negras';
                const ico = pill.closest('.pill').querySelector('.pill-ico') || pill.previousElementSibling;
                if (ico) ico.textContent = turnW ? '⚪' : '⚫';
            }
            set('[data-pill="move"]', String(Math.floor(this.moves.length / 2) + 1));
            const online = this.kind === 'online';
            const pingPill = this.root.querySelector('[data-pill="ping"]'); if (pingPill) pingPill.closest('.pill').style.display = online ? '' : 'none';
            set('[data-pill="ping"]', online && this.lobby.rtt != null ? Math.round(this.lobby.rtt) + ' ms' : '–');
            const legal = playing ? this.legalCache() : [];
            const must = legal.length && legal[0].caps.length ? ` · ¡captura obligatoria${legal[0].caps.length > 1 ? ` de ${legal[0].caps.length}` : ''}!` : '';
            let st;
            if (this.state === 'over') st = '🏁 Partida terminada';
            else if (!playing) st = 'Elige un modo para empezar';
            else if (this.kind === 'local') st = `Mueven las ${COLOR[pos.turn]}${must}`;
            else if (this.thinking) st = '🤖 La CPU está pensando…';
            else if (pos.turn === this.myColor) st = `Te toca mover (${COLOR[pos.turn]})${must}`;
            else st = online ? `Turno de ${(this.lobby.peer && this.lobby.peer.name) || 'tu rival'}…` : 'Turno de la CPU';
            set('#dm-status', st);
            this.$('#dm-status').classList.toggle('must', !!must && (this.kind === 'local' || pos.turn === this.myColor));
            // Jugadas
            const rows = [];
            for (let i = 0; i < this.moves.length; i += 2) {
                const cell = (k) => this.moves[k] === undefined ? '' : `<span${k === this.moves.length - 1 ? ' class="last"' : ''}>${esc(this.moves[k])}</span>`;
                rows.push(`<li>${cell(i)}${cell(i + 1)}</li>`);
            }
            const ml = this.$('#dm-moves');
            const html = rows.join('') || '<li class="dm-empty">Aún no hay jugadas</li>';
            if (ml.innerHTML !== html) { ml.innerHTML = html; ml.scrollTop = ml.scrollHeight; }
            // Botones
            this.$('#dm-undo').hidden = online;
            this.$('#dm-undo').disabled = !playing || !this.moves.length;
            this.$('#dm-undo').title = this.kind === 'local' ? 'Deshace la última jugada' : 'Deshace tu última jugada';
            this.$('#dm-resign').disabled = !playing;
            this.$('#dm-draw').disabled = !playing || !!this.drawSent;
            this.$('#dm-draw').textContent = this.drawSent ? '🤝 Tablas ofrecidas' : '🤝 Ofrecer tablas';
            this.renderPlayers();
            if (!this.animating) this.renderBoard();
        }

        later(fn, ms) {
            const id = setTimeout(() => { this.timers.delete(id); if (!this.destroyed) fn(); }, ms);
            this.timers.add(id); return id;
        }

        destroy() {
            if (this.state === 'playing' && this.kind !== 'online') this.save();
            if (this.state === 'playing' && this.kind === 'online') {
                // Salir a mitad de partida online cuenta como derrota
                this.state = 'over';
                arcade.finish({ game: 'checkers', mode: 'online', won: false, score: 0, time: 0, xp: 5,
                    extra: { draw: false, reason: 'resign', moves: Math.ceil(this.moves.length / 2), online: true, level: 'online', lost: 0, ...this.stats } });
            }
            this.destroyed = true;
            this.thinkSeq++; Engine.cancel();
            clearInterval(this.plyBeat);
            document.removeEventListener('keydown', this.onKey);
            if (this.unsubSettings) this.unsubSettings();
            this.timers.forEach(clearTimeout); this.timers.clear();
            if (this.resultModal) this.resultModal.close();
            this.lobby.destroy();
        }
    }

    const plugin = definePlugin({ checkers: (root) => new CheckersGame(root) });
    return plugin;
})();
