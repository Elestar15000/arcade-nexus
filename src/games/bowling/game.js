/* ============================================================
   NEXUS ARCADE · games/bowling/game.js — Bolos (10 cuadros)
     · Solo (tu mejor partida) · Contra la CPU (Fácil…Maestro)
     · 2 a 4 jugadores en el mismo dispositivo · Online 1 contra 1
   Se ve desde detrás del jugador y la cámara sigue a la bola.
   Controles: arrastra la bola a los lados para elegir el sitio,
   toca la pista para apuntar, elige el efecto y lanza deslizando la
   bola hacia arriba (más rápido, más fuerte) o manteniendo pulsado
   «Lanzar» (o la barra espaciadora) y soltando con la fuerza que
   quieras. Teclado: ← → sitio, ↑ ↓ puntería, Q E efecto.
   Online: quien tira manda el lanzamiento; los dos lo simulan y al
   terminar quien tiró manda los bolos y la hoja, que el otro adopta.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
import { arcade, definePlugin } from '../sdk.js';
import { kit as kitMod } from '../shared/kit.js';
import { bowlingLogic } from './logic.js';
import { OnlineLobby } from '../shared/online.js';
import { players as playersMod } from '../shared/players.js';
export default (function () {
    'use strict';

    const { esc, formatNumber, formatTime } = Nexus.util;
    const Kit = kitMod;
    const L = bowlingLogic;
    const { LANE_HW, GUTTER, WALL, HEAD_Y, PIT_Y, R_BALL, PIN_H, V_MIN, V_MAX } = L;
    const ACCENT = '#f472b6';
    const LAND = [960, 600], PORT = [600, 860];
    const BALL_Y = -0.55;                         // la bola en la mano, antes de la línea de falta
    const TURN_TIME = 40;
    const CAM0 = -2.6, CAM_END = 13.8;            // cámara: al apuntar y frente a los bolos                         // segundos por tirada online
    const COLORS = ['#3b82f6', '#ef4444', '#22c55e', '#a855f7'];
    const LEVELS = [
        { id: 'easy', emoji: '🌱', label: 'Fácil', desc: 'Tira recto y a menudo deja bolos.', mult: 1 },
        { id: 'normal', emoji: '🎳', label: 'Normal', desc: 'Busca la bolsa y casi siempre hace semipleno.', mult: 1.6 },
        { id: 'hard', emoji: '🔥', label: 'Difícil', desc: 'Engancha la bola y encadena plenos.', mult: 2.5 },
        { id: 'master', emoji: '💀', label: 'Maestro', desc: 'Casi un profesional: plenos y semiplenos de libro.', mult: 4 }
    ];
    /** Perfil del bolo: [altura, radio] en metros (de la base a la cabeza). */
    const PROFILE = [[0, 0.026], [0.03, 0.04], [0.09, 0.056], [0.15, 0.0605], [0.21, 0.056], [0.27, 0.04], [0.3, 0.026], [0.32, 0.022], [0.34, 0.026], [0.36, 0.032], [0.375, 0.026], [0.381, 0.01]];
    const BANNER = { strike: ['¡PLENO!', '#facc15'], spare: ['¡SEMIPLENO!', '#22d3ee'], split: ['SPLIT', '#f472b6'], gutter: ['CANAL', '#94a3b8'], turkey: ['¡TURKEY!', '#fb923c'], miss: ['', '#e2e8f0'] };

    class BowlingGame {
        constructor(root) {
            this.root = root;
            this.destroyed = false;
            this.timers = new Set();
            this.level = LEVELS[1];
            this.kind = 'solo';
            this.phase = 'menu';
            this.me = 0;
            this.nLocal = 2;
            this.st = L.newGame(1);
            this.names = ['Tú'];
            this.aim = { x: 0.12, a: -0.004, s: -0.4, p: 0.62 };
            this.cam = { y: CAM0, z: 0.95 };
            this.sim = null; this.acc = 0; this.banner = null; this.stats = this.newStats(); this.power = null;
            this.build();
            this.cv = Kit.canvas(this.$('#bw-canvas'), this.$('#bw-wrap'), this.$('#bw-stage'), LAND[0], LAND[1], (api) => this.onResize(api));
            this.ctx = this.cv.ctx;
            this.bind();
            this.lobby = new OnlineLobby({
                game: 'bowling', el: this.$('#bw-online'), title: 'BOLOS ONLINE',
                roomNote: `Partida de 10 cuadros por turnos: cada uno tira su cuadro entero. Tienes ${TURN_TIME} s por tirada.`,
                startOptions: (round) => { this.hostFirst = round === 1 ? Math.random() < 0.5 : !this.hostFirst; return { hostFirst: this.hostFirst }; },
                onStart: (ctx) => this.startOnline(ctx),
                onMessage: (m) => this.onNet(m),
                onLost: (info) => this.onPeerLost(info),
                onExit: () => this.showHome(),
                onStatus: () => this.updateSide()
            });
            this.loop = Kit.loop((dt) => this.update(dt), () => this.draw());
            this.loop.start();
            const code = OnlineLobby.inviteCode('bowling');
            if (code) { this.kind = 'online'; this.overlay.hidden = true; this.lobby.show(); this.lobby.join(code); }
            else if (!this.resumeSaved()) this.showHome();
            this.unsubSettings = arcade.on('settings:change', () => this.updateSide());
            this.updateSide();
        }
        newStats() { return { strikes: 0, spares: 0, row: 0, maxRow: 0, open: 0, splits: 0, splitConv: 0, gutters: 0, rolls: 0 }; }

        // ── Plantilla ───────────────────────────────────────
        build() {
            this.root.innerHTML = `
            <div class="game ax-game bowling" style="--ax-accent:${ACCENT}">
                ${Kit.header({ emoji: Nexus.ui.icons.logo('bowling'), title: 'Bolos', pills: [
                    { id: 'frame', icon: '🎳', init: '–', title: 'Cuadro' },
                    { id: 'score', icon: '★', init: '0', title: 'Tu puntuación' },
                    { id: 'ping', icon: '📶', init: '–', title: 'Latencia' }] })}
                <div class="ax-body bw-body">
                    <div class="bw-main">
                        <div class="bw-sheet overflow-x-auto" id="bw-sheet" aria-label="Hoja de puntuación"></div>
                        <div class="ax-stage-wrap" id="bw-wrap">
                            <div class="ax-stage overflow-hidden bw-stage" id="bw-stage">
                                <canvas id="bw-canvas" aria-label="Pista de bolos" tabindex="0"></canvas>
                                <div class="ax-toast fw-bold text-nowrap overflow-hidden" id="bw-toast" role="status"></div>
                            </div>
                            <div class="ax-overlay overflow-y-auto bw-overlay" id="bw-overlay"></div>
                            <div class="ol-overlay justify-content-center overflow-y-auto" id="bw-online" hidden></div>
                        </div>
                        <div class="bw-controls" id="bw-controls">
                            <label class="bw-spin"><span>Efecto <b id="bw-spin-v">–</b></span>
                                <input type="range" min="-100" max="100" step="5" id="bw-spin" aria-label="Efecto: negativo engancha a la izquierda, positivo a la derecha"></label>
                            <div class="bw-power" aria-hidden="true"><i id="bw-power-bar"></i></div>
                            <button class="btn btn-primary btn-glow bw-throw" id="bw-throw" type="button">🎳 Lanzar</button>
                        </div>
                    </div>
                    <aside class="ax-side bw-side">
                        <div class="ax-card"><div class="bw-status" id="bw-status" role="status" aria-live="polite">–</div><div class="bw-clock" id="bw-clock" hidden></div></div>
                        <div class="ax-card bw-pins-card"><h3>Bolos</h3><div class="bw-pins" id="bw-pins"></div></div>
                        <div class="ax-card bw-players" id="bw-players"></div>
                        <div class="ax-card bw-help"><h3>Cómo se tira</h3><p class="text-body-tertiary small m-0" id="bw-tip"></p></div>
                        <div class="ax-card"><div class="bw-actions">
                            <button class="btn btn-ghost" id="bw-resign" type="button">🏳️ Rendirse</button>
                            <button class="btn btn-ghost" id="bw-menu" type="button">☰ Menú</button>
                        </div></div>
                    </aside>
                </div>
            </div>`;
            this.$ = (s) => this.root.querySelector(s);
            this.overlay = this.$('#bw-overlay');
            this.canvas = this.$('#bw-canvas');
        }
        onResize(api) {
            const wrap = this.$('#bw-wrap'), vertical = wrap.clientHeight > wrap.clientWidth * 1.1;
            if (vertical !== !!this.vertical) {
                this.vertical = vertical;
                [api.lw, api.lh] = vertical ? PORT : LAND;
                this.later(() => api.resize(), 0);
            }
        }

        // ── Cámara (perspectiva, desde detrás del jugador) ──
        camera() {
            const W = this.cv.lw, H = this.cv.lh, c = this.cam;
            const C = [0, c.y, c.z], T = [0, Math.min(PIT_Y + 1, c.y + 12), 0];
            const f = norm([T[0] - C[0], T[1] - C[1], T[2] - C[2]]), r = norm(cross(f, [0, 0, 1])), u = cross(r, f);
            this.k = { C, f, r, u, W, H, F: W * (this.vertical ? 2.05 : 1.25), cy: H * (this.vertical ? 0.34 : 0.27) };
        }
        proj(x, y, z) {
            const c = this.k, d = [x - c.C[0], y - c.C[1], z - c.C[2]];
            const cz = Math.max(0.05, dot(d, c.f)), s = c.F / cz;
            return { x: c.W / 2 + dot(d, c.r) * s, y: c.cy - dot(d, c.u) * s, s };
        }
        /** Punto de la pantalla → punto del suelo (z = 0). */
        ground(sx, sy) {
            const c = this.k, a = (sx - c.W / 2) / c.F, b = -(sy - c.cy) / c.F;
            const dir = [c.r[0] * a + c.u[0] * b + c.f[0], c.r[1] * a + c.u[1] * b + c.f[1], c.r[2] * a + c.u[2] * b + c.f[2]];
            if (dir[2] >= -1e-4) return null;
            const t = -c.C[2] / dir[2];
            return { x: c.C[0] + dir[0] * t, y: c.C[1] + dir[1] * t };
        }
        toCanvas(e) { const rc = this.canvas.getBoundingClientRect(); return { x: (e.clientX - rc.left) / rc.width * this.cv.lw, y: (e.clientY - rc.top) / rc.height * this.cv.lh }; }

        // ── Turnos ──────────────────────────────────────────
        get myTurn() { return this.phase === 'aim' && (this.kind === 'solo' || this.kind === 'local' || this.st.cur === this.me); }
        get cpuTurn() { return this.kind === 'cpu' && this.phase === 'aim' && this.st.cur !== this.me; }
        playerInfo(i) {
            if (this.kind === 'online') { const me = OnlineLobby.myInfo(); return i === this.me ? Object.assign({}, me, { me: true }) : Object.assign({ name: 'Rival', avatar: '❔' }, this.lobby.peer || {}, { me: false }); }
            if (this.kind === 'cpu') return i === this.me ? Object.assign({}, OnlineLobby.myInfo(), { me: true }) : { name: `CPU · ${this.level.label}`, avatar: '🤖', bot: true };
            if (this.kind === 'local') return { name: this.names[i] || `Jugador ${i + 1}`, avatar: '🎳', me: false, local: true };
            return Object.assign({}, OnlineLobby.myInfo(), { me: true });
        }
        nameOf(i) { return this.playerInfo(i).name || `Jugador ${i + 1}`; }

        // ── Entrada ─────────────────────────────────────────
        bind() {
            const cv = this.canvas;
            cv.addEventListener('pointerdown', (e) => this.onDown(e));
            cv.addEventListener('pointermove', (e) => this.onMove(e));
            this.onUp = (e) => this.onRelease(e);
            window.addEventListener('pointerup', this.onUp);
            window.addEventListener('pointercancel', this.onUp);
            const sp = this.$('#bw-spin');
            sp.addEventListener('input', () => { if (this.myTurn) { this.aim.s = sp.value / 100; this.sendAim(); this.renderControls(); } });
            const tb = this.$('#bw-throw');
            tb.addEventListener('pointerdown', (e) => { e.preventDefault(); this.chargeStart(); });
            tb.addEventListener('pointerup', () => this.chargeEnd());
            tb.addEventListener('pointerleave', () => this.chargeEnd());
            tb.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); this.chargeStart(); } });
            tb.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); this.chargeEnd(); } });
            this.$('#bw-resign').addEventListener('click', () => this.resign());
            this.$('#bw-menu').addEventListener('click', () => this.openMenu());
            this.overlay.addEventListener('click', (e) => this.onOverlay(e));
            this.onKey = (e) => {
                if (this.destroyed || document.querySelector('.modal-overlay.active') || !this.overlay.hidden) return;
                if (e.target && /input|textarea|select/i.test(e.target.tagName) && e.target.type !== 'range') return;
                if (e.target && e.target.id === 'bw-throw') return;
                if (e.key === ' ' && this.phase === 'roll') { e.preventDefault(); this.ff = e.type === 'keydown'; return; }
                if (!this.myTurn) return;
                const f = e.shiftKey ? 0.25 : 1;
                if (e.type === 'keyup') { if (e.key === ' ') { e.preventDefault(); this.chargeEnd(); } return; }
                if (e.key === 'ArrowLeft') this.aim.x -= 0.02 * f;
                else if (e.key === 'ArrowRight') this.aim.x += 0.02 * f;
                else if (e.key === 'ArrowUp') this.aim.a += 0.002 * f;
                else if (e.key === 'ArrowDown') this.aim.a -= 0.002 * f;
                else if (e.key === 'q' || e.key === 'Q') this.aim.s -= 0.1;
                else if (e.key === 'e' || e.key === 'E') this.aim.s += 0.1;
                else if (e.key === ' ') { e.preventDefault(); if (!e.repeat) this.chargeStart(); return; }
                else return;
                e.preventDefault(); this.clampAim(); this.sendAim(); this.renderControls();
            };
            document.addEventListener('keydown', this.onKey);
            document.addEventListener('keyup', this.onKey);
        }
        clampAim() {
            const a = this.aim;
            a.x = L.clamp(a.x, -LANE_HW + R_BALL, LANE_HW - R_BALL); a.a = L.clamp(a.a, -0.08, 0.08); a.s = L.clamp(Math.round(a.s * 20) / 20, -1, 1); a.p = L.clamp(a.p, 0, 1);
        }
        ballScreen() { return this.proj(this.aim.x, BALL_Y, R_BALL); }
        onDown(e) {
            if (this.phase === 'roll') { this.ff = true; return; }
            if (!this.myTurn) return;
            const p = this.toCanvas(e), b = this.ballScreen(), near = Math.hypot(p.x - b.x, p.y - b.y) < Math.max(46, b.s * R_BALL * 2.6) || p.y > b.y - b.s * R_BALL;
            this.drag = { id: e.pointerId, near, sx: p.x, sy: p.y, kind: near ? '' : 'aim', pts: [{ x: p.x, y: p.y, t: performance.now() }], x0: this.aim.x };
            try { this.canvas.setPointerCapture(e.pointerId); } catch (_) { /* sintético */ }
            if (!near) this.aimAt(p);
            e.preventDefault();
        }
        onMove(e) {
            const d = this.drag; if (!d || d.id !== e.pointerId) return;
            const p = this.toCanvas(e);
            d.pts.push({ x: p.x, y: p.y, t: performance.now() }); if (d.pts.length > 12) d.pts.shift();
            if (!d.kind && Math.hypot(p.x - d.sx, p.y - d.sy) > 10) d.kind = Math.abs(p.x - d.sx) > Math.abs(p.y - d.sy) * 0.9 ? 'move' : p.y < d.sy ? 'flick' : 'move';
            if (d.kind === 'move') { const b = this.ballScreen(); this.aim.x = d.x0 + (p.x - d.sx) / b.s; this.clampAim(); this.sendAim(); }
            else if (d.kind === 'aim') this.aimAt(p);
        }
        onRelease(e) {
            if (this.ff && this.phase === 'roll') this.ff = false;
            const d = this.drag; if (!d || d.id !== e.pointerId) return;
            this.drag = null;
            if (d.kind !== 'flick' || !this.myTurn) return;
            // Deslizar hacia arriba: dirección y fuerza salen del gesto (los últimos ~120 ms)
            const now = performance.now(), pts = d.pts.filter((q) => now - q.t < 140), a = pts[0] || d.pts[0], z = d.pts[d.pts.length - 1];
            const dt = Math.max(16, z.t - a.t) / 1000, vy = (a.y - z.y) / dt, vx = (z.x - a.x) / dt, h = this.cv.lh;
            if (vy < h * 0.4) { this.toast('Desliza la bola hacia arriba más deprisa para lanzarla'); return; }
            this.aim.p = L.clamp((vy / h - 0.4) / 2.6, 0.05, 1);
            this.aim.a = L.clamp(this.aim.a + Math.atan2(vx, vy) * 0.06, -0.08, 0.08);
            this.throwMine();
        }
        /** Apuntar tocando la pista: la bola sale recta hacia ese punto. */
        aimAt(p) {
            const g = this.ground(p.x, p.y);
            if (!g || g.y < 1) return;
            this.aim.a = Math.atan2(g.x - this.aim.x, g.y - BALL_Y); this.clampAim(); this.sendAim();
        }
        chargeStart() { if (!this.myTurn || this.power) return; this.power = { t: 0 }; }
        chargeEnd() { if (!this.power) return; const p = this.power; this.power = null; if (!this.myTurn) return; this.aim.p = powerAt(p.t); this.throwMine(); }

        // ── Partidas ────────────────────────────────────────
        startSolo() { this.newGame('solo', 1, 0); }
        startCpu() { this.newGame('cpu', 2, 0); }
        startLocal() { this.newGame('local', this.nLocal, 0); }
        newGame(kind, n, me) {
            if (this.resultModal) { this.resultModal.close(); this.resultModal = null; }
            this.kind = kind; this.me = me;
            this.st = L.newGame(n);
            if (kind === 'local') this.names = Array.from({ length: n }, (_, i) => (i === 0 ? (OnlineLobby.myInfo().name || 'Jugador 1') : `Jugador ${i + 1}`));
            this.stats = this.newStats(); this.sim = null; this.cpuPlan = null; this.pendingRes = null; this.banner = null;
            this.startedAt = Date.now();
            this.overlay.hidden = true;
            arcade.audio.play('tdRound');
            this.beginRoll();
        }
        beginRoll() {
            if (this.st.over) return;
            this.phase = 'aim';
            this.turnStart = Date.now(); this.timedOut = false; this.power = null; this.ff = false;
            this.save();
            this.updateSide();
            if (this.cpuTurn) this.later(() => this.cpuThink(), 700);
        }
        throwMine() {
            if (!this.myTurn) return;
            this.clampAim();
            const th = this.throwOf(this.aim);
            if (this.kind === 'online') this.lobby.send({ t: 'throw', k: this.st.rolls + 1, th });
            this.startRoll(th);
        }
        throwOf(a) { return { x: a.x, a: a.a, v: V_MIN + a.p * (V_MAX - V_MIN), s: a.s }; }
        startRoll(th) {
            this.lastThrow = th; this.rollBy = this.st.cur;
            this.before = this.st.pins.map((p) => ({ ...p }));
            this.sim = L.createSim(this.st.pins, th);
            this.acc = 0; this.seen = { hits: 0, pins: 0, walls: 0, gutter: false }; this.doneAt = 0;
            this.phase = 'roll'; this.drag = null; this.power = null;
            arcade.audio.play('bwRoll', (th.v - V_MIN) / (V_MAX - V_MIN));
            this.updateSide();
        }
        update(dt) {
            if (this.power) this.power.t += dt;
            if (this.cpuPlan) this.cpuStep(dt);
            if (this.banner) { this.banner.t += dt; if (this.banner.t > 1.6) this.banner = null; }
            // Cámara: sigue a la bola y vuelve al empezar la tirada
            const want = this.phase === 'roll' && this.sim ? Math.min(CAM_END, Math.max(CAM0, this.sim.ball.y - 3.2)) : this.phase === 'result' ? CAM_END : CAM0;
            this.cam.y += (want - this.cam.y) * Math.min(1, dt * (this.phase === 'roll' ? 6 : 3));
            this.cam.z = 0.95 + Math.max(0, Math.min(1, (this.cam.y - CAM0) / (CAM_END - CAM0))) * 0.2;
            if (this.phase === 'roll' && this.sim) {
                this.acc += dt * (this.ff ? 3 : 1);
                let n = 0;
                while (this.acc >= L.DT && n < 4000 && !this.sim.done) { L.step(this.sim); this.acc -= L.DT; n++; }
                this.sounds();
                if (this.sim.done) this.rollEnded();
            }
            if (this.kind === 'online' && this.phase === 'aim') this.tickClock();
        }
        sounds() {
            const ev = this.sim.ev, s = this.seen;
            if (ev.hits.length > s.hits) { arcade.audio.play('bwPin', Math.max(...ev.hits.slice(s.hits))); s.hits = ev.hits.length; }
            if (ev.pinHits.length > s.pins + 2) { arcade.audio.play('bwPin', Math.max(...ev.pinHits.slice(s.pins)) * 0.6); s.pins = ev.pinHits.length; }
            if (ev.gutterAt >= 0 && !s.gutter) { s.gutter = true; arcade.audio.play('bwGutter'); }
        }
        rollEnded() {
            const sim = this.sim;
            this.phase = 'result';
            // Online, quien no tiró espera el resultado de quien tiró
            if (this.kind === 'online' && this.rollBy !== this.me) {
                if (this.pendingRes) { const r = this.pendingRes; this.pendingRes = null; this.later(() => this.applyRemote(r), 900); }
                return;
            }
            const res = L.applyRoll(this.st, sim);
            res.gutter = sim.ev.gutterAt >= 0 && res.knocked === 0;
            if (this.kind === 'online') {
                const pk = this.pack(); this.unpack(pk);
                this.lobby.send({ t: 'res', k: this.st.rolls, st: pk, res });
            }
            this.later(() => this.afterRoll(res), 900);
        }
        pack() { const s = this.st; return { n: s.n, frames: s.frames, cur: s.cur, frame: s.frame, roll: s.roll, over: s.over, rolls: s.rolls, splitNow: s.splitNow, pins: s.pins.map((p) => [Math.round(p.x * 1e4) / 1e4, Math.round(p.y * 1e4) / 1e4, p.up ? 1 : 0]) }; }
        unpack(p) { Object.assign(this.st, { n: p.n, frames: p.frames, cur: p.cur, frame: p.frame, roll: p.roll, over: p.over, rolls: p.rolls, splitNow: p.splitNow, pins: p.pins.map((v) => ({ x: +v[0], y: +v[1], up: !!v[2] })) }); }

        /** Apunta la tirada en las estadísticas, enseña el cartel y pasa a la siguiente. */
        afterRoll(res) {
            this.sim = null;
            const mine = this.countsForMe(res.player);
            if (mine) {
                const s = this.stats; s.rolls++;
                if (res.strike) { s.strikes++; s.row++; s.maxRow = Math.max(s.maxRow, s.row); } else s.row = 0;
                if (res.spare) { s.spares++; if (this.prevSplit) s.splitConv++; }
                if (res.split) s.splits++;
                if (res.gutter) s.gutters++;
                if (res.frameDone && !res.strike && !res.spare && !this.wasMark(res)) s.open++;
            }
            this.prevSplit = res.split;
            const turkey = res.strike && this.consecutive(res.player) >= 3;
            const kind = turkey ? 'turkey' : res.strike ? 'strike' : res.spare ? 'spare' : res.split ? 'split' : res.gutter ? 'gutter' : 'miss';
            this.banner = { kind, text: kind === 'miss' ? (res.knocked === 1 ? '1 bolo' : `${res.knocked} bolos`) : BANNER[kind][0], t: 0, color: BANNER[kind][1] };
            arcade.audio.play(res.strike ? 'bwStrike' : res.spare ? 'achievement' : res.gutter ? 'error' : 'click');
            if (this.st.over) { this.later(() => this.finish('done'), 1200); this.updateSide(); return; }
            this.later(() => { if (!this.destroyed && this.phase === 'result') this.beginRoll(); }, 700);
            this.updateSide();
        }
        /** ¿El cuadro que acaba de terminar tuvo pleno o semipleno? (para contar los cuadros abiertos) */
        wasMark(res) { const fr = this.st.frames[res.player][res.frame] || []; return fr[0] === 10 || (fr.length >= 2 && fr[0] + fr[1] >= 10); }
        /** Plenos seguidos del jugador p hasta ahora. */
        consecutive(p) { let n = 0; for (const v of this.st.frames[p].flat().reverse()) { if (v === 10) n++; else break; } return n; }
        countsForMe(p) { return this.kind !== 'local' && p === this.me; }

        // ── CPU ─────────────────────────────────────────────
        cpuThink() {
            if (!this.cpuTurn || this.cpuPlan) return;
            const th = L.aiThrow(this.st.pins, this.level.id);
            this.cpuPlan = { th, t: 0, from: { ...this.aim } };
            this.updateSide();
        }
        cpuStep(dt) {
            const c = this.cpuPlan; if (!c || this.phase !== 'aim') { this.cpuPlan = null; return; }
            c.t += dt;
            const k = Math.min(1, c.t / 1.1), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
            this.aim.x = c.from.x + (c.th.x - c.from.x) * e; this.aim.a = c.from.a + (c.th.a - c.from.a) * e; this.aim.s = c.from.s + (c.th.s - c.from.s) * e;
            this.aim.p = Math.min(1, Math.max(0, c.t - 1.1) / 0.5) * (c.th.v - V_MIN) / (V_MAX - V_MIN);
            if (c.t > 1.7) { this.cpuPlan = null; this.startRoll(c.th); }
        }

        // ── Online ──────────────────────────────────────────
        startOnline({ role, opts }) {
            const me = role === 'host' ? 0 : 1, first = opts.hostFirst ? 0 : 1;
            this.newGame('online', 2, me === first ? 0 : 1);
            Nexus.ui.toast(first === me ? 'Empiezas tú: ¡a por el pleno!' : 'Empieza tu rival', { icon: '🎳' });
        }
        sendAim() {
            if (this.kind !== 'online' || !this.myTurn) return;
            const now = Date.now();
            if (now - (this.aimSent || 0) < 90) { clearTimeout(this.aimTimer); this.aimTimer = this.later(() => this.sendAim(), 100); return; }
            this.aimSent = now;
            const r = (v) => Math.round(v * 1e4) / 1e4;
            this.lobby.send({ t: 'aim', x: r(this.aim.x), a: r(this.aim.a), s: r(this.aim.s) });
        }
        onNet(m) {
            if (this.kind !== 'online') return;
            const theirs = this.phase === 'aim' && this.st.cur !== this.me;
            if (m.t === 'aim' && theirs) { this.aim.x = +m.x || 0; this.aim.a = +m.a || 0; this.aim.s = +m.s || 0; this.clampAim(); this.renderControls(); }
            else if (m.t === 'throw') {
                if (!theirs || m.k !== this.st.rolls + 1 || !m.th) { this.lobby.send({ t: 'sync?' }); return; }
                Object.assign(this.aim, { x: +m.th.x, a: +m.th.a, s: +m.th.s, p: (+m.th.v - V_MIN) / (V_MAX - V_MIN) });
                this.startRoll({ x: +m.th.x, a: +m.th.a, v: +m.th.v, s: +m.th.s });
            } else if (m.t === 'res') {
                if (this.phase === 'roll') this.pendingRes = m; else this.applyRemote(m);
            } else if (m.t === 'to') {
                if (this.phase === 'aim' && m.th) this.startRoll(m.th);
            } else if (m.t === 'sync?') {
                if (this.phase === 'aim' || this.phase === 'over') this.lobby.send({ t: 'state', st: this.pack() });
            } else if (m.t === 'state') {
                if (this.phase !== 'roll' && m.st) { this.unpack(m.st); if (this.st.over) this.finish('done'); else this.beginRoll(); }
            } else if (m.t === 'resign') {
                if (this.phase !== 'over' && this.phase !== 'menu') this.finish('resign', this.me);
            }
        }
        applyRemote(m) {
            if (m.st) this.unpack(m.st);
            this.afterRoll(m.res || { knocked: 0, player: 1 - this.me, frame: this.st.frame });
        }
        tickClock() {
            const left = TURN_TIME - (Date.now() - this.turnStart) / 1000, el = this.$('#bw-clock'), txt = `⏱️ ${Math.max(0, Math.ceil(left))} s`;
            if (el.textContent !== txt) { el.textContent = txt; el.classList.toggle('low', left < 8); }
            if (left <= 0 && this.st.cur === this.me && !this.timedOut) {
                // Se acaba el tiempo: la bola sale sola con lo que hubiera apuntado
                this.timedOut = true; this.power = null; this.drag = null;
                const th = this.throwOf(Object.assign({}, this.aim, { p: Math.max(0.4, this.aim.p) }));
                this.lobby.send({ t: 'throw', k: this.st.rolls + 1, th });
                this.toast('⏱️ Se acabó el tiempo: la bola sale sola');
                this.startRoll(th);
            }
        }
        onPeerLost({ wasPlaying }) {
            if (wasPlaying && this.kind === 'online' && this.phase !== 'over' && this.phase !== 'menu') this.finish('forfeit', this.me);
            this.updateSide();
        }

        resign() {
            if (this.phase === 'over' || this.phase === 'menu') return;
            const quiet = this.kind === 'solo' || this.kind === 'local';
            Nexus.ui.modal.confirm({ title: quiet ? 'Dejar la partida' : 'Rendirse', icon: '🏳️', danger: !quiet, confirmLabel: quiet ? 'Dejarla' : 'Rendirme',
                message: quiet ? 'La partida se deja sin contar.' : 'La partida contará como derrota.' }).then((ok) => {
                if (!ok || this.destroyed || this.phase === 'over' || this.phase === 'menu') return;
                this.sim = null; this.cpuPlan = null;
                if (quiet) { this.phase = 'menu'; this.st.over = true; this.save(); this.showHome(); return; }
                if (this.kind === 'online') this.lobby.send({ t: 'resign' });
                this.finish('resign', this.kind === 'cpu' ? 1 : 1 - this.me);
            });
        }

        // ── Fin ─────────────────────────────────────────────
        finish(reason, forcedWinner = null) {
            if (this.phase === 'over') return;
            this.phase = 'over'; this.cpuPlan = null; this.power = null;
            const online = this.kind === 'online', st = this.st;
            if (online) this.lobby.gameOver();
            this.save();
            const totals = st.frames.map((f) => L.score(f).total);
            this.updateSide();
            if (this.kind === 'local') { this.finishLocal(totals); return; }
            const mine = totals[this.me], best = Math.max(...totals);
            const won = this.kind === 'solo' ? mine >= 120 : forcedWinner !== null ? forcedWinner === this.me : mine === best && totals.filter((t) => t === best).length === 1;
            const s = this.stats, mode = this.kind === 'solo' ? 'solo' : online ? 'online' : this.level.id;
            const mult = this.kind === 'solo' ? 1 : online ? 2 : this.level.mult;
            const complete = reason === 'done';
            const time = Math.round((Date.now() - this.startedAt) / 1000);
            const result = arcade.finish({
                game: 'bowling', mode, won, score: complete ? mine : 0, time, xp: Math.round((complete ? 15 + mine / 6 : 5) * (won ? 1.6 : 1) * mult),
                extra: { online, solo: this.kind === 'solo', level: mode, reason, total: mine, complete, strikes: s.strikes, spares: s.spares, maxRow: s.maxRow,
                    clean: complete && s.open === 0, splitConv: s.splitConv, gutters: s.gutters, perfect: complete && mine === 300 }
            });
            arcade.audio.play(won ? 'win' : 'lose');
            const foe = online ? ((this.lobby.peer && this.lobby.peer.name) || 'tu rival') : `la CPU (${this.level.label})`;
            const actions = online ? [
                { label: '🔄 Revancha', kind: 'primary', onClick: () => this.later(() => this.lobby.ready(), 50) },
                { label: '🚪 Salir de la sala', kind: 'ghost', onClick: () => this.later(() => { this.lobby.leave(); this.lobby.show(); }, 50) }
            ] : [
                { label: '🔄 Otra partida', kind: 'primary', onClick: () => this.later(() => (this.kind === 'solo' ? this.startSolo() : this.startCpu()), 50) },
                { label: '☰ Menú', kind: 'ghost', onClick: () => this.later(() => this.showHome(), 50) }
            ];
            this.later(() => {
                if (this.destroyed) return;
                const rm = this.resultModal = Nexus.ui.modal.resultModal({
                    emoji: mine === 300 ? '👑' : won ? '🏆' : '🎳', kind: won ? 'win' : 'lose',
                    title: this.kind === 'solo' ? (mine === 300 ? '¡PARTIDA PERFECTA!' : `${mine} PUNTOS`) : won ? '¡VICTORIA!' : reason === 'resign' && forcedWinner !== this.me ? 'TE HAS RENDIDO' : 'DERROTA',
                    subtitle: this.kind === 'solo' ? (complete ? '10 cuadros' : '') : `${mine} – ${totals[1 - this.me] || 0} contra ${foe}${reason === 'forfeit' ? ' · abandonó' : ''}`,
                    stats: [{ label: 'Puntos', value: String(mine) }, { label: 'Plenos', value: String(s.strikes) }, { label: 'Semiplenos', value: String(s.spares) }, { label: 'Tiempo', value: formatTime(time) }],
                    result, actions
                });
                if (online && rm && rm.closed) rm.closed.then(() => { if (this.resultModal === rm) this.resultModal = null; if (!this.destroyed && this.phase === 'over' && this.lobby.active === false) this.lobby.afterGame(); });
            }, 800);
        }
        finishLocal(totals) {
            arcade.audio.play('win');
            const order = totals.map((t, i) => ({ t, i })).sort((a, b) => b.t - a.t);
            this.later(() => {
                if (this.destroyed) return;
                this.resultModal = Nexus.ui.modal.resultModal({
                    emoji: '🏆', kind: '', title: `GANA ${this.nameOf(order[0].i).toUpperCase()}`, subtitle: order.map((o) => `${this.nameOf(o.i)}: ${o.t}`).join(' · '),
                    stats: order.map((o, k) => ({ label: `${k + 1}.º ${this.nameOf(o.i)}`, value: String(o.t) })),
                    result: { xp: 0, unlocked: [], records: {} },
                    actions: [{ label: '🔄 Otra partida', kind: 'primary', onClick: () => this.later(() => this.startLocal(), 50) }, { label: '☰ Menú', kind: 'ghost', onClick: () => this.later(() => this.showHome(), 50) }]
                });
            }, 800);
        }

        // ── Guardado ────────────────────────────────────────
        saveKey() { const u = arcade.player(); return u ? `run:${u.id}:bowling` : null; }
        save() {
            const k = this.saveKey(); if (!k) return;
            if (this.kind === 'online' || this.phase !== 'aim' || this.st.over) { arcade.local.remove(k); return; }
            arcade.local.set(k, { v: 1, kind: this.kind, level: this.level.id, me: this.me, names: this.names, st: this.st, stats: this.stats, startedAt: this.startedAt, aim: this.aim });
        }
        resumeSaved() {
            const k = this.saveKey(); if (!k) return false;
            const r = arcade.local.get(k);
            if (!r || r.v !== 1 || !r.st || !Array.isArray(r.st.frames) || !Array.isArray(r.st.pins) || r.st.pins.length !== 10) return false;
            this.kind = ['solo', 'cpu', 'local'].includes(r.kind) ? r.kind : 'solo';
            this.level = LEVELS.find((l) => l.id === r.level) || this.level;
            this.me = 0; this.names = Array.isArray(r.names) ? r.names : this.names;
            this.st = r.st; this.stats = Object.assign(this.newStats(), r.stats || {});
            if (r.aim) Object.assign(this.aim, r.aim);
            this.startedAt = Date.now() - Math.min(3600e3, Math.max(0, Date.now() - (r.startedAt || Date.now())));
            this.overlay.hidden = true;
            Nexus.ui.toast('Partida recuperada', { icon: '🎳' });
            this.beginRoll();
            return true;
        }

        // ── Menús ───────────────────────────────────────────
        showHome() {
            if (this.phase !== 'aim' && this.phase !== 'roll' && this.phase !== 'result') this.phase = 'menu';
            const playing = this.phase === 'aim';
            this.overlay.hidden = false;
            const best = arcade.stats('bowling');
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                <div class="bw-logo lh-1 justify-content-center"><span aria-hidden="true">🎳</span> BOLOS</div>
                <p class="ax-sub">10 cuadros, plenos y semiplenos: tira la bola y derriba los 10 bolos.</p>
                <div class="bw-choices">
                    <button type="button" class="bw-choice" data-do="solo"><span>🎯</span><strong>Solo</strong><small>Tu mejor partida (de 0 a 300)</small></button>
                    <button type="button" class="bw-choice" data-do="go-cpu"><span>🤖</span><strong>Contra la máquina</strong><small>4 niveles, de Fácil a Maestro</small></button>
                    <button type="button" class="bw-choice" data-do="go-online"><span>🌐</span><strong>Online 1 contra 1</strong><small>Crea una sala o entra con un código</small></button>
                    <button type="button" class="bw-choice" data-do="go-local"><span>👥</span><strong>2 a 4 jugadores</strong><small>En el mismo dispositivo, por turnos</small></button>
                </div>
                ${best.played ? `<div class="ax-best">Mejor partida: <b>${formatNumber(best.bestScore || 0)}</b> puntos · ${best.played} jugadas</div>` : ''}
                <details class="bw-rules text-start text-body-secondary"><summary>📖 Reglas y puntuación</summary>
                    <ul>
                        <li>Una partida son <b>10 cuadros</b>. En cada uno tienes dos bolas para tirar los 10 bolos.</li>
                        <li><b>Pleno</b> (X): los 10 con la primera bola. Vale 10 más lo que tires en tus dos bolas siguientes.</li>
                        <li><b>Semipleno</b> (/): los 10 entre las dos bolas. Vale 10 más tu siguiente bola.</li>
                        <li>En el décimo cuadro, con pleno o semipleno tiras una tercera bola. Lo máximo son 300 puntos (12 plenos).</li>
                        <li><b>Split</b>: tras la primera bola, con el bolo 1 caído, quedan bolos separados. Hacer semipleno de un split tiene premio.</li>
                        <li>Si la bola cae al canal, ya no toca ningún bolo.</li>
                    </ul></details>
                ${playing ? '<div class="ax-play-row"><button class="btn btn-ghost" data-do="close" type="button">▶ Volver a la partida</button></div>' : ''}
            </div>`;
        }
        showCpu() {
            const ms = arcade.stats('bowling').byMode[this.level.id];
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                <h2 class="ax-big m-0">CONTRA LA MÁQUINA</h2>
                ${Kit.modeCards(LEVELS.map((l) => ({ ...l, desc: l.desc + ' (×' + String(l.mult).replace('.', ',') + ')' })), this.level.id)}
                <div class="ax-best">${ms && ms.played ? `Contra ${esc(this.level.label)}: <b>${ms.wins}</b> victorias en ${ms.played} partidas` : `Aún no has jugado contra el nivel ${esc(this.level.label)}`}</div>
                <div class="ax-play-row"><button class="btn btn-ghost" data-do="home" type="button">← Volver</button><button class="btn btn-primary btn-glow" data-do="start" type="button">▶ Jugar · ${esc(this.level.label)}</button></div>
            </div>`;
        }
        showLocal() {
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                <h2 class="ax-big m-0">VARIOS JUGADORES</h2>
                <p class="ax-sub">Cada uno tira su cuadro y pasa el dispositivo al siguiente. No cuenta para las estadísticas.</p>
                <div class="btn-group segmented bw-n" role="group" aria-label="Jugadores">${[2, 3, 4].map((n) => `<button type="button" class="btn ${this.nLocal === n ? 'active' : ''}" data-n="${n}">${n} jugadores</button>`).join('')}</div>
                <div class="ax-play-row"><button class="btn btn-ghost" data-do="home" type="button">← Volver</button><button class="btn btn-primary btn-glow" data-do="local" type="button">▶ Empezar</button></div>
            </div>`;
        }
        openMenu() {
            if (this.kind === 'online' && this.phase !== 'over' && this.phase !== 'menu') { Nexus.ui.toast('En una partida online sólo puedes rendirte', { icon: 'ℹ️' }); return; }
            if (this.kind === 'online' && this.lobby.net) { this.lobby.showRoom(); return; }
            this.showHome();
        }
        onOverlay(e) {
            const lv = e.target.closest('[data-mode]');
            if (lv) { this.level = LEVELS.find((l) => l.id === lv.dataset.mode) || this.level; arcade.audio.play('click'); this.showCpu(); return; }
            const nb = e.target.closest('[data-n]');
            if (nb) { this.nLocal = +nb.dataset.n; arcade.audio.play('click'); this.showLocal(); return; }
            const b = e.target.closest('[data-do]'); if (!b) return;
            arcade.audio.play('click');
            const d = b.dataset.do;
            if (d === 'solo') this.startSolo();
            else if (d === 'go-cpu') this.showCpu();
            else if (d === 'go-local') this.showLocal();
            else if (d === 'local') this.startLocal();
            else if (d === 'go-online') { this.save(); this.overlay.hidden = true; this.phase = 'menu'; this.lobby.show(); }
            else if (d === 'home') this.showHome();
            else if (d === 'start') this.startCpu();
            else if (d === 'close') this.overlay.hidden = true;
        }

        // ── Panel ───────────────────────────────────────────
        toast(msg) { const t = this.$('#bw-toast'); if (!t) return; t.textContent = msg; t.classList.add('show'); clearTimeout(this.toastT); this.toastT = this.later(() => t.classList.remove('show'), 2400); }
        updateSide() {
            if (this.destroyed) return;
            const st = this.st, playing = this.phase !== 'menu' && this.phase !== 'over';
            // Hoja de puntuación
            const rows = st.frames.map((frames, p) => {
                const sc = L.score(frames);
                const cells = Array.from({ length: 10 }, (_, f) => {
                    const fr = frames[f] || [], mk = L.marks(fr, f), boxes = f === 9 ? 3 : 2, cur = playing && st.cur === p && st.frame === f;
                    return `<td class="${cur ? 'cur' : ''}${f === 9 ? ' tenth' : ''}"><div class="bw-rolls">${Array.from({ length: boxes }, (_, k) => `<i class="${mk[k] === 'X' ? 'x' : mk[k] === '/' ? 'sp' : ''}">${mk[k] || ''}</i>`).join('')}</div><b>${sc.totals[f] != null ? sc.totals[f] : ''}</b></td>`;
                }).join('');
                return `<tr class="${playing && st.cur === p ? 'turn' : ''}"><th><span class="bw-dot" style="--c:${COLORS[p]}"></span>${esc(this.nameOf(p))}</th>${cells}<td class="bw-total">${sc.total}</td></tr>`;
            }).join('');
            const sheet = `<table class="bw-table"><thead><tr><th></th>${Array.from({ length: 10 }, (_, f) => `<th>${f + 1}</th>`).join('')}<th>Total</th></tr></thead><tbody>${rows}</tbody></table>`;
            const se = this.$('#bw-sheet'); if (se.dataset.h !== sheet) { se.dataset.h = sheet; se.innerHTML = sheet; const c = se.querySelector('td.cur'); if (c && se.scrollWidth > se.clientWidth) se.scrollLeft = Math.max(0, c.offsetLeft - se.clientWidth / 2); }
            // Bolos en pie (vistos desde arriba, el 1 abajo)
            const pins = L.SPOTS.map((s, i) => { const up = st.pins[i] && st.pins[i].up; return `<i class="${up ? 'up' : ''}" style="left:${50 + s.x / 0.5 * 42}%;bottom:${8 + (s.y - HEAD_Y) / 0.8 * 78}%">${i + 1}</i>`; }).join('');
            this.$('#bw-pins').innerHTML = pins;
            // Jugadores
            const pl = Array.from({ length: st.n }, (_, i) => {
                const p = this.playerInfo(i);
                return { info: p, cls: playing && st.cur === i ? 'turn' : '', html: `<span class="bw-pl-av">${p.local ? `<span class="bw-ball-ic" style="--c:${COLORS[i]}"></span>` : playersMod.av(p, 'sm')}</span>
                    <span class="bw-pl-info"><b>${esc(p.name || '')}${p.me && st.n > 1 ? ' <small>(tú)</small>' : ''}</b>${p.local || p.bot ? '' : playersMod.tags(p, 'bowling', { level: false, of: false, hideUnranked: true })}<small>${L.score(st.frames[i]).total} puntos</small></span>
                    ${playing && st.cur === i && this.cpuPlan ? '<span class="bw-thinking"><i></i><i></i><i></i></span>' : ''}` };
            });
            playersMod.paintList(this.$('#bw-players'), pl, 'bw-pl');
            // Estado
            let s;
            if (this.phase === 'menu') s = 'Elige un modo para empezar';
            else if (this.phase === 'over') s = '🏁 Partida terminada';
            else if (this.phase === 'roll') s = 'La bola rueda…';
            else if (this.phase === 'result') s = 'Recogiendo los bolos…';
            else {
                const who = st.n > 1 ? `${this.nameOf(st.cur)} · ` : '', fr = `cuadro ${st.frame + 1}, bola ${st.roll + 1}`;
                s = this.myTurn ? `${who}Te toca: ${fr}` : this.kind === 'cpu' ? `🤖 Tira la CPU (${fr})` : `Tira ${this.nameOf(st.cur)} (${fr})`;
                if (st.splitNow) s += ' · ¡split!';
            }
            const ste = this.$('#bw-status'); if (ste.textContent !== s) ste.textContent = s;
            this.$('#bw-clock').hidden = !(this.kind === 'online' && this.phase === 'aim');
            this.$('#bw-resign').disabled = !playing;
            this.$('#bw-resign').textContent = this.kind === 'solo' || this.kind === 'local' ? '🏳️ Dejar' : '🏳️ Rendirse';
            this.$('#bw-controls').classList.toggle('off', !this.myTurn);
            this.$('#bw-throw').disabled = !this.myTurn;
            const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
            const tip = coarse ? 'Arrastra la bola a los lados para colocarte y toca la pista para apuntar. Elige el efecto y desliza la bola hacia arriba para lanzar (más rápido, más fuerte), o mantén «Lanzar» y suelta.'
                : 'Arrastra la bola a los lados (o ← →) y pincha en la pista para apuntar (↑ ↓ para afinar). Efecto con la barra o Q E. Lanza deslizando la bola hacia arriba o mantén «Lanzar» (o espacio) y suelta con la fuerza que quieras.';
            const te = this.$('#bw-tip'); if (te.textContent !== tip) te.textContent = tip;
            const pill = (id, v) => { const el = this.root.querySelector(`[data-pill="${id}"]`); if (el && el.textContent !== v) el.textContent = v; };
            pill('frame', playing ? `${st.frame + 1}/10` : '–');
            pill('score', String(L.score(st.frames[this.kind === 'local' ? st.cur : this.me] || []).total));
            pill('ping', this.kind === 'online' && this.lobby.rtt != null ? Math.round(this.lobby.rtt) + ' ms' : '–');
            this.renderControls();
        }
        renderControls() {
            const sp = this.$('#bw-spin'), v = Math.round(this.aim.s * 100);
            if (document.activeElement !== sp) sp.value = v;
            const t = v === 0 ? 'recta' : `${Math.abs(v)} % ${v < 0 ? '↶ izquierda' : '↷ derecha'}`;
            const sv = this.$('#bw-spin-v'); if (sv.textContent !== t) sv.textContent = t;
        }

        // ── Dibujo ──────────────────────────────────────────
        draw() {
            const ctx = this.ctx, W = this.cv.lw, H = this.cv.lh;
            this.camera();
            // Fondo: la bolera a oscuras con luces de neón
            const bg = ctx.createLinearGradient(0, 0, 0, H);
            bg.addColorStop(0, '#0b0820'); bg.addColorStop(0.45, '#1a0f3a'); bg.addColorStop(1, '#0c0a1d');
            ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
            this.drawAlley(ctx);
            // Bolos y bola, de lejos a cerca
            const sim = this.sim, pins = sim ? sim.pins : this.st.pins.map((p, i) => ({ id: i, x: p.x, y: p.y, gone: !p.up, down: false, tilt: 0, dir: 0 }));
            const items = pins.filter((p) => !p.gone && p.y > this.cam.y + 0.4).map((p) => ({ y: p.y, draw: () => this.drawPin(ctx, p) }));
            const b = sim ? sim.ball : { x: this.aim.x, y: BALL_Y, gutter: false, roll: 0 };
            if (b.y < PIT_Y + 0.3 && b.y > this.cam.y + 0.3 && (this.phase === 'aim' || this.phase === 'roll' || sim)) items.push({ y: b.y, draw: () => this.drawBall(ctx, b) });
            items.sort((p, q) => q.y - p.y).forEach((it) => it.draw());
            if (this.phase === 'aim') this.drawAim(ctx);
            this.drawPower(ctx);
            if (this.banner) this.drawBanner(ctx);
        }
        /** Rectángulo en el suelo (o a una altura z) entre y0 e y1, recortado delante de la cámara. */
        quad(ctx, x0, x1, y0, y1, z, fill) {
            const near = this.cam.y + 0.35; if (y1 <= near) return null;
            y0 = Math.max(y0, near);
            const a = this.proj(x0, y0, z), b = this.proj(x1, y0, z), c = this.proj(x1, y1, z), d = this.proj(x0, y1, z);
            ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
            return { a, b, c, d };
        }
        drawAlley(ctx) {
            const W = this.cv.lw, far = PIT_Y + 0.9;
            // Pistas vecinas a oscuras y tablas laterales
            this.quad(ctx, -6, 6, -6, far, 0, '#120c26');
            for (const sx of [-1, 1]) {
                this.quad(ctx, sx < 0 ? -WALL - 0.12 : WALL, sx < 0 ? -WALL : WALL + 0.12, -6, far, 0.02, '#2b1d52');
                this.quad(ctx, sx < 0 ? -WALL - 1.4 : WALL + 0.12, sx < 0 ? -WALL - 0.12 : WALL + 1.4, -6, far, 0, '#1c1338');
            }
            // Canales
            const gut = this.quad(ctx, -LANE_HW - GUTTER, -LANE_HW, -0.2, PIT_Y, -0.02, '#3a3f55');
            this.quad(ctx, LANE_HW, LANE_HW + GUTTER, -0.2, PIT_Y, -0.02, '#3a3f55');
            void gut;
            // Zona de aproximación y pista de madera
            const appr = ctx.createLinearGradient(0, this.proj(0, -4, 0).y, 0, this.proj(0, 0, 0).y);
            appr.addColorStop(0, '#caa271'); appr.addColorStop(1, '#b98c57');
            this.quad(ctx, -LANE_HW - GUTTER, LANE_HW + GUTTER, -5, -0.02, 0, appr);
            const lane = this.quad(ctx, -LANE_HW, LANE_HW, 0, HEAD_Y - 0.4, 0, '#d9b07a');
            if (lane) {
                const g = ctx.createLinearGradient(lane.a.x, 0, lane.b.x, 0);
                g.addColorStop(0, 'rgba(120,70,20,.18)'); g.addColorStop(0.5, 'rgba(255,255,255,.10)'); g.addColorStop(1, 'rgba(120,70,20,.18)');
                this.quad(ctx, -LANE_HW, LANE_HW, 0, HEAD_Y - 0.4, 0, g);
            }
            this.quad(ctx, -LANE_HW, LANE_HW, HEAD_Y - 0.4, PIT_Y, 0, '#e8c896');
            // Tablas (39) y brillo del aceite
            ctx.strokeStyle = 'rgba(110,64,20,.22)'; ctx.lineWidth = 1;
            const near = Math.max(0, this.cam.y + 0.35);
            ctx.beginPath();
            for (let i = 1; i < 39; i++) { const x = -LANE_HW + i * (2 * LANE_HW / 39), a = this.proj(x, near, 0), b = this.proj(x, PIT_Y, 0); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
            ctx.stroke();
            if (L.OIL > near) {
                const o = this.quad(ctx, -LANE_HW * 0.8, LANE_HW * 0.8, near, L.OIL, 0.001, 'rgba(255,255,255,.05)'); void o;
            }
            // Línea de falta, puntos y flechas
            this.quad(ctx, -LANE_HW - GUTTER, LANE_HW + GUTTER, -0.02, 0.02, 0.002, '#e11d48');
            ctx.fillStyle = '#5b3412';
            for (const [yy, boards] of [[2.13, [3, 5, 8, 11, 14]], [4.57, [5, 10, 15, 20]]]) {
                if (yy < near) continue;
                for (const bd of boards) for (const sgn of bd === 20 ? [1] : [-1, 1]) {
                    const x = sgn * (LANE_HW - bd * (2 * LANE_HW / 39)) * (bd === 20 ? 0 : 1);
                    if (yy === 4.57) { const t = this.proj(x, yy + 0.18, 0.001), l = this.proj(x - 0.012, yy, 0.001), r = this.proj(x + 0.012, yy, 0.001); ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.lineTo(l.x, l.y); ctx.lineTo(r.x, r.y); ctx.closePath(); ctx.fill(); }
                    else { const c = this.proj(x, yy, 0.001); ctx.beginPath(); ctx.ellipse(c.x, c.y, Math.max(1, c.s * 0.008), Math.max(0.6, c.s * 0.004), 0, 0, Math.PI * 2); ctx.fill(); }
                }
            }
            // Puntos de los bolos
            ctx.fillStyle = 'rgba(90,50,15,.22)';
            for (const s of L.SPOTS) { if (s.y < near) continue; const c = this.proj(s.x, s.y, 0.001); ctx.beginPath(); ctx.ellipse(c.x, c.y, c.s * 0.03, c.s * 0.012, 0, 0, Math.PI * 2); ctx.fill(); }
            // Foso y panel de neón encima de los bolos
            const pit = this.quad(ctx, -LANE_HW - GUTTER, LANE_HW + GUTTER, PIT_Y, PIT_Y + 0.9, -0.05, '#05030c'); void pit;
            const tl = this.proj(-LANE_HW - GUTTER - 0.1, PIT_Y + 0.6, 1.2), br = this.proj(LANE_HW + GUTTER + 0.1, PIT_Y + 0.6, 0.72), bb = this.proj(0, PIT_Y + 0.6, 0);
            if (this.cam.y + 0.35 < PIT_Y + 0.6) {
                ctx.fillStyle = '#05030c'; ctx.fillRect(tl.x, br.y, br.x - tl.x, bb.y - br.y);
                const pg = ctx.createLinearGradient(tl.x, tl.y, br.x, br.y);
                pg.addColorStop(0, '#3b0764'); pg.addColorStop(0.5, '#6d28d9'); pg.addColorStop(1, '#be185d');
                ctx.fillStyle = pg; ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
                ctx.save(); ctx.shadowColor = '#f472b6'; ctx.shadowBlur = Math.max(4, (br.x - tl.x) * 0.04);
                ctx.fillStyle = '#fdf2f8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.font = `900 italic ${Math.max(6, (br.y - tl.y) * 0.42)}px Inter, system-ui, sans-serif`;
                ctx.fillText('NEXUS BOWLING', (tl.x + br.x) / 2, (tl.y + br.y) / 2 + 1);
                ctx.restore();
            }
            void W;
        }
        /** Bolo: en pie o cayendo/tumbado hacia su dirección (se dibuja su silueta a lo largo de su eje). */
        drawPin(ctx, p) {
            const th = (p.tilt || 0) * Math.PI / 2 * 0.98, cd = Math.cos(p.dir || 0), sd = Math.sin(p.dir || 0);
            const at = (h) => [p.x + cd * Math.sin(th) * h, p.y + sd * Math.sin(th) * h, Math.cos(th) * h + (th ? Math.sin(th) * 0.045 : 0)];
            const sh = this.proj(p.x, p.y, 0.001);
            ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(sh.x, sh.y, sh.s * 0.07, sh.s * 0.025, 0, 0, Math.PI * 2); ctx.fill();
            const pts = PROFILE.map(([h, r]) => { const q = at(h), s = this.proj(q[0], q[1], q[2]); return { x: s.x, y: s.y, w: r * s.s }; });
            // Eje en pantalla → perpendicular para el ancho
            const ax = pts[pts.length - 1].x - pts[0].x, ay = pts[pts.length - 1].y - pts[0].y, al = Math.hypot(ax, ay) || 1, nx = -ay / al, ny = ax / al;
            const left = pts.map((q) => [q.x + nx * q.w, q.y + ny * q.w]), right = pts.map((q) => [q.x - nx * q.w, q.y - ny * q.w]).reverse();
            const shape = () => { ctx.beginPath(); ctx.moveTo(left[0][0], left[0][1]); for (const q of left.slice(1)) ctx.lineTo(q[0], q[1]); for (const q of right) ctx.lineTo(q[0], q[1]); ctx.closePath(); };
            const g = ctx.createLinearGradient(pts[4].x + nx * pts[4].w, pts[4].y + ny * pts[4].w, pts[4].x - nx * pts[4].w, pts[4].y - ny * pts[4].w);
            g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#f1f1f4'); g.addColorStop(1, '#a8a9b8');
            shape(); ctx.fillStyle = g; ctx.fill();
            // Rayas rojas del cuello
            ctx.save(); shape(); ctx.clip();
            ctx.strokeStyle = '#dc2626';
            for (const [h, w] of [[0.272, 0.016], [0.296, 0.008]]) { const q = at(h), s = this.proj(q[0], q[1], q[2]); ctx.lineWidth = Math.max(1, w * s.s); ctx.beginPath(); ctx.moveTo(s.x + nx * 0.06 * s.s, s.y + ny * 0.06 * s.s); ctx.lineTo(s.x - nx * 0.06 * s.s, s.y - ny * 0.06 * s.s); ctx.stroke(); }
            ctx.restore();
        }
        drawBall(ctx, b) {
            const z = b.gutter ? R_BALL - 0.06 : R_BALL, c = this.proj(b.x, b.y, z), r = Math.max(2, c.s * R_BALL);
            const sh = this.proj(b.x, b.y, b.gutter ? -0.05 : 0.001);
            ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(sh.x, sh.y, r * 1.05, r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
            const col = COLORS[(this.phase === 'roll' ? this.rollBy : this.st.cur) % COLORS.length];
            const g = ctx.createRadialGradient(c.x - r * 0.35, c.y - r * 0.4, r * 0.1, c.x, c.y, r);
            g.addColorStop(0, '#ffffff'); g.addColorStop(0.18, col); g.addColorStop(1, shade(col, -0.65));
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.fill();
            // Agujeros de los dedos (giran con la bola)
            const ph = -(b.roll || 0) + 0.6;
            if (Math.cos(ph) > 0) {
                ctx.fillStyle = 'rgba(8,8,20,.85)';
                const oy = -Math.sin(ph) * r * 0.55, sq = Math.max(0.2, Math.cos(ph));
                for (const [dx, dy, rr] of [[-0.22, 0, 0.12], [0.22, 0, 0.12], [0, 0.32, 0.14]]) { ctx.beginPath(); ctx.ellipse(c.x + dx * r, c.y + oy + dy * r * sq, rr * r, rr * r * sq, 0, 0, Math.PI * 2); ctx.fill(); }
            }
        }
        drawAim(ctx) {
            const mine = this.myTurn, guide = arcade.settings.get('bowling.guide') || 'short';
            const th = this.throwOf(Object.assign({}, this.aim, { p: this.power ? powerAt(this.power.t) : this.aim.p || 0.6 }));
            if (guide !== 'off' || !mine) {
                const pts = L.path(th, guide === 'full' && mine ? HEAD_Y : L.OIL - 1);
                ctx.save(); ctx.setLineDash([4, 7]); ctx.lineWidth = 2; ctx.strokeStyle = mine ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.35)';
                ctx.beginPath(); let first = true;
                for (const q of pts) { if (q.y < this.cam.y + 0.4) continue; const s = this.proj(q.x, q.y, 0.004); if (first) { ctx.moveTo(s.x, s.y); first = false; } else ctx.lineTo(s.x, s.y); }
                ctx.stroke(); ctx.restore();
            }
            // Flecha de dirección delante de la bola
            const a = this.proj(this.aim.x, BALL_Y + 0.35, 0.004), b2 = this.proj(this.aim.x + Math.sin(this.aim.a) * 2.2, BALL_Y + 0.35 + Math.cos(this.aim.a) * 2.2, 0.004);
            ctx.strokeStyle = ACCENT; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
        }
        drawPower(ctx) {
            const bar = this.$('#bw-power-bar');
            const p = this.power ? powerAt(this.power.t) : this.phase === 'roll' ? this.aim.p : this.cpuPlan ? this.aim.p : 0;
            const w = Math.round(p * 100) + '%'; if (bar.style.width !== w) bar.style.width = w;
            if (this.phase === 'roll' && this.lastThrow) {
                ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(10, 10, 128, 30);
                ctx.fillStyle = '#fff'; ctx.font = '700 14px Inter, system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
                ctx.fillText(`${Math.round(this.lastThrow.v * 3.6)} km/h`, 20, 25);
            }
        }
        drawBanner(ctx) {
            const B = this.banner; if (!B.text) return;
            const W = this.cv.lw, H = this.cv.lh, k = B.t, a = k < 0.15 ? k / 0.15 : k > 1.3 ? Math.max(0, (1.6 - k) / 0.3) : 1;
            ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, H * 0.3); const sc = 0.7 + Math.min(1, k / 0.2) * 0.3; ctx.scale(sc, sc);
            ctx.font = `900 italic ${this.vertical ? 64 : 76}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(B.text, 0, 0);
            ctx.shadowColor = B.color; ctx.shadowBlur = 24; ctx.fillStyle = B.color; ctx.fillText(B.text, 0, 0);
            ctx.restore();
        }

        later(fn, ms) { const id = setTimeout(() => { this.timers.delete(id); if (!this.destroyed) fn(); }, ms); this.timers.add(id); return id; }
        destroy() {
            if (this.phase === 'aim' && this.kind !== 'online') this.save();
            if (this.kind === 'online' && this.phase !== 'over' && this.phase !== 'menu') {
                this.phase = 'over';
                arcade.finish({ game: 'bowling', mode: 'online', won: false, score: 0, time: 0, xp: 5, extra: { online: true, reason: 'resign', level: 'online', total: L.score(this.st.frames[this.me] || []).total } });
            }
            this.destroyed = true;
            this.loop.destroy(); this.cv.destroy();
            window.removeEventListener('pointerup', this.onUp); window.removeEventListener('pointercancel', this.onUp);
            document.removeEventListener('keydown', this.onKey); document.removeEventListener('keyup', this.onKey);
            if (this.unsubSettings) this.unsubSettings();
            this.timers.forEach(clearTimeout); this.timers.clear();
            if (this.resultModal) this.resultModal.close();
            this.lobby.destroy();
        }
    }

    /** Barra de fuerza: sube y baja (1,6 s la vuelta) mientras se mantiene pulsado. */
    function powerAt(t) { const k = (t / 0.8) % 2; return k < 1 ? k : 2 - k; }
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    function shade(hex, k) { const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))); return `rgb(${c[0]}, ${c[1]}, ${c[2]})`; }

    const plugin = definePlugin({ bowling: (root) => new BowlingGame(root) });
    return plugin;
})();
