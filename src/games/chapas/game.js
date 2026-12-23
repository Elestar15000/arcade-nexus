/* ============================================================
   NEXUS ARCADE · games/chapas/game.js — Fútbol chapas
     · Contra la CPU (Fácil, Normal, Difícil, Maestro)
     · Online 1 contra 1 (vestíbulo compartido)
     · 2 jugadores en el mismo dispositivo
   Controles: arrastra una de tus chapas hacia atrás (como un
   tirachinas) y suelta; cuanto más arrastras, más fuerte. Teclado:
   1–5 o Tab elige chapa, ← → apuntan (Mayús: fino), ↑ ↓ fuerza,
   espacio lanza.
   Online: quien lanza manda el tiro; los dos lo simulan a la vez y
   al terminar quien lanzó manda las posiciones (redondeadas), que el
   otro adopta.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
import { arcade, definePlugin } from '../sdk.js';
import { kit as kitMod } from '../shared/kit.js';
import { chapasLogic } from './logic.js';
import { OnlineLobby } from '../shared/online.js';
import { players as playersMod } from '../shared/players.js';
export default (function () {
    'use strict';

    const { esc, formatNumber, formatTime } = Nexus.util;
    const Kit = kitMod;
    const L = chapasLogic;
    const { W, H, RC, RB, GD, GY0, GY1, MID_X, MID_Y, BALL, N } = L;
    const MX = 74, MY = 52;                         // márgenes alrededor del campo (porterías y vallas)
    const LW = W + MX * 2, LH = H + MY * 2;
    const TURN_TIME = 20;                            // segundos por tiro online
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
            this.sim = null; this.acc = 0; this.spin = 0; this.fx = [];
            this.stats = this.newStats();
            this.build();
            this.cv = Kit.canvas(this.$('#fc-canvas'), this.$('#fc-wrap'), this.$('#fc-stage'), LW, LH, (api) => this.onResize(api));
            this.ctx = this.cv.ctx;
            this.bind();
            this.lobby = new OnlineLobby({
                game: 'chapas', el: this.$('#fc-online'), title: 'CHAPAS ONLINE',
                roomNote: `Por turnos: lanza una chapa y espera al rival. Gana quien llegue antes a ${this.target()} goles. Tienes ${TURN_TIME} s por tiro.`,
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
            this.loop = Kit.loop((dt) => this.update(dt), () => this.draw());
            this.loop.start();
            const code = OnlineLobby.inviteCode('chapas');
            if (code) { this.kind = 'online'; this.overlay.hidden = true; this.lobby.show(); this.lobby.join(code); }
            else if (!this.resumeSaved()) this.showHome();
            this.unsubSettings = arcade.on('settings:change', () => this.updateSide());
            this.updateSide();
        }

        newStats() { return { shots: 0, goals: 0, against: 0, longGoals: 0, bankGoals: 0, ownGoals: 0, maxDeficit: 0, touches: 0 }; }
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
            // Móvil en vertical: el campo se gira 90° (cada equipo ataca hacia arriba o hacia abajo)
            const wrap = this.$('#fc-wrap'), vertical = wrap.clientHeight > wrap.clientWidth * 1.1;
            if (vertical !== !!this.vertical) {
                this.vertical = vertical;
                api.lw = vertical ? LH : LW; api.lh = vertical ? LW : LH;
                this.later(() => api.resize(), 0);
            }
        }
        /** Puntero → coordenadas del campo. */
        toField(e) {
            const rc = this.canvas.getBoundingClientRect();
            const cx = (e.clientX - rc.left) / rc.width * this.cv.lw, cy = (e.clientY - rc.top) / rc.height * this.cv.lh;
            // En vertical, el campo se gira 90° en sentido antihorario: la portería del equipo 0 queda abajo
            const X = this.vertical ? LW - cy : cx, Y = this.vertical ? cx : cy;
            return { x: X - MX, y: Y - MY };
        }

        /** Coordenadas del campo → punto de la pantalla (lo contrario de toField). */
        toScreen(x, y) {
            const rc = this.canvas.getBoundingClientRect(), X = x + MX, Y = y + MY;
            const cx = this.vertical ? Y : X, cy = this.vertical ? LW - X : Y;
            return { x: rc.left + cx / this.cv.lw * rc.width, y: rc.top + cy / this.cv.lh * rc.height };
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
            this.aim.p = Math.max(0, Math.min(1, (len - RC * 0.6) / PULL));
            this.sendAim();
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
            this.sim = null; this.cpuPlan = null; this.pendingRes = null; this.drag = null; this.goalFx = null; this.fx = [];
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
            this.sim = L.createSim(this.st.b, shot);
            this.acc = 0; this.evSeen = { hits: 0, kicks: 0, walls: 0 }; this.goalSeen = false;
            this.phase = 'moving'; this.drag = null;
            arcade.audio.play('cpFlick', shot.p);
            this.updateSide();
        }
        update(dt) {
            this.fx = this.fx.filter(f => (f.t += dt) < f.life);
            if (this.goalFx) { this.goalFx.t += dt; if (this.goalFx.t > 2.2) this.goalFx = null; }
            if (this.cpuPlan) this.cpuStep(dt);
            if (this.phase === 'moving' && this.sim) {
                this.acc += dt * (this.ff !== null && this.ff !== undefined ? 3 : 1);
                let n = 0;
                const before = this.sim.b[BALL];
                const bx = before.x, by = before.y;
                while (this.acc >= L.DT && n < 3000) { L.step(this.sim); this.acc -= L.DT; n++; if (this.sim.done) break; }
                const ball = this.sim.b[BALL];
                this.spin += Math.hypot(ball.x - bx, ball.y - by) / RB;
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
            return { goal: r.goal, own: r.own, bank: !!r.bank, long, touched: !!(sim ? sim.ev.firstTouch >= 0 : r.touched) };
        }
        packState() {
            const s = this.st;
            return { b: s.b.map(p => [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100]), turn: s.turn, kick: s.kick, score: s.score.slice(), target: s.target, shots: s.shots, over: s.over, win: s.winner, reason: s.reason };
        }
        unpackState(p) {
            const s = this.st;
            s.b = p.b.map(v => ({ x: +v[0], y: +v[1], vx: 0, vy: 0 }));
            Object.assign(s, { turn: p.turn, kick: p.kick, score: p.score.slice(), target: p.target, shots: p.shots, over: p.over, winner: p.win, reason: p.reason });
        }

        /** Contabiliza la jugada y pasa el turno (o termina). by = equipo que lanzó. */
        afterShot(res, by) {
            const s = this.stats;
            const counts = this.kind !== 'local';
            if (counts && by === this.me) { s.shots++; if (res.touched) s.touches++; }
            if (res.goal >= 0) {
                const forMe = res.goal === this.me;
                if (counts) {
                    if (forMe) { s.goals++; if (res.long && by === this.me) s.longGoals++; if (res.bank && by === this.me) s.bankGoals++; }
                    else { s.against++; if (res.own && by === this.me) s.ownGoals++; }
                    s.maxDeficit = Math.max(s.maxDeficit, this.st.score[1 - this.me] - this.st.score[this.me]);
                }
                const who = this.kind === 'local' ? this.teams[res.goal].name : forMe ? '¡Gol tuyo!' : this.kind === 'cpu' ? 'Gol de la CPU' : 'Gol del rival';
                this.toast(`⚽ ${res.own ? 'Gol en propia puerta · ' : ''}${this.kind === 'local' ? 'Gol de ' + who : who}${res.long ? ' · ¡desde tu campo!' : ''}`);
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
            const el = this.$('#fc-clock');
            const txt = `⏱️ ${Math.max(0, Math.ceil(left))} s`;
            if (el.textContent !== txt) { el.textContent = txt; el.classList.toggle('low', left < 6); }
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
                extra: { online, level: mode, reason, gf, ga, target: st.target, shots: s.shots, longGoals: s.longGoals, bankGoals: s.bankGoals,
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
                        { label: 'Goles', value: `${gf} – ${ga}` }, { label: 'Tiros', value: String(s.shots) },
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
                <div class="fc-logo lh-1 justify-content-center"><span class="fc-logo-cap" aria-hidden="true"></span> CHAPAS</div>
                <p class="ax-sub">Fútbol por turnos: lanza tus chapas contra el balón y marca ${this.target()} goles antes que tu rival.</p>
                <div class="fc-choices">
                    <button type="button" class="fc-choice" data-do="go-cpu"><span>🤖</span><strong>Contra la máquina</strong><small>4 niveles, de Fácil a Maestro</small></button>
                    <button type="button" class="fc-choice" data-do="go-online"><span>🌐</span><strong>Online 1 contra 1</strong><small>Crea una sala o entra con un código</small></button>
                    <button type="button" class="fc-choice fc-choice-wide" data-do="local"><span>👥</span><strong>2 jugadores</strong><small>En el mismo dispositivo, por turnos (no cuenta para estadísticas)</small></button>
                </div>
                ${best.played ? `<div class="ax-best">Llevas <b>${best.wins}</b> victorias en ${best.played} partidos</div>` : ''}
                <details class="fc-rules text-start text-body-secondary"><summary>📖 Reglas</summary>
                    <ul>
                        <li>Cada equipo tiene 5 chapas. En tu turno lanzas <b>una</b>: arrástrala hacia atrás y suelta (más arrastre, más fuerza).</li>
                        <li>Cuando todo se para, le toca al rival. Marcar no da otro tiro.</li>
                        <li>Es gol cuando el balón cruza entero la línea de gol. Tras un gol se recolocan las chapas y saca quien lo ha recibido.</li>
                        <li>Las chapas no pueden entrar en las porterías; el balón rebota en las vallas y en los postes.</li>
                        <li>Gana quien llega antes a ${this.target()} goles (cámbialo en los ajustes del juego: 2, 3 o 5).</li>
                        <li>Mientras ruedan las chapas, mantén pulsado sobre el campo para acelerar.</li>
                    </ul></details>
                ${playing ? '<div class="ax-play-row"><button class="btn btn-ghost" data-do="close" type="button">▶ Volver al partido</button></div>' : ''}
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
                const c = document.createElement('canvas'), d = Math.ceil(size * 2);
                c.width = d; c.height = d;
                const x = c.getContext('2d'); x.scale(d / (RC * 2 + 8), d / (RC * 2 + 8));
                drawCap(x, RC + 4, RC + 2, t, { flat: true });
                this.crestCache[key] = c.toDataURL();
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
                const html = `${this.crest(t, 30)}<span><b>${esc(local ? t.name : p.name)}${p.me ? ' <small>(tú)</small>' : ''}</b><small>${esc(local ? (i === 0 ? 'Izquierda' : 'Derecha') : t.name)}</small></span>`;
                if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
                el.classList.toggle('turn', playing && st.turn === i);
            });
            // Jugadores (con su icono, fondo y etiquetas)
            const card = (p, i) => ({ info: p, cls: playing && st.turn === i ? 'turn' : '', html: `
                <span class="fc-pl-av">${local ? this.crest(this.teams[i], 40) : playersMod.av(p, 'sm')}</span>
                <span class="fc-pl-info"><b>${esc(p.name)}${p.me ? ' <small>(tú)</small>' : ''}</b>${local ? '' : playersMod.tags(p, 'chapas', { level: false, of: false, hideUnranked: true })}
                    <small>${esc(this.teams[i].name)} · ${st.score[i]} ${st.score[i] === 1 ? 'gol' : 'goles'}</small></span>
                ${playing && st.turn === i && this.cpuPlan ? '<span class="fc-thinking"><i></i><i></i><i></i></span>' : ''}` });
            playersMod.paintList(this.$('#fc-players'), pl.map(card), 'fc-pl');
            // Estado
            let s;
            if (this.phase === 'menu') s = 'Elige un modo para empezar';
            else if (this.phase === 'over') s = local ? `🏆 Gana ${this.teams[st.winner].name}` : st.winner === this.me ? '🏆 ¡Has ganado!' : '🏁 Partido terminado';
            else if (this.phase === 'moving') s = this.sim && this.sim.goal >= 0 ? '⚽ ¡GOL!' : 'Las chapas ruedan…';
            else if (this.phase === 'wait') s = 'Sincronizando con tu rival…';
            else if (local) s = `Lanza ${this.teams[st.turn].name}`;
            else if (this.myTurn) s = '👟 Te toca: arrastra una chapa y suelta';
            else s = this.kind === 'cpu' ? '🤖 Juega la CPU' : `Juega ${(this.lobby.peer && this.lobby.peer.name) || 'tu rival'}…`;
            set('#fc-status', s);
            this.$('#fc-clock').hidden = !(online && this.phase === 'aim');
            this.$('#fc-resign').disabled = !playing;
            this.$('#fc-resign').textContent = local ? '🏳️ Terminar' : '🏳️ Rendirse';
            const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
            set('#fc-tip', coarse ? 'Pon el dedo en una de tus chapas, arrástralo hacia atrás y suelta: la chapa sale al lado contrario. Mantén pulsado mientras ruedan para acelerar.'
                : 'Pincha una de tus chapas, arrastra hacia atrás y suelta: la chapa sale al lado contrario. Teclado: 1–5 elige chapa, ← → apuntan (Mayús: fino), ↑ ↓ fuerza, espacio lanza.');
            const pill = (id, v) => { const el = this.root.querySelector(`[data-pill="${id}"]`); if (el && el.textContent !== v) el.textContent = v; };
            pill('score', `${st.score[0]} – ${st.score[1]}`);
            pill('turn', !playing ? '–' : local ? this.teams[st.turn].name : st.turn === this.me ? 'Tú' : this.kind === 'cpu' ? 'CPU' : 'Rival');
            pill('ping', online && this.lobby.rtt != null ? Math.round(this.lobby.rtt) + ' ms' : '–');
        }

        // ── Dibujo ──────────────────────────────────────────
        draw() {
            const ctx = this.ctx;
            ctx.save();
            ctx.clearRect(0, 0, this.cv.lw, this.cv.lh);
            if (this.vertical) { ctx.translate(0, LW); ctx.rotate(-Math.PI / 2); }
            this.drawPitch(ctx);
            ctx.translate(MX, MY);
            const b = this.sim ? this.sim.b : this.st.b;
            const aiming = this.phase === 'aim' && !this.st.over;
            const turnT = this.st.turn, glowMine = aiming && (this.myTurn || this.kind === 'local');
            // Chapas y balón (sombras primero)
            for (let i = 0; i < BALL; i++) {
                const t = L.team(i), glow = aiming && t === turnT && (glowMine || this.cpuTurn || this.kind === 'online');
                drawCap(ctx, b[i].x, b[i].y, this.teams[t], {
                    glow: glow ? (i === this.sel ? 1 : this.hover === i ? 0.8 : 0.55) : 0,
                    pulse: performance.now() / 1000, dim: aiming && t !== turnT
                });
            }
            drawBall(ctx, b[BALL].x, b[BALL].y, this.spin);
            if (aiming && this.sel >= 0 && L.team(this.sel) === turnT) this.drawAim(ctx, b);
            // Confeti del gol
            for (const f of this.fx) {
                const k = f.t / f.life;
                ctx.globalAlpha = 1 - k; ctx.fillStyle = f.c;
                ctx.fillRect(f.x + f.vx * f.t, f.y + f.vy * f.t + 160 * f.t * f.t, 6, 6);
            }
            ctx.globalAlpha = 1;
            ctx.restore();
            if (this.goalFx) this.drawGoalBanner(ctx);
        }
        drawPitch(ctx) {
            // Fondo (césped de fuera) y vallas
            ctx.fillStyle = '#145a2c'; ctx.fillRect(0, 0, LW, LH);
            const boards = (x, y, w, h, vert) => {
                const n = vert ? 2 : 4;
                for (let k = 0; k < n; k++) {
                    const bx = vert ? x : x + k * w / n + 4, by = vert ? y + k * h / n + 4 : y, bw = vert ? w : w / n - 8, bh = vert ? h / n - 8 : h;
                    const g = ctx.createLinearGradient(bx, by, bx, by + bh);
                    const cols = [['#1e40af', '#1d4ed8'], ['#15803d', '#16a34a'], ['#b45309', '#d97706'], ['#6d28d9', '#7c3aed']][k % 4];
                    g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]);
                    ctx.fillStyle = g; ctx.fillRect(bx, by, bw, bh);
                    ctx.save(); ctx.translate(bx + bw / 2, by + bh / 2); if (vert) ctx.rotate(-Math.PI / 2);
                    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = `800 italic ${vert ? 13 : 15}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                    ctx.fillText(k % 2 ? 'CHAPAS' : 'NEXUS ARCADE', 0, 1); ctx.restore();
                }
            };
            boards(MX + 30, 8, W - 60, 28, false);
            boards(MX + 30, LH - 36, W - 60, 28, false);
            boards(8, MY, 22, GY0 - 14, true); boards(8, MY + GY1 + 14, 22, H - GY1 - 14, true);
            boards(LW - 30, MY, 22, GY0 - 14, true); boards(LW - 30, MY + GY1 + 14, 22, H - GY1 - 14, true);
            ctx.save(); ctx.translate(MX, MY);
            // Franjas de césped
            const stripes = 12;
            for (let k = 0; k < stripes; k++) { ctx.fillStyle = k % 2 ? '#3fa33a' : '#4bb543'; ctx.fillRect(k * W / stripes, 0, W / stripes + 0.5, H); }
            const v = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, W * 0.62);
            v.addColorStop(0, 'rgba(255,255,255,.08)'); v.addColorStop(1, 'rgba(0,0,0,.2)');
            ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
            // Líneas
            ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3;
            ctx.strokeRect(0, 0, W, H);
            ctx.beginPath(); ctx.moveTo(MID_X, 0); ctx.lineTo(MID_X, H); ctx.stroke();
            ctx.beginPath(); ctx.arc(MID_X, MID_Y, L.CIRCLE, 0, Math.PI * 2); ctx.stroke();
            ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(MID_X, MID_Y, 5, 0, Math.PI * 2); ctx.fill();
            for (const s of [0, 1]) {
                const x0 = s ? W : 0, d = s ? -1 : 1;
                ctx.strokeRect(Math.min(x0, x0 + d * 160), MID_Y - 165, 160, 330);
                ctx.strokeRect(Math.min(x0, x0 + d * 60), MID_Y - 100, 60, 200);
                ctx.beginPath(); ctx.arc(x0 + d * 115, MID_Y, 4, 0, Math.PI * 2); ctx.fill();
                const pa = Math.acos(45 / 80);
                ctx.beginPath(); if (s) ctx.arc(W - 115, MID_Y, 80, Math.PI - pa, Math.PI + pa); else ctx.arc(115, MID_Y, 80, -pa, pa); ctx.stroke();
                for (const y of [0, H]) {
                    const a0 = s ? (y ? Math.PI : Math.PI / 2) : (y ? Math.PI * 1.5 : 0);
                    ctx.beginPath(); ctx.arc(x0, y, 16, a0, a0 + Math.PI / 2); ctx.stroke();
                }
            }
            // Porterías: red, postes y larguero
            for (const s of [0, 1]) {
                const x0 = s ? W : -GD;
                ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x0, GY0, GD, GY1 - GY0);
                ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1;
                ctx.beginPath();
                for (let y = GY0; y <= GY1; y += 12) { ctx.moveTo(x0, y); ctx.lineTo(x0 + GD, y); }
                for (let x = 0; x <= GD; x += 12) { ctx.moveTo(x0 + x, GY0); ctx.lineTo(x0 + x, GY1); }
                ctx.stroke();
                ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 6; ctx.lineCap = 'round';
                ctx.beginPath(); ctx.moveTo(s ? W : 0, GY0); ctx.lineTo(s ? W + GD : -GD, GY0); ctx.lineTo(s ? W + GD : -GD, GY1); ctx.lineTo(s ? W : 0, GY1); ctx.stroke();
                ctx.fillStyle = '#ffffff';
                for (const y of [GY0, GY1]) { ctx.beginPath(); ctx.arc(s ? W : 0, y, 6, 0, Math.PI * 2); ctx.fill(); }
                ctx.lineCap = 'butt';
            }
            ctx.restore();
        }
        drawAim(ctx, b) {
            const c = b[this.sel], a = this.aim.a, p = this.aim.p, dx = Math.cos(a), dy = Math.sin(a);
            const mine = this.myTurn;
            // Anillo de la chapa elegida
            ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
            ctx.beginPath(); ctx.arc(c.x, c.y, RC + 12, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
            if (p < 0.02) return;
            // Guía hasta el primer choque (y salida del balón si se le da)
            if (mine && arcade.settings.get('chapas.guide') !== false) {
                const tr = L.traceAim(b, this.sel, a);
                ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 7]);
                ctx.beginPath(); ctx.moveTo(c.x + dx * RC, c.y + dy * RC); ctx.lineTo(tr.x, tr.y); ctx.stroke(); ctx.setLineDash([]);
                if (tr.i !== undefined) {
                    ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.beginPath(); ctx.arc(tr.x, tr.y, RC, 0, Math.PI * 2); ctx.stroke();
                    if (tr.i === BALL) {
                        const o = b[BALL], nx = o.x - tr.x, ny = o.y - tr.y, nl = Math.hypot(nx, ny) || 1;
                        ctx.strokeStyle = 'rgba(250, 204, 21, .9)'; ctx.lineWidth = 2.5;
                        ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + nx / nl * 120, o.y + ny / nl * 120); ctx.stroke();
                    }
                }
            }
            // Flecha de fuerza (verde → amarillo → rojo)
            const len = RC + 18 + p * 150;
            const col = p < 0.5 ? `hsl(${110 - p * 120}, 90%, 55%)` : `hsl(${50 - (p - 0.5) * 100}, 95%, 55%)`;
            const sx = c.x + dx * (RC + 6), sy = c.y + dy * (RC + 6), ex = c.x + dx * len, ey = c.y + dy * len, px = -dy, py = dx;
            ctx.save(); ctx.globalAlpha = mine ? 1 : 0.7;
            ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 11; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
            ctx.strokeStyle = col; ctx.lineWidth = 7;
            ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
            ctx.fillStyle = col; ctx.beginPath();
            ctx.moveTo(ex + dx * 20, ey + dy * 20); ctx.lineTo(ex + px * 13, ey + py * 13); ctx.lineTo(ex - px * 13, ey - py * 13); ctx.closePath(); ctx.fill();
            ctx.lineCap = 'butt'; ctx.restore();
            // Porcentaje
            if (mine) {
                ctx.fillStyle = '#fff'; ctx.font = '800 15px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3;
                const tx = c.x - dx * (RC + 24), ty = c.y - dy * (RC + 24), txt = Math.round(p * 100) + '%';
                // En vertical el campo está girado: el texto se endereza
                ctx.save(); ctx.translate(tx, ty); if (this.vertical) ctx.rotate(Math.PI / 2);
                ctx.strokeText(txt, 0, 0); ctx.fillText(txt, 0, 0); ctx.restore();
            }
        }
        drawGoalBanner(ctx) {
            const g = this.goalFx, k = g.t, lw = this.cv.lw, lh = this.cv.lh;
            const a = k < 0.2 ? k / 0.2 : k > 1.8 ? Math.max(0, (2.2 - k) / 0.4) : 1;
            const sc = 0.6 + Math.min(1, k / 0.25) * 0.4 + Math.sin(k * 8) * 0.02;
            const t = this.teams[g.team];
            ctx.save(); ctx.globalAlpha = a;
            ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, lh / 2 - 70, lw, 140);
            ctx.translate(lw / 2, lh / 2); ctx.scale(sc, sc);
            ctx.font = '900 italic 96px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.lineWidth = 10; ctx.strokeStyle = t.c1; ctx.strokeText('¡GOOOL!', 0, 0);
            ctx.fillStyle = '#fff'; ctx.fillText('¡GOOOL!', 0, 0);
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

    // ── Dibujo de piezas ────────────────────────────────────
    /** Chapa: sombra, canto en relieve, cara con degradado, aro y emblema. opts: { glow, pulse, dim, flat } */
    function drawCap(ctx, x, y, t, opts = {}) {
        const r = RC;
        ctx.save();
        if (opts.glow) {
            const k = 0.75 + Math.sin(opts.pulse * 4) * 0.25;
            const g = ctx.createRadialGradient(x, y, r * 0.8, x, y, r + 16);
            g.addColorStop(0, `rgba(165, 243, 252, ${0.55 * opts.glow * k})`); g.addColorStop(1, 'rgba(165, 243, 252, 0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r + 16, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = `rgba(207, 250, 254, ${0.9 * opts.glow})`; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.arc(x, y + 1, r + 3, 0, Math.PI * 2); ctx.stroke();
        }
        if (!opts.flat) { ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 7, r, r * 0.92, 0, 0, Math.PI * 2); ctx.fill(); }
        // Canto
        ctx.fillStyle = shade(t.c1, -0.45); ctx.beginPath(); ctx.arc(x, y + 5, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = shade(t.c2, -0.15); ctx.beginPath(); ctx.arc(x, y + 3, r, 0, Math.PI * 2); ctx.fill();
        // Cara
        const f = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.15, x, y, r);
        f.addColorStop(0, shade(t.c1, 0.35)); f.addColorStop(0.7, t.c1); f.addColorStop(1, shade(t.c1, -0.3));
        ctx.fillStyle = f; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = t.c2; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r - 5, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r - 7.5, 0, Math.PI * 2); ctx.stroke();
        // Emblema
        ctx.fillStyle = t.c2; ctx.strokeStyle = t.c2;
        emblem(ctx, t.sym, x, y, r * 0.52);
        // Brillo
        const sh = ctx.createLinearGradient(x, y - r, x, y + r * 0.2);
        sh.addColorStop(0, 'rgba(255,255,255,.38)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sh; ctx.beginPath(); ctx.ellipse(x, y - r * 0.42, r * 0.72, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
        if (opts.dim) { ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
    }
    function emblem(ctx, sym, x, y, s) {
        ctx.beginPath();
        if (sym === 'bolt') {
            ctx.moveTo(x + s * 0.15, y - s); ctx.lineTo(x - s * 0.55, y + s * 0.12); ctx.lineTo(x - s * 0.02, y + s * 0.12);
            ctx.lineTo(x - s * 0.18, y + s); ctx.lineTo(x + s * 0.58, y - s * 0.18); ctx.lineTo(x + s * 0.06, y - s * 0.18); ctx.closePath(); ctx.fill();
        } else if (sym === 'flame') {
            ctx.moveTo(x, y - s); ctx.bezierCurveTo(x + s * 0.9, y - s * 0.2, x + s * 0.8, y + s, x, y + s);
            ctx.bezierCurveTo(x - s * 0.8, y + s, x - s * 0.9, y - s * 0.1, x - s * 0.25, y - s * 0.35);
            ctx.bezierCurveTo(x - s * 0.2, y + s * 0.1, x + s * 0.1, y + s * 0.1, x, y - s); ctx.fill();
        } else if (sym === 'wave') {
            ctx.lineWidth = s * 0.28; ctx.lineCap = 'round';
            for (const o of [-0.4, 0.3]) { ctx.moveTo(x - s * 0.9, y + o * s); ctx.bezierCurveTo(x - s * 0.45, y + (o - 0.55) * s, x - s * 0.05, y + (o + 0.55) * s, x + s * 0.4, y + o * s); ctx.quadraticCurveTo(x + s * 0.7, y + (o - 0.3) * s, x + s * 0.9, y + o * s); }
            ctx.stroke(); ctx.lineCap = 'butt';
        } else if (sym === 'leaf') {
            ctx.moveTo(x - s * 0.85, y + s * 0.85); ctx.bezierCurveTo(x - s, y - s * 0.6, x + s * 0.2, y - s, x + s * 0.85, y - s * 0.85);
            ctx.bezierCurveTo(x + s, y + s * 0.2, x - s * 0.1, y + s, x - s * 0.85, y + s * 0.85); ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - s * 0.7, y + s * 0.7); ctx.lineTo(x + s * 0.55, y - s * 0.55); ctx.stroke();
        } else if (sym === 'moon') {
            ctx.arc(x, y, s * 0.9, Math.PI * 0.3, Math.PI * 1.7, false);
            ctx.arc(x + s * 0.42, y - s * 0.05, s * 0.72, Math.PI * 1.45, Math.PI * 0.55, true); ctx.closePath(); ctx.fill();
        } else {
            for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? s * 0.42 : s; ctx[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
            ctx.closePath(); ctx.fill();
        }
    }
    /** Balón: blanco con parches negros que giran con el recorrido. */
    function drawBall(ctx, x, y, spin) {
        const r = RB;
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x + 2.5, y + 4, r, r * 0.88, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = '#fafafa'; ctx.fill();
        ctx.save(); ctx.clip();
        ctx.fillStyle = '#111827';
        const rot = spin * 0.6;
        const pent = (cx, cy, s, a0) => { ctx.beginPath(); for (let k = 0; k < 5; k++) { const a = a0 + k * Math.PI * 2 / 5; ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * s, cy + Math.sin(a) * s); } ctx.closePath(); ctx.fill(); };
        const ox = Math.sin(spin * 0.35) * r * 0.25;
        pent(x + ox, y, r * 0.36, rot);
        for (let k = 0; k < 5; k++) { const a = rot + Math.PI / 5 + k * Math.PI * 2 / 5; pent(x + ox + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95, r * 0.3, a); }
        ctx.restore();
        const sh = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r * 1.05);
        sh.addColorStop(0, 'rgba(255,255,255,.7)'); sh.addColorStop(0.4, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,.35)');
        ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }
    /** Aclara (k > 0) u oscurece (k < 0) un color #rrggbb. */
    function shade(hex, k) {
        const n = parseInt(hex.slice(1), 16), ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
        const out = ch.map(c => Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k)));
        return `rgb(${out[0]}, ${out[1]}, ${out[2]})`;
    }

    const plugin = definePlugin({ chapas: (root) => new ChapasGame(root) });
    return plugin;
})();
