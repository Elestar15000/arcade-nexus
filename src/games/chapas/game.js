/* ============================================================
   NEXUS ARCADE · games/chapas/game.js — Fútbol chapas
     · Contra la CPU (Fácil, Normal, Difícil, Maestro)
     · Online 1 contra 1 (vestíbulo compartido)
     · 2 jugadores en el mismo dispositivo
   Controles: arrastra una de tus chapas hacia atrás (como un
   tirachinas) y suelta; cuanto más arrastras, más fuerte. Teclado:
   1–5 o Tab elige chapa, ← → apuntan (Mayús: fino), ↑ ↓ fuerza,
   espacio lanza.
   Pases: si el balón llega a otra chapa tuya se le queda pegado y
   vuelves a lanzar; con el tercer pase le toca al rival (logic.js).
   En el móvil el juego ocupa toda la pantalla (.fc-full), sin tener
   que desplazarla: marcador arriba, campo y una barra abajo.
   El estadio, las chapas y el balón se dibujan en scene.js.
   Online: quien lanza manda el tiro; los dos lo simulan a la vez y
   al terminar quien lanzó manda las posiciones (redondeadas), que el
   otro adopta.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
import { arcade, definePlugin } from '../sdk.js';
import { kit as kitMod } from '../shared/kit.js';
import { chapasLogic } from './logic.js';
import { Stadium, Ball, drawCap, capSprite, shade, alpha } from './scene.js';
import { OnlineLobby } from '../shared/online.js';
import { players as playersMod } from '../shared/players.js';
export default (function () {
    'use strict';

    const { esc, formatNumber, formatTime } = Nexus.util;
    const Kit = kitMod;
    const L = chapasLogic;
    const { W, H, RC, RB, GD, MID_X, BALL, N, MAX_PASSES } = L;
    // Márgenes mínimos alrededor del campo: detrás de las porterías y en las bandas (en vertical, más estrechas). Si sobra
    // sitio, el lienzo crece y se ve más grada: el campo llena siempre el hueco que tiene
    const END = 74, END_V = 72, SIDE = 48, SIDE_V = 22, EXTRA = 300;
    const TURN_TIME = 20;                            // segundos por tiro online
    // Móvil (o ventana estrecha) en vertical y móvil en horizontal: el juego ocupa toda la pantalla
    const FULL = '(max-width: 900px) and (orientation: portrait), (pointer: coarse) and (max-height: 560px)';
    const PULL = 230;                                // arrastre (unidades de campo) para la fuerza máxima
    const ACCENT = '#84cc16';

    const LEVELS = [
        { id: 'easy', emoji: '🌱', label: 'Fácil', desc: 'Tira casi a ojo y deja huecos atrás.', mult: 1 },
        { id: 'normal', emoji: '⚽', label: 'Normal', desc: 'Busca la portería y despeja el peligro.', mult: 1.6 },
        { id: 'hard', emoji: '🔥', label: 'Difícil', desc: 'Precisa y prueba cada tiro antes de lanzarlo.', mult: 2.5 },
        { id: 'master', emoji: '💀', label: 'Maestro', desc: 'Además adivina tu respuesta y te cierra el paso.', mult: 4 }
    ];
    /** Equipos (diseños propios). sym: emblema dibujado en la chapa. */
    const TEAMS = [
        { id: 'rayo', name: 'Rayo Neón', c1: '#6d28d9', c2: '#22d3ee', sym: 'bolt' },
        { id: 'fenix', name: 'Fénix Rojo', c1: '#dc2626', c2: '#fde047', sym: 'flame' },
        { id: 'marea', name: 'Marea Azul', c1: '#1d4ed8', c2: '#f8fafc', sym: 'wave' },
        { id: 'robles', name: 'Robles CF', c1: '#15803d', c2: '#fde047', sym: 'leaf' },
        { id: 'luna', name: 'Luna Negra', c1: '#1f2937', c2: '#e5e7eb', sym: 'moon' },
        { id: 'sol', name: 'Sol Naciente', c1: '#ea580c', c2: '#ffffff', sym: 'star' }
    ];
    const teamBy = (id) => TEAMS.find(t => t.id === id) || TEAMS[0];
    /** Si los dos eligen el mismo equipo, el de la derecha (equipo 1) viste otro. */
    const pairTeams = (a, b) => (a.id === b.id ? [a, TEAMS[(TEAMS.indexOf(a) + 3) % TEAMS.length]] : [a, b]);
    const REASONS = { goals: 'Partido terminado', resign: 'Abandono', forfeit: 'El rival abandonó el partido' };

    class ChapasGame {
        constructor(root) {
            this.root = root;
            this.destroyed = false;
            this.timers = new Set();
            this.level = LEVELS[1];
            this.kind = 'cpu';
            this.phase = 'menu';
            this.me = 0;
            this.st = L.newGame(0, this.target());
            this.teams = pairTeams(this.myTeam(), TEAMS[1]);
            this.sel = -1; this.aim = { a: 0, p: 0 };
            this.sim = null; this.acc = 0; this.fx = []; this.trail = []; this.holdA = null; this.t = 0;
            this.stadium = new Stadium(); this.ball = new Ball();
            this.stats = this.newStats();
            this.build();
            this.cv = Kit.canvas(this.$('#fc-canvas'), this.$('#fc-wrap'), this.$('#fc-stage'), W + END * 2, H + SIDE * 2, (api) => this.onResize(api));
            this.ctx = this.cv.ctx;
            this.bind();
            this.lobby = new OnlineLobby({
                game: 'chapas', el: this.$('#fc-online'), title: 'CHAPAS ONLINE',
                roomNote: `Por turnos: lanza una chapa y espera al rival. Gana quien llegue antes a ${this.target()} goles. Tienes ${TURN_TIME} s por tiro. Si pasas el balón a otra chapa tuya vuelves a lanzar (hasta ${MAX_PASSES} pases).`,
                startOptions: (round) => {
                    this.hostKicks = round === 1 ? Math.random() < 0.5 : !this.hostKicks;
                    return { hostKicks: this.hostKicks, target: this.target() };
                },
                onStart: (ctx) => this.startOnline(ctx),
                onMessage: (m) => this.onNet(m),
                onLost: (info) => this.onPeerLost(info),
                onExit: () => this.showHome(),
                onStatus: () => this.updateSide()
            });
            this.loop = Kit.loop((dt) => this.update(dt), (dt) => this.draw(dt));
            this.loop.start();
            const code = OnlineLobby.inviteCode('chapas');
            if (code) { this.kind = 'online'; this.overlay.hidden = true; this.lobby.show(); this.lobby.join(code); }
            else if (!this.resumeSaved()) this.showHome();
            this.unsubSettings = arcade.on('settings:change', () => this.updateSide());
            this.updateSide();
        }

        newStats() { return { shots: 0, goals: 0, against: 0, longGoals: 0, bankGoals: 0, ownGoals: 0, maxDeficit: 0, touches: 0, passes: 0, passGoals: 0, bestAssist: 0 }; }
        target() { const v = Number(arcade.settings.get('chapas.goals')); return [2, 3, 5].includes(v) ? v : 3; }
        myTeam() { return teamBy(arcade.settings.get('chapas.team')); }

        // ── Plantilla ───────────────────────────────────────
        build() {
            this.root.innerHTML = `
            <div class="game ax-game chapas" style="--ax-accent:${ACCENT}">
                ${Kit.header({ emoji: Nexus.ui.icons.logo('chapas'), title: 'Fútbol chapas', pills: [
                    { id: 'score', icon: '⚽', init: '0 – 0', title: 'Marcador' },
                    { id: 'turn', icon: '👟', init: '–', title: 'Turno' },
                    { id: 'ping', icon: '📶', init: '–', title: 'Latencia' }] })}
                <div class="ax-body fc-body">
                    <div class="fc-main">
                        <div class="fc-board" id="fc-board" aria-live="polite">
                            <div class="fc-team" id="fc-t0"></div>
                            <div class="fc-score"><b id="fc-s0">0</b><i>–</i><b id="fc-s1">0</b><small id="fc-goal-to">a 3</small></div>
                            <div class="fc-team right" id="fc-t1"></div>
                        </div>
                        <div class="ax-stage-wrap" id="fc-wrap">
                            <div class="ax-stage overflow-hidden fc-stage" id="fc-stage">
                                <canvas id="fc-canvas" aria-label="Campo de fútbol chapas" tabindex="0"></canvas>
                                <div class="ax-toast fw-bold text-nowrap overflow-hidden" id="fc-toast" role="status"></div>
                            </div>
                            <div class="ax-overlay overflow-y-auto fc-overlay" id="fc-overlay"></div>
                            <div class="ol-overlay justify-content-center overflow-y-auto" id="fc-online" hidden></div>
                        </div>
                        <div class="fc-bar">
                            <button class="fc-bar-btn" data-nav-open type="button" aria-label="Navegación" title="Navegación">☰</button>
                            <div class="fc-bar-txt"><b id="fc-status2">–</b><span class="fc-clock" id="fc-clock2" hidden></span></div>
                            <button class="fc-bar-btn" data-bar="resign" type="button" aria-label="Rendirse" title="Rendirse">🏳️</button>
                            <button class="fc-bar-btn" data-bar="settings" type="button" aria-label="Ajustes del juego" title="Ajustes">⚙️</button>
                            <button class="fc-bar-btn" data-bar="menu" type="button" aria-label="Menú del juego" title="Menú del juego">🎮</button>
                        </div>
                    </div>
                    <aside class="ax-side fc-side">
                        <div class="ax-card fc-status-card"><div class="fc-status" id="fc-status" role="status">–</div><div class="fc-clock" id="fc-clock" hidden></div></div>
                        <div class="ax-card fc-players" id="fc-players"></div>
                        <div class="ax-card fc-help">
                            <h3>Cómo se juega</h3>
                            <p class="text-body-tertiary small m-0" id="fc-tip"></p>
                        </div>
                        <div class="ax-card">
                            <div class="fc-actions">
                                <button class="btn btn-ghost" id="fc-resign" type="button">🏳️ Rendirse</button>
                                <button class="btn btn-ghost" id="fc-menu" type="button">☰ Menú</button>
                            </div>
                        </div>
                    </aside>
                </div>
            </div>`;
            this.$ = (s) => this.root.querySelector(s);
            this.overlay = this.$('#fc-overlay');
            this.canvas = this.$('#fc-canvas');
        }

        onResize(api) {
            const wrap = this.$('#fc-wrap'), full = !!(window.matchMedia && matchMedia(FULL).matches), root = this.$('.chapas');
            if (full !== root.classList.contains('fc-full')) { root.classList.toggle('fc-full', full); this.later(() => api.resize(), 0); }
            // Hueco alto: el campo se gira 90° (cada equipo ataca hacia arriba o hacia abajo)
            const aw = Math.max(120, wrap.clientWidth - 8), ah = Math.max(120, wrap.clientHeight - 8), A = aw / ah, vertical = A < 0.92;
            let lw = vertical ? H + SIDE_V * 2 : W + END * 2, lh = vertical ? W + END_V * 2 : H + SIDE * 2;
            const extra = full ? 2000 : EXTRA;
            if (A > lw / lh) lw = Math.min(lw + extra, Math.round(lh * A)); else lh = Math.min(lh + extra, Math.round(lw / A));
            this.vertical = vertical;
            this.my = ((vertical ? lw : lh) - H) / 2; this.mx = ((vertical ? lh : lw) - W) / 2;
            if (Math.abs(lw - api.lw) > 1 || Math.abs(lh - api.lh) > 1) { api.lw = lw; api.lh = lh; api.resize(); }
        }
        /** Puntero → coordenadas del campo. */
        toField(e) {
            const rc = this.canvas.getBoundingClientRect();
            const cx = (e.clientX - rc.left) / rc.width * this.cv.lw, cy = (e.clientY - rc.top) / rc.height * this.cv.lh;
            // En vertical, el campo se gira 90° en sentido antihorario: la portería del equipo 0 queda abajo
            const X = this.vertical ? this.cv.lh - cy : cx, Y = this.vertical ? cx : cy;
            return { x: X - this.mx, y: Y - this.my };
        }

        /** Coordenadas del campo → punto del lienzo, ya derecho. */
        toCanvas(x, y) { const X = x + this.mx, Y = y + this.my; return this.vertical ? { x: Y, y: this.cv.lh - X } : { x: X, y: Y }; }
        /** Coordenadas del campo → punto de la pantalla (lo contrario de toField). */
        toScreen(x, y) {
            const rc = this.canvas.getBoundingClientRect(), c = this.toCanvas(x, y);
            return { x: rc.left + c.x / this.cv.lw * rc.width, y: rc.top + c.y / this.cv.lh * rc.height };
        }

        // ── Turno ───────────────────────────────────────────
        get myTurn() { return this.phase === 'aim' && (this.kind === 'local' || this.st.turn === this.me); }
        get cpuTurn() { return this.kind === 'cpu' && this.phase === 'aim' && this.st.turn !== this.me; }
        players() {
            const me = OnlineLobby.myInfo();
            if (this.kind === 'local') return [{ name: this.teams[0].name, avatar: '🧢', me: false, local: true }, { name: this.teams[1].name, avatar: '🧢', me: false, local: true }];
            const foe = this.kind === 'online' ? (this.lobby.peer || { name: 'Rival', avatar: '❔' }) : { name: `CPU · ${this.level.label}`, avatar: '🤖', bot: true };
            const a = Object.assign({}, me, { me: true }), b = Object.assign({}, foe, { me: false });
            return this.me === 0 ? [a, b] : [b, a];
        }

        // ── Entrada ─────────────────────────────────────────
        bind() {
            const cvs = this.canvas;
            cvs.addEventListener('pointerdown', (e) => this.onDown(e));
            cvs.addEventListener('pointermove', (e) => this.onMove(e));
            this.onUp = (e) => this.onRelease(e);
            window.addEventListener('pointerup', this.onUp);
            window.addEventListener('pointercancel', this.onUp);
            this.$('#fc-resign').addEventListener('click', () => this.resign());
            this.$('#fc-menu').addEventListener('click', () => this.openMenu());
            this.root.querySelector('.fc-bar').addEventListener('click', (e) => {
                const b = e.target.closest('[data-bar]'); if (!b) return;
                if (b.dataset.bar === 'menu') this.openMenu(); else if (b.dataset.bar === 'resign') this.resign();
                else { const g = this.root.querySelector('.game-settings-btn'); if (g) g.click(); }
            });
            this.overlay.addEventListener('click', (e) => this.onOverlay(e));
            this.onKey = (e) => {
                if (this.destroyed || document.querySelector('.modal-overlay.active')) return;
                if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
                if (!this.myTurn || this.overlay.hidden === false) return;
                const mine = L.capsOf(this.st.turn);
                if (/^[1-5]$/.test(e.key)) { e.preventDefault(); this.select(mine[Number(e.key) - 1]); return; }
                if (e.key === 'Tab' && document.activeElement === this.canvas) {
                    e.preventDefault(); const k = mine.indexOf(this.sel);
                    this.select(mine[(k + (e.shiftKey ? N - 1 : 1) + N) % N]); return;
                }
                if (this.sel < 0) return;
                const fine = e.shiftKey ? 0.006 : 0.05;
                if (e.key === 'ArrowLeft') { e.preventDefault(); this.aim.a -= fine; this.sendAim(); }
                else if (e.key === 'ArrowRight') { e.preventDefault(); this.aim.a += fine; this.sendAim(); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); this.aim.p = Math.min(1, this.aim.p + 0.05); this.sendAim(); }
                else if (e.key === 'ArrowDown') { e.preventDefault(); this.aim.p = Math.max(0, this.aim.p - 0.05); this.sendAim(); }
                else if (e.key === ' ' || e.key === 'Enter') { if (e.target && e.target.tagName === 'BUTTON') return; e.preventDefault(); this.shootMine(); }
            };
            document.addEventListener('keydown', this.onKey);
        }
        /** Elige chapa (teclado): apunta hacia el balón con fuerza media. */
        select(i) {
            if (!this.myTurn || i === undefined) return;
            const c = this.st.b[i], ball = this.st.b[BALL];
            this.sel = i; this.aim = { a: Math.atan2(ball.y - c.y, ball.x - c.x), p: this.aim.p > 0.05 ? this.aim.p : 0.5 };
            arcade.audio.play('click'); this.sendAim();
        }
        capAt(p, touch) {
            const mine = L.capsOf(this.st.turn), lim = RC * (touch ? 2.1 : 1.35);
            let best = -1, bd = lim;
            for (const i of mine) { const c = this.st.b[i], d = Math.hypot(c.x - p.x, c.y - p.y); if (d < bd) { bd = d; best = i; } }
            return best;
        }
        onDown(e) {
            if (this.phase === 'moving') { this.ff = e.pointerId; return; }
            if (!this.myTurn) return;
            const p = this.toField(e), i = this.capAt(p, e.pointerType !== 'mouse');
            if (i < 0) return;
            this.sel = i; this.aim.p = 0;
            this.drag = { id: e.pointerId, i };
            try { this.canvas.setPointerCapture(e.pointerId); } catch (_) { /* puntero sintético */ }
            e.preventDefault();
        }
        onMove(e) {
            const p = this.toField(e);
            this.hover = this.myTurn && !this.drag ? this.capAt(p, false) : -1;
            const d = this.drag; if (!d || d.id !== e.pointerId) return;
            const c = this.st.b[d.i], dx = p.x - c.x, dy = p.y - c.y, len = Math.hypot(dx, dy);
            // Tirachinas: la chapa sale al lado contrario del arrastre
            if (len > 4) this.aim.a = Math.atan2(-dy, -dx);
            this.aim.p = Math.max(0, Math.min(1, (len - RC * 0.6) / this.pullMax(d.i, dx / (len || 1), dy / (len || 1))));
            this.sendAim();
        }
        /** Arrastre para la fuerza máxima: menos si la chapa está cerca del borde de la pantalla (el dedo no puede ir más allá). */
        pullMax(i, dx, dy) {
            const c = this.st.b[i], o = this.toScreen(c.x, c.y), q = this.toScreen(c.x + dx, c.y + dy), ux = q.x - o.x, uy = q.y - o.y;
            const tx = ux > 1e-6 ? (innerWidth - 10 - o.x) / ux : ux < -1e-6 ? (10 - o.x) / ux : Infinity, ty = uy > 1e-6 ? (innerHeight - 10 - o.y) / uy : uy < -1e-6 ? (10 - o.y) / uy : Infinity;
            return Math.max(70, Math.min(PULL, Math.min(tx, ty) - RC * 0.6));
        }
        onRelease(e) {
            if (this.ff === e.pointerId) this.ff = null;
            const d = this.drag; if (!d || d.id !== e.pointerId) return;
            this.drag = null;
            if (this.aim.p >= 0.04) this.shootMine();
            else { this.aim.p = 0; this.sendAim(); }
        }

        // ── Partidas ────────────────────────────────────────
        startCpu() {
            const mine = this.myTeam(), others = TEAMS.filter(t => t.id !== mine.id && t.c1 !== mine.c1);
            const foe = others[Math.floor(Math.random() * others.length)];
            this.newGame('cpu', Math.random() < 0.5 ? 0 : 1, 0, [mine, foe]);
        }
        startLocal() { const a = this.myTeam(); this.newGame('local', 0, 0, pairTeams(a, TEAMS[(TEAMS.indexOf(a) + 1) % TEAMS.length])); }
        newGame(kind, kick, me, teams, target) {
            if (this.resultModal) { this.resultModal.close(); this.resultModal = null; }
            this.kind = kind; this.me = me;
            this.teams = teams;
            this.st = L.newGame(kick, target || this.target());
            this.sim = null; this.cpuPlan = null; this.pendingRes = null; this.drag = null; this.goalFx = null; this.passFx = null; this.fx = []; this.trail = [];
            this.stats = this.newStats();
            this.startedAt = Date.now();
            this.overlay.hidden = true;
            arcade.audio.play('cpWhistle');
            this.beginTurn();
        }
        beginTurn() {
            if (this.st.over) return;
            this.phase = 'aim';
            this.turnStart = Date.now();
            this.sel = -1; this.aim = { a: 0, p: 0 }; this.ff = null; this.timedOut = false;
            this.save();
            this.updateSide();
            if (this.cpuTurn) this.later(() => this.cpuThink(), 550);
        }

        // ── Tiros ───────────────────────────────────────────
        shootMine() {
            if (!this.myTurn || this.sel < 0 || L.team(this.sel) !== this.st.turn || this.aim.p < 0.04) return;
            const shot = { i: this.sel, a: this.aim.a, p: this.aim.p };
            if (this.kind === 'online') this.lobby.send({ t: 'shot', k: this.st.shots + 1, i: shot.i, a: shot.a, p: shot.p });
            this.startShot(shot);
        }
        startShot(shot) {
            this.shotBy = this.st.turn;
            this.lastShot = shot;
            this.shotFrom = { x: this.st.b[shot.i].x, y: this.st.b[shot.i].y };
            this.sim = L.createSim(this.st.b, shot, this.st.hold); this.holdA = null; this.trail = [];
            this.acc = 0; this.evSeen = { hits: 0, kicks: 0, walls: 0, held: false }; this.goalSeen = false;
            this.phase = 'moving'; this.drag = null;
            arcade.audio.play('cpFlick', shot.p);
            this.updateSide();
        }
        update(dt) {
            this.fx = this.fx.filter(f => (f.t += dt) < f.life);
            this.t += dt;
            if (this.passFx && (this.passFx.t += dt) > 1.5) this.passFx = null;
            if (this.goalFx) { this.goalFx.t += dt; if (this.goalFx.t > 2.2) this.goalFx = null; }
            if (this.cpuPlan) this.cpuStep(dt);
            if (this.phase === 'moving' && this.sim) {
                this.acc += dt * (this.ff !== null && this.ff !== undefined ? 3 : 1);
                let n = 0;
                const before = this.sim.b[BALL];
                const bx = before.x, by = before.y;
                while (this.acc >= L.DT && n < 3000) { L.step(this.sim); this.acc -= L.DT; n++; if (this.sim.done) break; }
                const ball = this.sim.b[BALL];
                const dx = ball.x - bx, dy = ball.y - by;
                if (this.sim.held < 0) this.ball.roll(this.vertical ? dy : dx, this.vertical ? -dx : dy);
                this.trail.push([ball.x, ball.y]); if (this.trail.length > 16) this.trail.shift();
                this.sounds();
                if (this.sim.done) this.shotEnded();
            }
            if (this.kind === 'online' && this.phase === 'aim') this.tickClock();
        }
        sounds() {
            const ev = this.sim.ev, s = this.evSeen;
            if (ev.kicks.length > s.kicks) { arcade.audio.play('cpKick', Math.max(...ev.kicks.slice(s.kicks))); s.kicks = ev.kicks.length; }
            if (ev.hits.length > s.hits) { arcade.audio.play('cpClack', Math.max(...ev.hits.slice(s.hits))); s.hits = ev.hits.length; }
            if (ev.walls.length > s.walls) { if (Math.max(...ev.walls.slice(s.walls)) > 0.12) arcade.audio.play('cpWall'); s.walls = ev.walls.length; }
            if (this.sim.held >= 0 && !s.held) {
                s.held = true;
                const b = this.sim.b[BALL], n = (this.st.passes | 0) + 1;
                this.passFx = { t: 0, n, x: b.x, y: b.y, c: this.teams[this.shotBy].c2 };
                arcade.audio.play('cpMagnet', n);
            }
            if (this.sim.goal >= 0 && !this.goalSeen) {
                this.goalSeen = true;
                this.goalFx = { team: this.sim.goal, t: 0 };
                const b = this.sim.b[BALL];
                for (let k = 0; k < 40; k++) this.fx.push({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 420, vy: (Math.random() - 0.5) * 420, t: 0, life: 0.8 + Math.random() * 0.6, c: k % 2 ? this.teams[this.sim.goal].c2 : this.teams[this.sim.goal].c1 });
                arcade.audio.play('fbGoal');
            }
        }
        shotEnded() {
            const sim = this.sim;
            if (this.kind === 'online' && this.shotBy !== this.me) {
                this.st.b = sim.b.map(p => ({ x: p.x, y: p.y, vx: 0, vy: 0 }));
                this.phase = 'wait';
                if (this.pendingRes) { const r = this.pendingRes; this.pendingRes = null; this.applyRemote(r); }
                else this.updateSide();
                return;
            }
            const res = L.judge(this.st, sim);
            this.sim = null;
            if (this.kind === 'online') {
                const pk = this.packState(); this.unpackState(pk);
                this.lobby.send({ t: 'res', k: this.st.shots, st: pk, res: this.packRes(res, sim) });
            }
            this.afterShot(this.packRes(res, sim), this.shotBy);
        }
        packRes(r, sim) {
            const from = this.shotFrom || { x: MID_X };
            const long = r.goal >= 0 && !r.own && (r.goal === 0 ? from.x < MID_X : from.x > MID_X);
            return { goal: r.goal, own: r.own, bank: !!r.bank, long, touched: !!(sim ? sim.ev.firstTouch >= 0 : r.touched), pass: r.pass | 0, limit: !!r.limit, after: r.after | 0 };
        }
        packState() {
            const s = this.st;
            return { b: s.b.map(p => [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100]), turn: s.turn, kick: s.kick, score: s.score.slice(), target: s.target, shots: s.shots, over: s.over, win: s.winner, reason: s.reason, ps: s.passes, hd: s.hold };
        }
        unpackState(p) {
            const s = this.st;
            s.b = p.b.map(v => ({ x: +v[0], y: +v[1], vx: 0, vy: 0 }));
            Object.assign(s, { turn: p.turn, kick: p.kick, score: p.score.slice(), target: p.target, shots: p.shots, over: p.over, winner: p.win, reason: p.reason, passes: Math.max(0, Math.min(MAX_PASSES - 1, p.ps | 0)), hold: Number.isInteger(p.hd) && L.team(p.hd) === p.turn && p.hd >= 0 && p.hd < BALL ? p.hd : -1 });
        }

        /** Contabiliza la jugada y pasa el turno (o termina). by = equipo que lanzó. */
        afterShot(res, by) {
            const s = this.stats;
            const counts = this.kind !== 'local';
            if (counts && by === this.me) { s.shots++; if (res.touched) s.touches++; if (res.pass) s.passes++; }
            if (res.limit) this.toast(`🧲 ${MAX_PASSES} pases: turno ${this.kind === 'local' ? 'de ' + this.teams[1 - by].name : by === this.me ? 'del rival' : 'tuyo'}`);
            if (res.goal >= 0) {
                const forMe = res.goal === this.me;
                if (counts) {
                    if (forMe) { s.goals++; if (by === this.me && res.after) { s.passGoals++; s.bestAssist = Math.max(s.bestAssist, res.after); } if (res.long && by === this.me) s.longGoals++; if (res.bank && by === this.me) s.bankGoals++; }
                    else { s.against++; if (res.own && by === this.me) s.ownGoals++; }
                    s.maxDeficit = Math.max(s.maxDeficit, this.st.score[1 - this.me] - this.st.score[this.me]);
                }
                const who = this.kind === 'local' ? this.teams[res.goal].name : forMe ? '¡Gol tuyo!' : this.kind === 'cpu' ? 'Gol de la CPU' : 'Gol del rival';
                this.toast(`⚽ ${res.own ? 'Gol en propia puerta · ' : ''}${this.kind === 'local' ? 'Gol de ' + who : who}${res.long ? ' · ¡desde tu campo!' : ''}${res.after && !res.own ? ` · tras ${res.after} ${res.after === 1 ? 'pase' : 'pases'}` : ''}`);
            }
            if (this.st.over) { this.finish(this.st.reason); return; }
            if (res.goal >= 0) this.later(() => arcade.audio.play('cpWhistle'), 350);
            this.beginTurn();
        }

        // ── CPU ─────────────────────────────────────────────
        cpuThink() {
            if (!this.cpuTurn || this.cpuPlan) return;
            const shot = L.aiShot(this.st, this.level.id);
            this.cpuPlan = { shot, t: 0, stage: 'pick' };
            this.sel = shot.i; this.aim = { a: shot.a, p: 0 };
            this.updateSide();
        }
        cpuStep(dt) {
            const c = this.cpuPlan; if (!c || this.phase !== 'aim') { this.cpuPlan = null; return; }
            c.t += dt;
            if (c.stage === 'pick') { if (c.t > 0.45) { c.stage = 'pull'; c.t = 0; } }
            else {
                const k = Math.min(1, c.t / 0.55);
                this.aim.p = c.shot.p * (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
                if (k >= 1) { this.cpuPlan = null; this.startShot(c.shot); }
            }
        }

        // ── Online ──────────────────────────────────────────
        startOnline({ role, opts }) {
            const me = role === 'host' ? 0 : 1, kick = opts.hostKicks ? 0 : 1;
            this.foeTeam = this.foeTeam || null;
            const mine = this.myTeam(), foe = this.foeTeam || TEAMS[(TEAMS.indexOf(mine) + 2) % TEAMS.length];
            const t = me === 0 ? pairTeams(mine, foe) : pairTeams(foe, mine);
            this.newGame('online', kick, me, t, opts.target);
            this.lobby.send({ t: 'hi', team: mine.id });
            Nexus.ui.toast(kick === me ? 'Sacas tú: ¡a por el primer gol!' : 'Saca tu rival', { icon: '⚽' });
        }
        sendAim() {
            if (this.kind !== 'online' || !this.myTurn) return;
            const now = Date.now();
            if (now - (this.aimSent || 0) < 90) { clearTimeout(this.aimTimer); this.aimTimer = this.later(() => this.sendAim(), 100); return; }
            this.aimSent = now;
            this.lobby.send({ t: 'aim', i: this.sel, a: Math.round(this.aim.a * 1e4) / 1e4, p: Math.round(this.aim.p * 100) / 100 });
        }
        onNet(m) {
            if (m.t === 'hi') {
                this.foeTeam = teamBy(m.team);
                if (this.kind === 'online') { this.teams = this.me === 0 ? pairTeams(this.myTeam(), this.foeTeam) : pairTeams(this.foeTeam, this.myTeam()); this.updateSide(); }
                return;
            }
            if (this.kind !== 'online') return;
            const theirs = this.phase === 'aim' && this.st.turn !== this.me;
            if (m.t === 'aim' && theirs) { const i = m.i | 0; this.sel = L.team(i) === this.st.turn ? i : -1; this.aim = { a: +m.a || 0, p: +m.p || 0 }; }
            else if (m.t === 'shot') {
                const i = m.i | 0;
                if (!theirs || m.k !== this.st.shots + 1 || L.team(i) !== this.st.turn) { this.lobby.send({ t: 'sync?' }); return; }
                this.sel = i; this.aim = { a: +m.a, p: +m.p };
                this.startShot({ i, a: +m.a, p: +m.p });
            } else if (m.t === 'res') {
                if (this.phase === 'moving') this.pendingRes = m; else this.applyRemote(m);
            } else if (m.t === 'to') {
                if (this.phase === 'aim' || this.phase === 'wait') { if (m.st) this.unpackState(m.st); this.toast('⏱️ A tu rival se le acabó el tiempo: te toca'); this.beginTurn(); }
            } else if (m.t === 'sync?') {
                if (this.phase !== 'moving') this.lobby.send({ t: 'state', st: this.packState() });
            } else if (m.t === 'state') {
                if (this.phase !== 'moving' && m.st) { this.unpackState(m.st); if (this.st.over) this.finish(this.st.reason); else this.beginTurn(); }
            } else if (m.t === 'resign') {
                if (this.phase !== 'over' && this.phase !== 'menu') { this.st.over = true; this.st.winner = this.me; this.st.reason = 'resign'; this.sim = null; this.finish('resign'); }
            }
        }
        applyRemote(m) {
            this.sim = null;
            if (m.st) this.unpackState(m.st);
            this.afterShot(m.res || { goal: -1 }, 1 - this.me);
        }
        tickClock() {
            const left = TURN_TIME - (Date.now() - this.turnStart) / 1000;
            const txt = `⏱️ ${Math.max(0, Math.ceil(left))} s`;
            for (const el of this.root.querySelectorAll('.fc-clock')) if (el.textContent !== txt) { el.textContent = txt; el.classList.toggle('low', left < 6); }
            if (left <= 0 && this.st.turn === this.me && !this.timedOut) {
                this.timedOut = true;
                this.drag = null;
                L.skipTurn(this.st);
                this.lobby.send({ t: 'to', st: this.packState() });
                this.toast('⏱️ Se acabó tu tiempo: pierdes el turno');
                this.beginTurn();
            }
        }
        onPeerLost({ wasPlaying }) {
            if (wasPlaying && this.kind === 'online' && this.phase !== 'over' && this.phase !== 'menu') {
                this.st.over = true; this.st.winner = this.me; this.st.reason = 'forfeit'; this.sim = null; this.finish('forfeit');
            }
            this.updateSide();
        }

        resign() {
            if (this.phase === 'over' || this.phase === 'menu') return;
            const local = this.kind === 'local';
            Nexus.ui.modal.confirm({ title: local ? 'Terminar el partido' : 'Rendirse', icon: '🏳️', danger: !local, confirmLabel: local ? 'Terminar' : 'Rendirme',
                message: local ? 'El partido se acaba sin ganador.' : 'El partido contará como derrota.' }).then(ok => {
                if (!ok || this.destroyed || this.phase === 'over' || this.phase === 'menu') return;
                this.sim = null; this.cpuPlan = null;
                if (local) { this.phase = 'menu'; this.st.over = true; this.save(); this.showHome(); return; }
                if (this.kind === 'online') this.lobby.send({ t: 'resign' });
                this.st.over = true; this.st.winner = 1 - this.me; this.st.reason = 'resign';
                this.finish('resign');
            });
        }

        // ── Fin ─────────────────────────────────────────────
        finish(reason) {
            if (this.phase === 'over') return;
            this.phase = 'over'; this.cpuPlan = null; this.drag = null;
            const online = this.kind === 'online', st = this.st;
            if (online) this.lobby.gameOver();
            this.save();
            this.updateSide();
            if (this.kind === 'local') { this.finishLocal(); return; }
            const s = this.stats, won = st.winner === this.me;
            const gf = st.score[this.me], ga = st.score[1 - this.me];
            const time = Math.round((Date.now() - this.startedAt) / 1000);
            const mode = online ? 'online' : this.level.id, mult = online ? 2 : this.level.mult;
            const score = Math.round((won ? 800 + gf * 200 + (st.target - ga) * 150 + Math.max(0, 40 - s.shots) * 10 : gf * 120 + 40) * mult);
            const xp = Math.round((won ? 55 : 12) * mult);
            const result = arcade.finish({
                game: 'chapas', mode, won, score, time, xp,
                extra: { online, level: mode, reason, gf, ga, target: st.target, shots: s.shots, longGoals: s.longGoals, bankGoals: s.bankGoals, passes: s.passes, passGoals: s.passGoals, bestAssist: s.bestAssist,
                    ownGoals: s.ownGoals, comeback: won && s.maxDeficit >= 2, cleanSheet: won && ga === 0 && reason === 'goals' }
            });
            arcade.audio.play(won ? 'win' : 'lose');
            const foe = online ? ((this.lobby.peer && this.lobby.peer.name) || 'tu rival') : `la CPU (${this.level.label})`;
            const actions = online ? [
                { label: '🔄 Revancha', kind: 'primary', onClick: () => this.later(() => this.lobby.ready(), 50) },
                { label: '🚪 Salir de la sala', kind: 'ghost', onClick: () => this.later(() => { this.lobby.leave(); this.lobby.show(); }, 50) }
            ] : [
                { label: '🔄 Otro partido', kind: 'primary', onClick: () => this.later(() => this.startCpu(), 50) },
                { label: '☰ Menú', kind: 'ghost', onClick: () => this.later(() => this.showHome(), 50) },
                { label: '🏠 Biblioteca', kind: 'ghost', onClick: () => { location.hash = '#/library'; } }
            ];
            this.later(() => {
                if (this.destroyed) return;
                const rm = this.resultModal = Nexus.ui.modal.resultModal({
                    emoji: won ? '🏆' : '⚽', kind: won ? 'win' : 'lose', title: won ? '¡VICTORIA!' : 'DERROTA',
                    subtitle: `${REASONS[reason] || ''} · ${gf} – ${ga} contra ${foe}`,
                    stats: [
                        { label: 'Goles', value: `${gf} – ${ga}` }, { label: 'Tiros', value: String(s.shots) }, { label: 'Pases', value: String(s.passes) },
                        { label: 'Tiempo', value: formatTime(time) }, { label: 'Puntuación', value: formatNumber(score) }
                    ],
                    result, actions
                });
                if (online && rm && rm.closed) rm.closed.then(() => { if (this.resultModal === rm) this.resultModal = null; if (!this.destroyed && this.phase === 'over' && this.lobby.active === false) this.lobby.afterGame(); });
            }, 1300);
        }
        finishLocal() {
            arcade.audio.play('win');
            const st = this.st, w = this.teams[st.winner];
            this.later(() => {
                if (this.destroyed) return;
                this.resultModal = Nexus.ui.modal.resultModal({
                    emoji: '🏆', kind: '', title: `GANA ${w.name.toUpperCase()}`, subtitle: `${st.score[0]} – ${st.score[1]}`,
                    stats: [{ label: 'Marcador', value: `${st.score[0]} – ${st.score[1]}` }, { label: 'Tiros', value: String(st.shots) }],
                    result: { xp: 0, unlocked: [], records: {} },
                    actions: [
                        { label: '🔄 Otro partido', kind: 'primary', onClick: () => this.later(() => this.startLocal(), 50) },
                        { label: '☰ Menú', kind: 'ghost', onClick: () => this.later(() => this.showHome(), 50) }
                    ]
                });
            }, 1300);
        }

        // ── Guardado (CPU y 2 jugadores) ────────────────────
        saveKey() { const u = arcade.player(); return u ? `run:${u.id}:chapas` : null; }
        save() {
            const k = this.saveKey(); if (!k) return;
            if (this.kind === 'online' || this.phase !== 'aim' || this.st.over) { arcade.local.remove(k); return; }
            arcade.local.set(k, { v: 1, kind: this.kind, level: this.level.id, me: this.me, teams: this.teams.map(t => t.id), st: this.st, stats: this.stats, startedAt: this.startedAt });
        }
        resumeSaved() {
            const k = this.saveKey(); if (!k) return false;
            const r = arcade.local.get(k);
            if (!r || r.v !== 1 || !r.st || !Array.isArray(r.st.b) || r.st.b.length !== BALL + 1) return false;
            this.kind = r.kind === 'local' ? 'local' : 'cpu';
            this.level = LEVELS.find(l => l.id === r.level) || this.level;
            this.me = r.me ? 1 : 0;
            this.teams = (r.teams || []).length === 2 ? r.teams.map(teamBy) : [TEAMS[0], TEAMS[1]];
            this.st = r.st; this.stats = Object.assign(this.newStats(), r.stats || {});
            this.startedAt = Date.now() - Math.min(3600e3, Math.max(0, Date.now() - (r.startedAt || Date.now())));
            this.overlay.hidden = true;
            Nexus.ui.toast('Partido recuperado', { icon: '⚽' });
            this.beginTurn();
            return true;
        }

        // ── Menús ───────────────────────────────────────────
        showHome() {
            if (this.phase !== 'aim' && this.phase !== 'moving') this.phase = 'menu';
            const playing = this.phase === 'aim' || this.phase === 'moving';
            this.overlay.hidden = false;
            const best = arcade.stats('chapas');
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                <div class="fc-logo lh-1 justify-content-center"><span class="fc-logo-cap" aria-hidden="true">${this.crest(this.myTeam(), 64)}</span> CHAPAS</div>
                <p class="ax-sub">Fútbol por turnos: lanza tus chapas, pásate el balón y marca ${this.target()} goles antes que tu rival.</p>
                <div class="fc-choices">
                    <button type="button" class="fc-choice" data-do="go-cpu"><span>🤖</span><strong>Contra la máquina</strong><small>4 niveles, de Fácil a Maestro</small></button>
                    <button type="button" class="fc-choice" data-do="go-online"><span>🌐</span><strong>Online 1 contra 1</strong><small>Crea una sala o entra con un código</small></button>
                    <button type="button" class="fc-choice fc-choice-wide" data-do="local"><span>👥</span><strong>2 jugadores</strong><small>En el mismo dispositivo, por turnos (no cuenta para estadísticas)</small></button>
                </div>
                ${best.played ? `<div class="ax-best">Llevas <b>${best.wins}</b> victorias en ${best.played} partidos</div>` : ''}
                <details class="fc-rules text-start text-body-secondary"><summary>📖 Reglas</summary>
                    <ul>
                        <li>Cada equipo tiene 5 chapas. En tu turno lanzas <b>una</b>: arrástrala hacia atrás y suelta (más arrastre, más fuerza).</li>
                        <li><b>Pases:</b> si el balón que has lanzado llega a otra chapa tuya, se le queda <b>pegado como a un imán</b> y vuelves a lanzar. La chapa que lo tiene lo lleva por delante de donde apuntes.</li>
                        <li>Hay <b>${MAX_PASSES} pases como mucho</b> por jugada: al hacer el tercero le toca al rival y la cuenta vuelve a cero.</li>
                        <li>Si no hay pase, cuando todo se para le toca al rival. Marcar no da otro tiro.</li>
                        <li>Es gol cuando el balón cruza entero la línea de gol. Tras un gol se recolocan las chapas y saca quien lo ha recibido.</li>
                        <li>Las chapas no pueden entrar en las porterías; el balón rebota en las vallas y en los postes. Si se queda parado sobre la línea de gol o en un córner, se saca un poco al campo.</li>
                        <li>Gana quien llega antes a ${this.target()} goles (cámbialo en los ajustes del juego: 2, 3 o 5).</li>
                        <li>Mientras ruedan las chapas, mantén pulsado sobre el campo para acelerar.</li>
                    </ul></details>
                <div class="ax-play-row fc-home-row${playing ? ' on' : ''}"><button class="btn btn-ghost fc-only-full" data-nav-open type="button">☰ Navegación</button><a class="btn btn-ghost fc-only-full" href="#/library">🏠 Biblioteca</a>${playing ? '<button class="btn btn-primary" data-do="close" type="button">▶ Volver al partido</button>' : ''}</div>
            </div>`;
        }
        showCpu() {
            const ms = arcade.stats('chapas').byMode[this.level.id];
            const rec = ms && ms.played ? `Contra ${esc(this.level.label)}: <b>${ms.wins}</b> victorias en ${ms.played} partidos` : `Aún no has jugado contra el nivel ${esc(this.level.label)}`;
            const mine = this.myTeam();
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                <h2 class="ax-big m-0">CONTRA LA MÁQUINA</h2>
                ${Kit.modeCards(LEVELS.map(l => ({ ...l, desc: l.desc + ' (×' + String(l.mult).replace('.', ',') + ')' })), this.level.id)}
                <div class="fc-teams-title">Tu equipo</div>
                <div class="fc-teams" role="radiogroup" aria-label="Tu equipo">
                    ${TEAMS.map(t => `<button type="button" class="fc-team-pick${t.id === mine.id ? ' on' : ''}" data-team="${t.id}" role="radio" aria-checked="${t.id === mine.id}" title="${esc(t.name)}">
                        ${this.crest(t, 34)}<small>${esc(t.name)}</small></button>`).join('')}
                </div>
                <div class="ax-best">${rec}</div>
                <div class="ax-play-row">
                    <button class="btn btn-ghost" data-do="home" type="button">← Volver</button>
                    <button class="btn btn-primary btn-glow" data-do="start" type="button">▶ Jugar · ${esc(this.level.label)}</button>
                </div>
            </div>`;
        }
        /** Escudo del equipo como imagen (para HTML): la chapa vista desde arriba. */
        crest(t, size) {
            const key = t.id + ':' + size;
            this.crestCache = this.crestCache || {};
            if (!this.crestCache[key]) {
                this.crestCache[key] = capSprite(t, size * 2 / 66, true).toDataURL();
            }
            return `<img class="fc-crest" src="${this.crestCache[key]}" width="${size}" height="${size}" alt="" />`;
        }
        openMenu() {
            if (this.kind === 'online' && this.phase !== 'over' && this.phase !== 'menu') { Nexus.ui.toast('En un partido online sólo puedes rendirte', { icon: 'ℹ️' }); return; }
            if (this.kind === 'online' && this.lobby.net) { this.lobby.showRoom(); return; }
            this.showHome();
        }
        onOverlay(e) {
            const lv = e.target.closest('[data-mode]');
            if (lv) { this.level = LEVELS.find(l => l.id === lv.dataset.mode) || this.level; arcade.audio.play('click'); this.showCpu(); return; }
            const tm = e.target.closest('[data-team]');
            if (tm) { arcade.settings.set('chapas.team', tm.dataset.team); arcade.audio.play('click'); this.showCpu(); return; }
            const b = e.target.closest('[data-do]'); if (!b) return;
            arcade.audio.play('click');
            const d = b.dataset.do;
            if (d === 'go-cpu') this.showCpu();
            else if (d === 'go-online') { this.save(); this.overlay.hidden = true; this.phase = 'menu'; this.lobby.show(); }
            else if (d === 'local') this.startLocal();
            else if (d === 'home') this.showHome();
            else if (d === 'start') this.startCpu();
            else if (d === 'close') this.overlay.hidden = true;
        }

        // ── Panel lateral ───────────────────────────────────
        toast(msg) {
            const t = this.$('#fc-toast'); if (!t) return;
            t.textContent = msg; t.classList.add('show');
            clearTimeout(this.toastT); this.toastT = this.later(() => t.classList.remove('show'), 2600);
        }
        updateSide() {
            if (this.destroyed) return;
            const st = this.st, pl = this.players(), playing = this.phase !== 'menu' && this.phase !== 'over';
            const online = this.kind === 'online', local = this.kind === 'local';
            // Marcador
            const set = (sel, v) => { const el = this.$(sel); if (el && el.textContent !== v) el.textContent = v; };
            set('#fc-s0', String(st.score[0])); set('#fc-s1', String(st.score[1])); set('#fc-goal-to', `a ${st.target}`);
            [0, 1].forEach(i => {
                const p = pl[i], t = this.teams[i], el = this.$('#fc-t' + i);
                const html = `${this.crest(t, 38)}<span class="fc-team-txt"><b>${esc(local ? t.name : p.name.replace('CPU · ', 'CPU '))}${p.me ? ' <small>(tú)</small>' : ''}</b><small>${esc(local ? (i === 0 ? 'Izquierda' : 'Derecha') : t.name)}</small></span><span class="fc-pips" role="img" aria-label="Pases"><i></i><i></i><i></i></span>`;
                if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
                el.style.setProperty('--t1', t.c1); el.style.setProperty('--t2', t.c2);
                el.classList.toggle('turn', playing && st.turn === i);
                el.querySelectorAll('.fc-pips i').forEach((d, k) => d.classList.toggle('on', playing && st.turn === i && k < (st.passes | 0)));
            });
            // Jugadores (con su icono, fondo y etiquetas)
            const card = (p, i) => ({ info: p, cls: playing && st.turn === i ? 'turn' : '', html: `
                <span class="fc-pl-av">${local ? this.crest(this.teams[i], 40) : playersMod.av(p, 'sm')}</span>
                <span class="fc-pl-info"><b>${esc(p.name)}${p.me ? ' <small>(tú)</small>' : ''}</b>${local ? '' : playersMod.tags(p, 'chapas', { level: false, of: false, hideUnranked: true })}
                    <small>${esc(this.teams[i].name)} · ${st.score[i]} ${st.score[i] === 1 ? 'gol' : 'goles'}</small></span>
                ${playing && st.turn === i && this.cpuPlan ? '<span class="fc-thinking"><i></i><i></i><i></i></span>' : ''}` });
            playersMod.paintList(this.$('#fc-players'), pl.map(card), 'fc-pl');
            // Estado
            const again = st.passes ? ` · pase ${st.passes}/${MAX_PASSES}` : '';
            let s;
            if (this.phase === 'menu') s = 'Elige un modo para empezar';
            else if (this.phase === 'over') s = local ? `🏆 Gana ${this.teams[st.winner].name}` : st.winner === this.me ? '🏆 ¡Has ganado!' : '🏁 Partido terminado';
            else if (this.phase === 'moving') s = this.sim && this.sim.goal >= 0 ? '⚽ ¡GOL!' : 'Las chapas ruedan…';
            else if (this.phase === 'wait') s = 'Sincronizando con tu rival…';
            else if (local) s = `Lanza ${this.teams[st.turn].name}${again}`;
            else if (this.myTurn) s = st.passes ? `🧲 Te vuelve a tocar${again}` : '👟 Te toca: arrastra una chapa y suelta';
            else s = this.kind === 'cpu' ? `🤖 Juega la CPU${again}` : `Juega ${(this.lobby.peer && this.lobby.peer.name) || 'tu rival'}…`;
            set('#fc-status', s);
            this.root.querySelectorAll('.fc-clock').forEach(el => { el.hidden = !(online && this.phase === 'aim'); });
            set('#fc-status2', s);
            this.$('.fc-bar [data-bar=resign]').disabled = !playing;
            this.$('#fc-resign').disabled = !playing;
            this.$('#fc-resign').textContent = local ? '🏳️ Terminar' : '🏳️ Rendirse';
            const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
            set('#fc-tip', coarse ? 'Pon el dedo en una de tus chapas, arrástralo hacia atrás y suelta: la chapa sale al lado contrario. Si el balón llega a otra chapa tuya, se le pega y vuelves a lanzar (hasta 3 pases).'
                : 'Pincha una de tus chapas, arrastra hacia atrás y suelta: la chapa sale al lado contrario. Si el balón llega a otra chapa tuya, se le pega y vuelves a lanzar (hasta 3 pases). Teclado: 1–5 elige chapa, ← → apuntan (Mayús: fino), ↑ ↓ fuerza, espacio lanza.');
            const pill = (id, v) => { const el = this.root.querySelector(`[data-pill="${id}"]`); if (el && el.textContent !== v) el.textContent = v; };
            pill('score', `${st.score[0]} – ${st.score[1]}`);
            pill('turn', !playing ? '–' : local ? this.teams[st.turn].name : st.turn === this.me ? 'Tú' : this.kind === 'cpu' ? 'CPU' : 'Rival');
            pill('ping', online && this.lobby.rtt != null ? Math.round(this.lobby.rtt) + ' ms' : '–');
        }

        // ── Dibujo ──────────────────────────────────────────
        /** Dibuja algo derecho en el punto (x, y) del campo, aunque el campo esté girado. */
        up(ctx, x, y, fn) { ctx.save(); ctx.translate(x, y); if (this.vertical) ctx.rotate(Math.PI / 2); fn(ctx); ctx.restore(); }
        /** Dónde se ve el balón: pegado a su chapa, gira hacia donde se apunta. */
        ballAt(dt) {
            const st = this.st, b = this.sim ? this.sim.b : st.b, o = b[BALL], h = st.hold;
            if (this.sim) { this.seen = { x: o.x, y: o.y }; return o; }
            if (!(h >= 0) || this.phase !== 'aim') {
                // Balón muerto que se saca al campo: se ve rodar hasta su sitio
                const s = this.seen, far = s ? Math.hypot(o.x - s.x, o.y - s.y) : 0;
                if (!s || far < 1 || far > 150) { this.seen = { x: o.x, y: o.y }; return o; }
                const k = Math.min(1, dt * 7), dx = (o.x - s.x) * k, dy = (o.y - s.y) * k; s.x += dx; s.y += dy;
                this.ball.roll(this.vertical ? dy : dx, this.vertical ? -dx : dy);
                return s;
            }
            const c = b[h], aim = this.sel === h && this.aim.p > 0.02, q = aim ? L.heldBall(b, h, this.aim.a) : o, a = Math.atan2(q.y - c.y, q.x - c.x);
            if (this.holdA === null) this.holdA = Math.atan2(o.y - c.y, o.x - c.x);
            const d = Math.atan2(Math.sin(a - this.holdA), Math.cos(a - this.holdA)), s = d * Math.min(1, dt * 16);
            this.holdA += s; this.ball.roll(s * RC * 0.6, s * RC * 0.4);
            return { x: c.x + Math.cos(this.holdA) * (RC + RB), y: c.y + Math.sin(this.holdA) * (RC + RB) };
        }
        draw(dt = 0.016) {
            const ctx = this.ctx, { lw, lh, scale } = this.cv, S = this.stadium, b = this.sim ? this.sim.b : this.st.b;
            S.prepare({ lw, lh, mx: this.mx, my: this.my, vertical: this.vertical, scale }, this.teams);
            ctx.drawImage(S.base, 0, 0, lw, lh);
            const aiming = this.phase === 'aim' && !this.st.over, turnT = this.st.turn, ball = this.ballAt(dt);
            ctx.save(); S.toField(ctx);
            // Las que pueden lanzar llevan un aro de luz en el césped
            if (aiming) for (const i of L.capsOf(turnT)) this.drawRing(ctx, b[i], this.teams[turnT], i === this.sel ? 1 : this.hover === i ? 0.85 : 0.5);
            this.drawTrail(ctx);
            if (aiming && this.sel >= 0 && L.team(this.sel) === turnT) this.drawAim(ctx, b, ball);
            const held = this.sim ? this.sim.held : this.st.hold;
            if (held >= 0) this.drawMagnet(ctx, b[held], ball, this.teams[L.team(held)]);
            for (let i = 0; i < BALL; i++) this.up(ctx, b[i].x, b[i].y, (c) => drawCap(c, 0, 0, this.teams[L.team(i)], scale));
            this.up(ctx, ball.x, ball.y, (c) => this.ball.draw(c, 0, 0));
            ctx.restore();
            ctx.drawImage(S.top, 0, 0, lw, lh);
            ctx.save(); S.toField(ctx);
            if (aiming && this.sel >= 0 && this.aim.p >= 0.02 && this.myTurn) this.drawPower(ctx, b[this.sel]);
            for (const f of this.fx) {
                const k = f.t / f.life; ctx.globalAlpha = 1 - k * k; ctx.fillStyle = f.c;
                ctx.save(); ctx.translate(f.x + f.vx * f.t * (1 - k * 0.4), f.y + f.vy * f.t * (1 - k * 0.4)); ctx.rotate(f.t * f.vx * 0.05); ctx.fillRect(-4, -2.5, 8, 5 * Math.abs(Math.cos(f.t * 9 + f.vy))); ctx.restore();
            }
            ctx.globalAlpha = 1;
            if (this.passFx) this.drawPass(ctx, this.passFx);
            ctx.restore();
            if (this.goalFx) this.drawGoalBanner(ctx);
        }
        drawRing(ctx, c, t, k) {
            const p = Nexus.ui.fx.reduced() ? 0.5 : 0.5 + Math.sin(this.t * 3.4) * 0.5, r0 = RC + 13 + p * 3;
            const g = ctx.createRadialGradient(c.x, c.y, RC - 2, c.x, c.y, r0); g.addColorStop(0, alpha(t.c2, 0.75 * k)); g.addColorStop(1, alpha(t.c2, 0));
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, r0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = `rgba(255,255,255,${0.75 * k})`; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(c.x, c.y, RC + 3.5, 0, Math.PI * 2); ctx.stroke();
        }
        drawTrail(ctx) {
            const T = this.trail; if (!T.length) return;
            if (this.phase !== 'moving') { T.shift(); }
            ctx.lineCap = 'round'; const c = this.teams[this.shotBy || 0].c2;
            for (let i = 1; i < T.length; i++) { const k = i / T.length; if (Math.hypot(T[i][0] - T[i - 1][0], T[i][1] - T[i - 1][1]) < 1.5) continue; ctx.strokeStyle = alpha(c, k * 0.5); ctx.lineWidth = RB * 1.7 * k; ctx.beginPath(); ctx.moveTo(T[i - 1][0], T[i - 1][1]); ctx.lineTo(T[i][0], T[i][1]); ctx.stroke(); }
            ctx.lineCap = 'butt';
        }
        /** El imán: líneas de fuerza entre la chapa y el balón pegado. */
        drawMagnet(ctx, c, o, t) {
            const a = Math.atan2(o.y - c.y, o.x - c.x), still = Nexus.ui.fx.reduced();
            ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(a);
            const g = ctx.createRadialGradient(RC + RB, 0, 2, RC + RB, 0, 40); g.addColorStop(0, alpha(t.c2, 0.7)); g.addColorStop(1, alpha(t.c2, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(RC + RB, 0, 40, 0, Math.PI * 2); ctx.fill();
            for (let k = 0; k < 3; k++) {
                const q = still ? k / 3 : (k / 3 + this.t * 0.9) % 1, h = 13 + q * 26;
                ctx.strokeStyle = alpha(t.c2, (1 - q) * 0.95); ctx.lineWidth = 2;
                for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(RC * 0.5, s * RC * 0.82); ctx.bezierCurveTo(RC + 4, s * (h + 12), RC + RB * 2 + q * 8, s * (h + 4), RC + RB * 2 + 1 + q * 4, s * 3); ctx.stroke(); }
            }
            ctx.restore();
        }
        drawAim(ctx, b, ball) {
            const st = this.st, i = this.sel, c = b[i], { a, p } = this.aim, dx = Math.cos(a), dy = Math.sin(a), mine = this.myTurn, own = L.capsOf(st.turn);
            if (p < 0.02) return;
            // Guía: hasta el primer choque y hacia dónde saldrá el balón; si va a una chapa tuya, se marca el pase
            if (mine && arcade.settings.get('chapas.guide') !== false) {
                const carried = st.hold === i && Math.hypot(ball.x - c.x - dx * (RC + RB), ball.y - c.y - dy * (RC + RB)) < 14;
                const tr = carried ? { i: BALL, x: c.x, y: c.y } : L.traceAim(b, i, a);
                ctx.setLineDash([3, 8]); ctx.lineCap = 'round'; ctx.lineDashOffset = Nexus.ui.fx.reduced() ? 0 : -this.t * 30; ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2.4;
                if (!carried) { ctx.beginPath(); ctx.moveTo(c.x + dx * RC, c.y + dy * RC); ctx.lineTo(tr.x, tr.y); ctx.stroke(); }
                ctx.setLineDash([]);
                if (tr.i !== undefined && !carried) { ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(tr.x, tr.y, RC, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
                if (tr.i === BALL) {
                    const o = carried ? { x: c.x + dx * (RC + RB), y: c.y + dy * (RC + RB) } : b[BALL], ba = Math.atan2(o.y - tr.y, o.x - tr.x), hit = L.traceAim(b, BALL, ba, o, [i]);
                    const len = Math.min(carried ? 330 : 230, hit.t), mate = hit.i !== undefined && own.includes(hit.i) ? b[hit.i] : null, x1 = o.x + Math.cos(ba) * len, y1 = o.y + Math.sin(ba) * len;
                    const g = ctx.createLinearGradient(o.x, o.y, x1, y1); g.addColorStop(0, 'rgba(255,214,64,.95)'); g.addColorStop(1, `rgba(255,214,64,${mate && len === hit.t ? 0.9 : 0.05})`);
                    ctx.strokeStyle = g; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(x1, y1); ctx.stroke();
                    if (mate) { ctx.strokeStyle = '#ffd640'; ctx.lineWidth = 3; ctx.setLineDash([9, 6]); ctx.lineDashOffset = this.t * 22; ctx.beginPath(); ctx.arc(mate.x, mate.y, RC + 9, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
                }
                ctx.lineCap = 'butt';
            }
            // Tensión del tirachinas por detrás y flecha de fuerza por delante (verde → amarillo → rojo)
            const hue = 130 - p * 128, len = RC + 26 + p * 120, w = 6 + p * 5;
            ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(a); ctx.globalAlpha = mine ? 1 : 0.75;
            const t = ctx.createLinearGradient(-RC, 0, -RC - 30 - p * 90, 0); t.addColorStop(0, `hsla(${hue},95%,62%,.6)`); t.addColorStop(1, `hsla(${hue},95%,62%,0)`); ctx.fillStyle = t; ctx.beginPath(); ctx.moveTo(-RC * 0.6, -RC * 0.7); ctx.lineTo(-RC - 30 - p * 90, 0); ctx.lineTo(-RC * 0.6, RC * 0.7); ctx.fill();
            const f = ctx.createLinearGradient(RC, 0, len, 0); f.addColorStop(0, `hsla(${hue + 24},95%,60%,.25)`); f.addColorStop(1, `hsl(${hue},95%,56%)`);
            ctx.shadowColor = `hsl(${hue},95%,50%)`; ctx.shadowBlur = 12 * this.cv.scale; ctx.fillStyle = f; ctx.beginPath(); ctx.moveTo(RC + 6, -w * 0.4); ctx.lineTo(len, -w); ctx.lineTo(len - 5, -w * 2.1); ctx.lineTo(len + 24, 0); ctx.lineTo(len - 5, w * 2.1); ctx.lineTo(len, w); ctx.lineTo(RC + 6, w * 0.4); ctx.closePath(); ctx.fill();
            ctx.restore();
        }
        drawPower(ctx, c) {
            const { a, p } = this.aim, d = RC + 27;
            this.up(ctx, c.x - Math.cos(a) * d, c.y - Math.sin(a) * d, () => {
                ctx.font = '800 15px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillStyle = 'rgba(8,10,28,.86)'; ctx.beginPath(); ctx.roundRect(-25, -13, 50, 26, 13); ctx.fill();
                ctx.fillStyle = `hsl(${130 - p * 128}, 95%, 66%)`; ctx.fillText(Math.round(p * 100) + '%', 0, 1);
            });
        }
        /** «PASE 2/3» en el sitio donde se ha pegado el balón. */
        drawPass(ctx, f) {
            const k = f.t, o = this.sim ? this.sim.b[BALL] : f; if (this.sim) { f.x = o.x; f.y = o.y; }
            for (const q of [0, 0.14]) { const u = (k - q) / 0.55; if (u > 0 && u < 1) { ctx.strokeStyle = alpha(f.c, 1 - u); ctx.lineWidth = 5 * (1 - u) + 1; ctx.beginPath(); ctx.arc(f.x, f.y, 14 + u * 70, 0, Math.PI * 2); ctx.stroke(); } }
            const al = k < 0.12 ? k / 0.12 : k > 1.15 ? Math.max(0, (1.5 - k) / 0.35) : 1, last = f.n >= MAX_PASSES, edge = this.toCanvas(f.x, f.y).y < 120;
            this.up(ctx, f.x, f.y, () => {
                ctx.globalAlpha = al; ctx.translate(0, (edge ? 58 : -58) - Math.min(1, k * 3) * 10); const s = 0.7 + Math.min(1, k / 0.16) * 0.3; ctx.scale(s, s);
                ctx.font = '900 22px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const txt = `PASE ${f.n}/${MAX_PASSES}`, w = ctx.measureText(txt).width + 30;
                ctx.fillStyle = 'rgba(8,10,28,.88)'; ctx.beginPath(); ctx.roundRect(-w / 2, -18, w, 36, 18); ctx.fill(); ctx.strokeStyle = last ? '#ff6b5e' : f.c; ctx.lineWidth = 2; ctx.stroke();
                ctx.fillStyle = '#fff'; ctx.fillText(txt, 0, 1); ctx.globalAlpha = 1;
            });
        }
        drawGoalBanner(ctx) {
            const k = this.goalFx.t, { lw, lh } = this.cv, t = this.teams[this.goalFx.team];
            const a = k < 0.18 ? k / 0.18 : k > 1.8 ? Math.max(0, (2.2 - k) / 0.4) : 1, size = Math.min(150, lw / 5.4), hh = size * 0.95, slide = (1 - Math.min(1, k / 0.28)) ** 3;
            ctx.save(); ctx.globalAlpha = a;
            ctx.fillStyle = 'rgba(3,5,18,.5)'; ctx.fillRect(0, 0, lw, lh);
            ctx.translate(lw / 2, lh / 2); ctx.transform(1, 0, -0.16, 1, 0, 0);
            const g = ctx.createLinearGradient(-lw * 0.7, 0, lw * 0.7, 0); g.addColorStop(0, alpha(t.c1, 0)); g.addColorStop(0.22, shade(t.c1, -0.25)); g.addColorStop(0.5, t.c1); g.addColorStop(0.78, shade(t.c1, -0.25)); g.addColorStop(1, alpha(t.c1, 0));
            ctx.fillStyle = g; ctx.fillRect(-lw * 0.7, -hh * 0.72, lw * 1.4, hh * 1.44);
            ctx.fillStyle = t.c2; ctx.fillRect(-lw * 0.7 - slide * lw, -hh * 0.72 - 5, lw * 1.4, 4); ctx.fillRect(-lw * 0.7 + slide * lw, hh * 0.72 + 1, lw * 1.4, 4);
            const sw = ((k * 1.3) % 1.6 - 0.3) * lw * 1.4 - lw * 0.7, h = ctx.createLinearGradient(sw - 120, 0, sw + 120, 0); h.addColorStop(0, 'rgba(255,255,255,0)'); h.addColorStop(0.5, 'rgba(255,255,255,.3)'); h.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = h; ctx.fillRect(sw - 120, -hh * 0.72, 240, hh * 1.44);
            ctx.translate(-slide * lw * 0.6, 0); ctx.font = `900 ${size}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillText('¡GOL!', 5, 9); const f = ctx.createLinearGradient(0, -size * 0.4, 0, size * 0.4); f.addColorStop(0, '#ffffff'); f.addColorStop(1, '#cfd8ee'); ctx.fillStyle = f; ctx.fillText('¡GOL!', 0, 3);
            ctx.restore();
        }

        later(fn, ms) {
            const id = setTimeout(() => { this.timers.delete(id); if (!this.destroyed) fn(); }, ms);
            this.timers.add(id); return id;
        }
        destroy() {
            if (this.phase === 'aim' && this.kind !== 'online') this.save();
            if (this.kind === 'online' && this.phase !== 'over' && this.phase !== 'menu') {
                this.phase = 'over';
                arcade.finish({ game: 'chapas', mode: 'online', won: false, score: 0, time: 0, xp: 5,
                    extra: { online: true, reason: 'resign', level: 'online', gf: this.st.score[this.me], ga: this.st.score[1 - this.me] } });
            }
            this.destroyed = true;
            this.loop.destroy();
            this.cv.destroy();
            window.removeEventListener('pointerup', this.onUp);
            window.removeEventListener('pointercancel', this.onUp);
            document.removeEventListener('keydown', this.onKey);
            if (this.unsubSettings) this.unsubSettings();
            this.timers.forEach(clearTimeout); this.timers.clear();
            if (this.resultModal) this.resultModal.close();
            this.lobby.destroy();
        }
    }

    const plugin = definePlugin({ chapas: (root) => new ChapasGame(root) });
    return plugin;
})();
