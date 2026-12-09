/* ============================================================
   NEXUS ARCADE · games/foosball/game.js — Futbolín (modelo
   Tsunami: portero, 2 defensas, 5 medios y 3 delanteros)
     · Contra la CPU (Fácil, Normal, Difícil, Maestro)
     · 2 jugadores en el mismo dispositivo
     · Online 1 contra 1 en tiempo real (vestíbulo compartido)
   Controles: la barra bajo el ratón (o el dedo) se mueve ENTERA lo
   mismo que el ratón, como una barra de verdad (sin saltos de figura);
   mantener pulsado carga el chut y al soltar se golpea; botón
   derecho o Mayús levanta las figuras para dejar pasar la bola.
   Teclado: W/S o ↑/↓ mover, espacio o D chutar, A o Mayús levantar.
   Dos jugadores: amarillo W/S + D chutar + A levantar;
                  azul ↑/↓ + ← chutar + → levantar.
   Online: el anfitrión simula el partido (equipo 0) y manda una
   foto del estado 30 veces por segundo; el invitado (equipo 1)
   manda su mando y ve el campo al revés (siempre ataca a la derecha).
   ============================================================ */
(function () {
    'use strict';

    const { esc, formatNumber, formatTime } = Nexus.util;
    const Kit = Nexus.games.kit;
    const L = Nexus.games.foosballLogic;
    const { W, H, R, GY0, GY1, LEG, FOOT_HX, FOOT_HY } = L;
    const RL = 46;                                   // marco de madera alrededor del campo
    const LW = W + RL * 2, LH = H + RL * 2;
    const ACCENT = '#2f6bff';
    // Colores del modelo Tsunami: figuras amarillo flúor y azul translúcido
    const RED = '#c8f31d', BLUE = '#2f6bff';
    const NET_HZ = 1 / 30;
    const KEY_SPEED = 520;                           // u/s de la barra con el teclado

    const LEVELS = [
        { id: 'easy', emoji: '🌱', label: 'Fácil', desc: 'Reacciona tarde y chuta flojo.', mult: 1 },
        { id: 'normal', emoji: '🎯', label: 'Normal', desc: 'Anticipa la bola y busca la portería.', mult: 1.6 },
        { id: 'hard', emoji: '🔥', label: 'Difícil', desc: 'Rápido, preciso y con tiros cruzados.', mult: 2.5 },
        { id: 'master', emoji: '💀', label: 'Maestro', desc: 'Lee cada pase y tira a la escuadra.', mult: 4 }
    ];
    const ROLE_NAME = { keeper: 'el portero', defense: 'la defensa', mid: 'los medios', attack: 'la delantera' };
    const goalsSetting = () => { const v = +Nexus.services.settings.get('foosball.goals'); return [3, 5, 7].includes(v) ? v : 5; };

    class FoosballGame {
        constructor(root) {
            this.root = root;
            this.destroyed = false;
            this.timers = new Set();
            this.level = LEVELS[1];
            this.kind = 'cpu';
            this.phase = 'menu';
            this.me = 0;
            this.st = L.newMatch({ target: goalsSetting(), seed: 1 });
            this.st.phase = 'serve'; this.st.timer = 9e9;
            this.pads = [this.newPad(), this.newPad()];       // mando de cada equipo (personas)
            this.remote = { y: H / 2, kick: false, raise: false, bar: null };
            this.aiMem = {};
            this.keys = new Set();
            this.ptrs = new Map();                             // pointerId → equipo (táctil a dos)
            this.flash = null;
            this.netT = 0; this.inputT = 0;
            this.build();
            this.cv = Kit.canvas(this.$('#fb-canvas'), this.$('#fb-wrap'), this.$('#fb-stage'), LW, LH, (api) => this.onResize(api));
            this.ctx = this.cv.ctx;
            this.bind();
            this.lobby = new Nexus.games.OnlineLobby({
                game: 'foosball', el: this.$('#fb-online'), title: 'FUTBOLÍN ONLINE',
                roomNote: 'Partido en tiempo real. El anfitrión juega con las barras de la izquierda; el invitado también se ve atacando hacia la derecha.',
                setting: { label: 'Goles para ganar', choices: [3, 5, 7].map(n => ({ id: String(n), label: `A ${n} goles` })), value: String(goalsSetting()), storeKey: 'nexus.foosballGoals' },
                startOptions: () => ({ seed: (Math.random() * 2 ** 31) >>> 0, serve: Math.random() < 0.5 ? 0 : 1 }),
                onStart: (ctx) => this.startOnline(ctx),
                onMessage: (m) => this.onNet(m),
                onLost: (info) => this.onPeerLost(info),
                onExit: () => this.showHome(),
                onStatus: () => this.updateSide()
            });
            this.loop = Kit.loop((dt) => this.update(dt), () => this.draw(), () => { if (this.phase === 'play' && this.kind !== 'online') this.pause(); });
            this.loop.start();
            const code = Nexus.games.OnlineLobby.inviteCode('foosball');
            if (code) { this.kind = 'online'; this.overlay.hidden = true; this.lobby.show(); this.lobby.join(code); }
            else if (!this.resumeSaved()) this.showHome();
            this.unsubSettings = Nexus.bus.on('settings:change', () => this.updateSide());
            this.updateSide();
        }

        /** Mando de una persona. x: posición del ratón o del dedo en el campo (elige la barra); role: barra elegida con el teclado. */
        /**
         * Mando de una persona. Se maneja la BARRA entera, como en un futbolín de verdad: el ratón o el dedo la desplazan
         * lo mismo que se mueven (aim = desplazamiento pedido para la barra activa), así nunca salta de una figura a otra.
         */
        newPad() { return { x: null, role: null, sel: 'auto', kick: false, raise: false, mouseKick: false, mouseRaise: false, touchKick: false, touchRaise: false, aim: 0, aimBar: -1, dy: 0, lastPY: null }; }
        newStats() { return { golazos: 0, keeperGoals: 0, shots: 0 }; }

        // ── Plantilla ───────────────────────────────────────
        build() {
            this.root.innerHTML = `
            <div class="game ax-game foosball" style="--ax-accent:${ACCENT}">
                ${Kit.header({ emoji: Nexus.ui.icons.logo('foosball'), title: 'Futbolín', pills: [
                    { id: 'score', icon: '⚽', init: '0 – 0', title: 'Marcador' },
                    { id: 'time', icon: '⏱️', init: '0:00', title: 'Tiempo de partido' },
                    { id: 'ping', icon: '📶', init: '–', title: 'Latencia' }] })}
                <div class="ax-body fb-body">
                    <div class="ax-stage-wrap" id="fb-wrap">
                        <div class="ax-stage fb-stage" id="fb-stage">
                            <canvas id="fb-canvas" aria-label="Campo de futbolín" tabindex="0"></canvas>
                            <div class="ax-toast" id="fb-toast" role="status"></div>
                        </div>
                        <div class="fb-touch fb-touch-2" id="fb-touch2" aria-hidden="true">
                            <button class="btn fb-raise-m" type="button" data-raise="1">⤴</button>
                            <button class="btn fb-kick-m blue" type="button" data-kick="1">Chutar</button>
                        </div>
                        <div class="fb-touch" id="fb-touch">
                            <button class="btn fb-raise-m" type="button" data-raise="0" aria-label="Levantar las figuras">⤴</button>
                            <button class="btn btn-primary fb-kick-m" type="button" data-kick="0">⚽ Chutar</button>
                        </div>
                        <div class="ax-overlay fb-overlay" id="fb-overlay"></div>
                        <div class="ol-overlay" id="fb-online" hidden></div>
                    </div>
                    <aside class="ax-side fb-side">
                        <div class="ax-card fb-board" id="fb-board"></div>
                        <div class="ax-card"><div class="fb-status" id="fb-status" role="status" aria-live="polite">–</div>
                            <div class="fb-power" aria-hidden="true"><i id="fb-power"></i></div></div>
                        <div class="ax-card fb-help" id="fb-help"></div>
                        <div class="ax-card">
                            <div class="fb-actions">
                                <button class="btn btn-ghost" id="fb-pause" type="button">⏸ Pausa</button>
                                <button class="btn btn-ghost" id="fb-resign" type="button">🏳️ Rendirse</button>
                                <button class="btn btn-ghost" id="fb-menu" type="button">☰ Menú</button>
                            </div>
                        </div>
                    </aside>
                </div>
            </div>`;
            this.$ = (s) => this.root.querySelector(s);
            this.overlay = this.$('#fb-overlay');
            this.canvas = this.$('#fb-canvas');
        }

        onResize(api) {
            // Móvil en vertical: el campo se gira para que tu portería quede abajo
            const wrap = this.$('#fb-wrap'), vertical = wrap.clientHeight > wrap.clientWidth * 1.15;
            if (vertical !== !!this.vertical) {
                this.vertical = vertical;
                api.lw = vertical ? LH : LW; api.lh = vertical ? LW : LH;
                this.later(() => api.resize(), 0);
            }
        }

        // ── Coordenadas ─────────────────────────────────────
        /** Puntero → coordenadas del campo (las del equipo 0: ataca hacia la derecha). */
        toField(e) {
            const rc = this.canvas.getBoundingClientRect();
            const cx = (e.clientX - rc.left) / rc.width * this.cv.lw, cy = (e.clientY - rc.top) / rc.height * this.cv.lh;
            let X = this.vertical ? LW - cy : cx, Y = this.vertical ? cx : cy;
            if (this.mirror) X = LW - X;
            return { x: X - RL, y: Y - RL };
        }
        get mirror() { return this.kind === 'online' && this.me === 1; }
        get playing() { return this.phase === 'play' || this.phase === 'paused'; }
        /** Equipo que maneja cada mando humano: [P1, P2] (P2 sólo en local). */
        humanTeam(i) { return this.kind === 'local' ? i : this.me; }

        // ── Entrada ─────────────────────────────────────────
        bind() {
            const cvs = this.canvas;
            cvs.addEventListener('contextmenu', (e) => e.preventDefault());
            cvs.addEventListener('pointerdown', (e) => this.onDown(e));
            cvs.addEventListener('pointermove', (e) => this.onMove(e));
            // El ratón sale del campo: al volver a entrar la barra no salta hasta él
            cvs.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.pads[0].lastPY = null; });
            this.onUp = (e) => this.onRelease(e);
            window.addEventListener('pointerup', this.onUp);
            window.addEventListener('pointercancel', this.onUp);
            // Botones táctiles: mantener «Chutar» carga el tiro; «⤴» levanta mientras se mantiene
            const hold = (sel, key) => {
                this.root.querySelectorAll(sel).forEach(btn => {
                    const i = Number(btn.dataset[key]);
                    const on = (e) => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch (_) { /* puntero sintético */ } btn.classList.add('on'); this.pads[i][key === 'kick' ? 'touchKick' : 'touchRaise'] = true; if (key === 'raise') this.pads[i].raiseTap = true; };
                    const off = () => { btn.classList.remove('on'); this.pads[i][key === 'kick' ? 'touchKick' : 'touchRaise'] = false; };
                    btn.addEventListener('pointerdown', on);
                    btn.addEventListener('pointerup', off); btn.addEventListener('pointercancel', off); btn.addEventListener('lostpointercapture', off);
                    btn.addEventListener('contextmenu', (e) => e.preventDefault());
                });
            };
            hold('[data-kick]', 'kick'); hold('[data-raise]', 'raise');
            this.$('#fb-pause').addEventListener('click', () => (this.phase === 'paused' ? this.resume() : this.pause()));
            this.$('#fb-resign').addEventListener('click', () => this.resign());
            this.$('#fb-menu').addEventListener('click', () => this.openMenu());
            this.overlay.addEventListener('click', (e) => this.onOverlay(e));
            this.onKey = (e) => this.key(e, true);
            this.onKeyUp = (e) => this.key(e, false);
            document.addEventListener('keydown', this.onKey);
            document.addEventListener('keyup', this.onKeyUp);
            this.onBlur = () => { this.keys.clear(); this.pads.forEach(p => { p.mouseKick = p.mouseRaise = p.touchKick = p.touchRaise = false; }); };
            window.addEventListener('blur', this.onBlur);
        }
        key(e, down) {
            if (this.destroyed || document.querySelector('.modal-overlay.active')) return;
            if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
            const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
            if (down && (k === 'p' || k === 'Escape') && this.kind !== 'online' && this.playing) { e.preventDefault(); this.phase === 'paused' ? this.resume() : this.pause(); return; }
            // Elegir barra con el teclado: 1-4 (portero, defensas, medios, delanteros); en local, el azul con 7-0
            const ROLE_KEYS = ['keeper', 'defense', 'mid', 'attack'];
            if (down && this.playing && /^[1-47-90]$/.test(k)) {
                const p2 = this.kind === 'local' && /^[7-90]$/.test(k);
                if (!p2 && /^[7-90]$/.test(k)) return;
                const idx = p2 ? (k === '0' ? 3 : +k - 7) : +k - 1;
                const pad = this.pads[p2 ? 1 : 0];
                pad.role = ROLE_KEYS[idx]; pad.sel = 'manual'; e.preventDefault(); return;
            }
            const used = ['w', 's', 'a', 'd', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Shift'];
            if (!used.includes(k) || !this.playing) return;
            e.preventDefault();
            if (down) {
                // Una pulsación corta de «levantar» cuenta aunque se suelte antes del siguiente fotograma
                if (!this.keys.has(k) && ['a', 'Shift', 'ArrowRight'].includes(k)) { const p2 = this.kind === 'local' && k === 'ArrowRight'; const pad = this.pads[p2 ? 1 : 0]; if (this.kind === 'local' ? (p2 || k !== 'ArrowRight') : true) pad.raiseTap = true; }
                this.keys.add(k);
            } else this.keys.delete(k);
        }
        onDown(e) {
            if (!this.playing) return;
            this.canvas.focus({ preventScroll: true });
            const p = this.toField(e);
            const team = this.kind === 'local' && e.pointerType !== 'mouse' ? (p.x < W / 2 ? 0 : 1) : this.humanTeam(0);
            const i = this.kind === 'local' ? team : 0;
            this.ptrs.set(e.pointerId, i);
            const pad = this.pads[i];
            pad.lastPY = p.y; pad.x = p.x; pad.sel = 'pointer';           // al tocar no se mueve nada: sólo al arrastrar
            if (e.pointerType === 'mouse') {
                e.preventDefault();
                if (e.button === 2) { pad.mouseRaise = true; pad.raiseTap = true; } else if (e.button === 0) pad.mouseKick = true;
            }
        }
        onMove(e) {
            if (!this.playing) return;
            const p = this.toField(e);
            // La barra que se maneja es la que está bajo el ratón (o el dedo)
            const drag = (pad) => { if (pad.lastPY !== null) pad.dy += p.y - pad.lastPY; pad.lastPY = p.y; pad.x = p.x; pad.sel = 'pointer'; };
            if (e.pointerType === 'mouse') { drag(this.pads[0]); return; }
            const i = this.ptrs.get(e.pointerId);
            if (i === undefined) return;
            drag(this.pads[i]);
        }
        onRelease(e) {
            if (e.pointerType === 'mouse') { const pad = this.pads[0]; if (e.button === 2) pad.mouseRaise = false; else pad.mouseKick = false; }
            else { const i = this.ptrs.get(e.pointerId); if (i !== undefined) this.pads[i].lastPY = null; }      // el siguiente toque empieza de cero
            this.ptrs.delete(e.pointerId);
        }
        /** Lee el mando de la persona i (0 = P1, 1 = P2 en local) para este fotograma. */
        readPad(i, dt) {
            const pad = this.pads[i], k = this.keys, local = this.kind === 'local';
            const up = local ? (i === 0 ? k.has('w') : k.has('ArrowUp')) : (k.has('w') || k.has('ArrowUp'));
            const down = local ? (i === 0 ? k.has('s') : k.has('ArrowDown')) : (k.has('s') || k.has('ArrowDown'));
            const kick = local ? (i === 0 ? k.has('d') || k.has(' ') : k.has('ArrowLeft')) : (k.has(' ') || k.has('d'));
            const raise = local ? (i === 0 ? k.has('a') || k.has('Shift') : k.has('ArrowRight')) : (k.has('a') || k.has('Shift'));
            if ((up || down) && pad.sel === 'pointer') pad.sel = 'auto';        // con el teclado, la barra la elige la bola (o 1-4)
            const team = this.humanTeam(i);
            const bar = L.activeBar(this.st, team, pad.sel === 'pointer' ? { x: pad.x } : pad.sel === 'manual' ? { role: pad.role } : {});
            // La barra entera se desplaza lo que se mueve el ratón/dedo (o las flechas); al cambiar de barra se parte de donde está
            const rod = this.st.bars[bar];
            if (pad.aimBar !== bar) { pad.aimBar = bar; pad.aim = rod.off; }
            pad.aim += pad.dy; pad.dy = 0;
            if (up || down) pad.aim += (down ? 1 : -1) * KEY_SPEED * dt;
            pad.aim = Math.max(-rod.range, Math.min(rod.range, pad.aim));
            // «Levantar» es un interruptor: un toque, aunque dure menos que un fotograma, cuenta en el siguiente fotograma
            let rz = raise || pad.mouseRaise || pad.touchRaise;
            if (pad.raiseTap) { rz = true; pad.raiseTap = false; }
            return { off: pad.aim, kick: kick || pad.mouseKick || pad.touchKick, raise: rz, speed: 2600, bar };
        }

        // ── Partidas ────────────────────────────────────────
        startCpu() { this.newMatch('cpu', (Math.random() * 2 ** 31) >>> 0, Math.random() < 0.5 ? 0 : 1, 0, goalsSetting()); }
        startLocal() { this.newMatch('local', (Math.random() * 2 ** 31) >>> 0, Math.random() < 0.5 ? 0 : 1, 0, goalsSetting()); }
        newMatch(kind, seed, serve, me, target) {
            if (this.resultModal) { this.resultModal.close(); this.resultModal = null; }
            this.kind = kind; this.me = me;
            this.st = L.newMatch({ target, serve, seed });
            this.pads = [this.newPad(), this.newPad()];
            this.remote = { y: H / 2, kick: false, raise: false, bar: null };
            this.aiMem = {}; this.aiRand = L.rng(seed ^ 0x5bd1e995);
            this.stats = this.newStats();
            this.keys.clear(); this.ptrs.clear();
            this.flash = null; this.snap = null;
            this.startedAt = Date.now();
            this.phase = 'play';
            this.overlay.hidden = true;
            this.lastScore = [0, 0];
            Nexus.audio.play('click');
            this.save();
            this.updateSide();
            this.canvas.focus({ preventScroll: true });
        }
        startOnline({ role, opts }) {
            const target = [3, 5, 7].includes(+opts.setting) ? +opts.setting : 5;
            this.newMatch('online', opts.seed >>> 0, opts.serve ? 1 : 0, role === 'host' ? 0 : 1, target);
            Nexus.ui.toast(`Partido a ${target} goles. ${this.me === 0 ? 'Juegas en amarillo desde la izquierda' : 'Juegas en amarillo: tu portería, a la izquierda'}`, { icon: '⚽' });
        }
        pause() {
            if (this.phase !== 'play' || this.kind === 'online') return;
            this.phase = 'paused'; this.keys.clear();
            this.save();
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel">
                <h2 class="ax-big">PAUSA</h2>
                <p class="ax-sub">${this.st.score[0]} – ${this.st.score[1]} · partido a ${this.st.target} goles</p>
                <div class="ax-play-row">
                    <button class="btn btn-ghost" data-do="home" type="button">☰ Menú</button>
                    <button class="btn btn-primary btn-glow" data-do="resume" type="button">▶ Seguir</button>
                </div></div>`;
            this.updateSide();
        }
        resume() {
            if (this.phase !== 'paused') return;
            this.phase = 'play'; this.overlay.hidden = true;
            this.updateSide();
            this.canvas.focus({ preventScroll: true });
        }

        // ── Bucle ───────────────────────────────────────────
        update(dt) {
            if (this.destroyed) return;
            if (this.flash) { this.flash.t += dt; if (this.flash.t > 1.6) this.flash = null; }
            if (this.phase !== 'play') return;
            const st = this.st;
            if (this.kind === 'online' && this.me === 1) { this.guestUpdate(dt); return; }
            const inputs = [null, null];
            if (this.kind === 'cpu') {
                inputs[this.me] = this.readPad(0, dt);
                inputs[1 - this.me] = L.ai(st, 1 - this.me, this.level.id, this.aiMem, dt, this.aiRand);
            } else if (this.kind === 'local') {
                inputs[0] = this.readPad(0, dt); inputs[1] = this.readPad(1, dt);
            } else {
                inputs[0] = this.readPad(0, dt);
                const rb = this.remote.bar;
                const rTap = !!this.remote.raiseTap; this.remote.raiseTap = false;     // un toque de «levantar» del invitado no se pierde
                inputs[1] = { y: this.remote.y, off: this.remote.off, kick: this.remote.kick, raise: this.remote.raise || rTap, speed: 2600, bar: typeof rb === 'number' && st.bars[rb] && st.bars[rb].team === 1 ? rb : L.activeBar(st, 1) };
            }
            this.myInput = inputs[this.kind === 'local' ? 0 : this.me];
            this.activeBars = this.kind === 'local' ? [inputs[0].bar, inputs[1].bar] : [inputs[this.me].bar];
            L.step(st, dt, inputs);
            this.handleEvents(st.events);
            if (this.kind === 'online') {
                for (const e of st.events) if (e.k !== 'goal' && this.netEvents.length < 12) this.netEvents.push([e.k, Math.round((e.v || 0) * 100) / 100]);
                this.netT += dt;
                if (this.netT >= NET_HZ) { this.netT = 0; this.sendSnap(); }
            }
            if (st.phase === 'over') this.finish(st.winner === this.me || (this.kind === 'local' && st.winner === 0) ? 'win' : 'lose');
            this.tickSide();
        }
        handleEvents(evs) {
            const A = Nexus.audio;
            for (const e of evs) {
                if (e.k === 'kick') A.play('fbKick', e.v);
                else if (e.k === 'touch') { if (e.v > 0.08) A.play('fbTouch', e.v); }
                else if (e.k === 'wall') A.play('fbWall', e.v);
                else if (e.k === 'serve') A.play('fbServe');
                else if (e.k === 'dead') this.toast('Bola muerta: saque neutral');
                else if (e.k === 'goal') {
                    if (this.kind === 'online' && this.me === 0 && this.phase === 'play')
                        this.lobby.send({ t: 'G', team: e.team, own: !!e.own, keeper: !!e.keeper, speed: Math.round(e.speed || 0), role: e.role || null, s: this.st.score.slice() });
                    this.onGoal(e);
                }
            }
        }
        onGoal(e) {
            Nexus.audio.play('fbGoal');
            const mine = this.kind === 'local' ? null : e.team === this.me;
            if (mine) {
                if (!e.own && e.speed >= 1400) this.stats.golazos++;
                if (e.keeper) this.stats.keeperGoals++;
            }
            const who = this.kind === 'local' ? (e.team === 0 ? 'Amarillo' : 'Azul') : mine ? 'Tú' : this.kind === 'cpu' ? 'CPU' : (this.lobby.peer && this.lobby.peer.name) || 'Rival';
            const how = e.own ? 'en propia puerta' : e.keeper ? '¡desde la portería!' : e.speed >= 1400 ? '¡golazo!' : e.role ? `con ${ROLE_NAME[e.role]}` : '';
            this.flash = { t: 0, team: e.team, text: e.own ? '¡EN PROPIA!' : e.speed >= 1400 ? '¡GOLAZO!' : '¡GOOOL!' };
            this.toast(`⚽ Gol · ${who} ${how}`.trim());
            this.updateSide();
        }

        // ── Online ──────────────────────────────────────────
        sendSnap() {
            const st = this.st, b = st.ball, r1 = (v) => Math.round(v * 10) / 10;
            const snap = { t: 'S', b: [r1(b.x), r1(b.y), Math.round(b.vx), Math.round(b.vy), r1(b.z || 0)],
                o: st.bars.map(bar => r1(bar.off)), th: st.teams.map(t => Math.round(t.theta * 100) / 100), bt: st.bars.map(bar => Math.round((bar.theta || 0) * 100) / 100), ph: st.phase, tm: Math.round(st.timer * 100) / 100,
                c: Math.round(st.teams[1].charge * 100) / 100, s: st.score.slice(), e: this.netEvents, time: Math.round(st.time * 10) / 10 };
            this.netEvents = [];
            this.lobby.net && this.lobby.net.conn.send(snap, false);
        }
        get netEvents() { return this._ne || (this._ne = []); }
        set netEvents(v) { this._ne = v; }
        guestUpdate(dt) {
            const st = this.st, my = this.readPad(0, dt);
            this.myInput = my; this.activeBars = [my.bar];
            // Mis barras responden al momento; el resto llega del anfitrión
            L.control(st, 1, my, dt);
            if (st.phase === 'live') {
                const b = st.ball, sp = Math.hypot(b.vx, b.vy);
                if (sp > 0) { const dec = (55 + 0.32 * sp) * dt, k = sp <= dec ? 0 : (sp - dec) / sp; b.vx *= k; b.vy *= k; }
                b.x = Math.max(-R * 2, Math.min(W + R * 2, b.x + b.vx * dt));
                b.y = Math.max(R, Math.min(H - R, b.y + b.vy * dt));
            }
            st.time += dt;
            this.inputT += dt;
            const changed = my.kick !== this.sentKick || my.raise !== this.sentRaise || my.bar !== this.sentBar;
            if (this.lobby.net && (this.inputT >= NET_HZ || changed)) {
                this.inputT = 0;
                const msg = { t: 'I', o: Math.round(my.off * 10) / 10, k: my.kick ? 1 : 0, r: my.raise ? 1 : 0, b: my.bar };
                this.lobby.net.conn.send(msg, changed);
                this.sentKick = my.kick; this.sentRaise = my.raise; this.sentBar = my.bar;
            }
            this.tickSide();
        }
        applySnap(m) {
            const st = this.st;
            if (!Array.isArray(m.b) || !Array.isArray(m.o) || m.o.length !== st.bars.length) return;
            const b = st.ball;
            b.x = +m.b[0]; b.y = +m.b[1]; b.vx = +m.b[2]; b.vy = +m.b[3]; b.z = +m.b[4] || 0;
            st.bars.forEach((bar, i) => { if (bar.team !== 1) { const o = +m.o[i] || 0; bar.vy = (o - bar.off) * 30; bar.off = o; } });
            const t0 = st.teams[0], th = +m.th[0] || 0;
            t0.omega = (th - t0.theta) * 30; t0.theta = th;
            // Giro de cada barra del anfitrión (una puede estar levantada mientras maneja otra)
            if (Array.isArray(m.bt)) st.bars.forEach((bar, i) => { if (bar.team !== 1) { const v = +m.bt[i] || 0; bar.omega = (v - (bar.theta || 0)) * 30; bar.theta = v; } });
            st.phase = m.ph === 'live' || m.ph === 'serve' || m.ph === 'goal' ? m.ph : st.phase;
            st.timer = +m.tm || 0;
            if (Array.isArray(m.s)) st.score = [+m.s[0] || 0, +m.s[1] || 0];
            if (typeof m.time === 'number') st.time = m.time;
            if (Array.isArray(m.e)) this.handleEvents(m.e.filter(x => Array.isArray(x)).map(x => ({ k: x[0], v: +x[1] || 0 })));
        }
        onNet(m) {
            if (this.kind !== 'online' || !m) return;
            if (m.t === 'I' && this.me === 0) { this.remote.y = +m.y || H / 2; this.remote.off = Number.isFinite(+m.o) && m.o !== null ? +m.o : null; this.remote.kick = !!m.k; this.remote.raise = !!m.r; if (m.r) this.remote.raiseTap = true; this.remote.bar = Number.isInteger(m.b) ? m.b : null; }
            else if (m.t === 'S' && this.me === 1 && this.phase === 'play') this.applySnap(m);
            else if (m.t === 'G' && this.me === 1 && this.phase === 'play') {
                this.st.score = [+m.s[0] || 0, +m.s[1] || 0];
                this.onGoal({ team: m.team, own: !!m.own, keeper: !!m.keeper, speed: +m.speed || 0, role: m.role || null });
            } else if (m.t === 'E' && this.me === 1 && this.phase === 'play') {
                const st = this.st;
                st.score = [+m.s[0] || 0, +m.s[1] || 0]; st.winner = m.w === 1 ? 1 : 0; st.phase = 'over';
                if (Array.isArray(m.stats)) st.stats = m.stats;
                this.finish(st.winner === this.me ? 'win' : 'lose');
            } else if (m.t === 'resign') {
                if (this.playing) { this.st.winner = this.me; this.st.phase = 'over'; this.finish('forfeit'); }
            }
        }
        onPeerLost({ wasPlaying }) {
            if (wasPlaying && this.kind === 'online' && this.playing) { this.st.winner = this.me; this.st.phase = 'over'; this.finish('forfeit'); }
            this.updateSide();
        }

        // ── Fin ─────────────────────────────────────────────
        resign() {
            if (!this.playing) return;
            const local = this.kind === 'local';
            const wasPaused = this.phase === 'paused';
            if (!wasPaused && this.kind !== 'online') this.pause();
            Nexus.ui.modal.confirm({ title: local ? 'Terminar el partido' : 'Rendirse', icon: '🏳️', danger: !local, confirmLabel: local ? 'Terminar' : 'Rendirme',
                message: local ? 'El partido se termina sin resultado.' : 'El partido contará como derrota.' }).then(ok => {
                if (this.destroyed || !this.playing) return;
                if (!ok) return;
                if (local) { this.phase = 'menu'; this.save(); this.showHome(); return; }
                if (this.kind === 'online') this.lobby.send({ t: 'resign' });
                this.st.winner = 1 - this.me; this.st.phase = 'over';
                this.finish('resign');
            });
        }
        finish(reason) {
            if (this.phase === 'over' || this.phase === 'menu') return;
            this.phase = 'over';
            const st = this.st, online = this.kind === 'online', local = this.kind === 'local';
            if (online) {
                if (this.me === 0 && reason !== 'forfeit') {
                    this.sendSnap();
                    this.lobby.send({ t: 'E', s: st.score, w: st.winner, stats: st.stats });
                }
                this.lobby.gameOver();
            }
            this.keys.clear();
            this.save();
            const me = local ? 0 : this.me, gf = st.score[me], ga = st.score[1 - me];
            const won = local ? st.winner === 0 : st.winner === this.me;
            const time = Math.round((Date.now() - this.startedAt) / 1000);
            const mode = local ? 'local' : online ? 'online' : this.level.id;
            const mult = online ? 2 : local ? 0 : this.level.mult;
            const ms = st.stats[me] || {};
            const score = local ? 0 : Math.round((won ? 600 + 150 * gf + 100 * Math.max(0, st.target - ga) : 60 * gf) * mult);
            const xp = local ? 20 : Math.round((won ? 50 : 10) * mult);
            const result = Nexus.services.progress.recordGame({
                game: 'foosball', mode, won: local ? false : won, score, time, xp,
                extra: { online, local, level: mode, reason, gf, ga, target: st.target, shots: ms.shots || 0, maxShot: Math.round(ms.maxShot || 0),
                    golazos: this.stats.golazos, keeperGoals: this.stats.keeperGoals, maxDeficit: ms.maxDeficit || 0, ownGoals: ms.ownGoals || 0 }
            });
            this.updateSide();
            Nexus.audio.play(local || won ? 'win' : 'lose');
            const foe = online ? ((this.lobby.peer && this.lobby.peer.name) || 'tu rival') : `la CPU (${this.level.label})`;
            const actions = online ? [
                { label: '🔄 Revancha', kind: 'primary', onClick: () => this.later(() => this.lobby.ready(), 50) },
                { label: '🚪 Salir de la sala', kind: 'ghost', onClick: () => this.later(() => { this.lobby.leave(); this.lobby.show(); }, 50) }
            ] : [
                { label: '🔄 Otro partido', kind: 'primary', onClick: () => this.later(() => (local ? this.startLocal() : this.startCpu()), 50) },
                { label: '☰ Menú', kind: 'ghost', onClick: () => this.later(() => this.showHome(), 50) },
                { label: '🏠 Biblioteca', kind: 'ghost', onClick: () => { location.hash = '#/library'; } }
            ];
            const sub = reason === 'forfeit' ? `Tu rival abandonó el partido · ${gf} – ${ga}` : reason === 'resign' ? `Te has rendido · contra ${foe}` : local ? `Amarillo ${st.score[0]} – ${st.score[1]} Azul` : `${gf} – ${ga} contra ${foe}`;
            this.later(() => {
                if (this.destroyed) return;
                const rm = this.resultModal = Nexus.ui.modal.resultModal({
                    emoji: local ? '🏆' : won ? '🏆' : '⚽', kind: local || won ? 'win' : 'lose',
                    title: local ? `¡GANA EL ${st.winner === 0 ? 'ROJO' : 'AZUL'}!` : won ? '¡VICTORIA!' : 'DERROTA',
                    subtitle: sub,
                    stats: [
                        { label: 'Goles', value: `${gf} – ${ga}` }, { label: 'Tiempo', value: formatTime(time) },
                        { label: 'Tiro más fuerte', value: `${Math.round((ms.maxShot || 0) / 17)} km/h` }, local ? { label: 'Chuts', value: String(ms.shots || 0) } : { label: 'Puntuación', value: formatNumber(score) }
                    ],
                    result: local ? null : result, actions
                });
                if (online && rm && rm.closed) rm.closed.then(() => { if (this.resultModal === rm) this.resultModal = null; if (!this.destroyed && this.phase === 'over' && this.lobby.active === false) this.lobby.afterGame(); });
            }, 900);
        }

        // ── Guardado (CPU y 2 jugadores) ────────────────────
        saveKey() { const u = Nexus.services.users.current(); return u ? `run:${u.id}:foosball` : null; }
        save() {
            const k = this.saveKey(); if (!k) return;
            if (this.kind === 'online' || !this.playing || this.st.phase === 'over') { Nexus.storage.remove(k); return; }
            const { rand, events, ...st } = this.st;
            Nexus.storage.set(k, { v: 1, kind: this.kind, level: this.level.id, st, stats: this.stats, startedAt: this.startedAt });
        }
        resumeSaved() {
            const k = this.saveKey(); if (!k) return false;
            const r = Nexus.storage.get(k);
            if (!r || r.v !== 1 || !r.st || !Array.isArray(r.st.bars) || r.st.bars.length !== L.LAYOUT.length || !r.st.ball) return false;
            this.kind = r.kind === 'local' ? 'local' : 'cpu';
            this.level = LEVELS.find(l => l.id === r.level) || this.level;
            this.me = 0;
            this.st = Object.assign(r.st, { rand: L.rng((Math.random() * 2 ** 31) >>> 0), events: [] });
            this.stats = Object.assign(this.newStats(), r.stats || {});
            this.pads = [this.newPad(), this.newPad()];
            this.aiMem = {}; this.aiRand = L.rng((Math.random() * 2 ** 31) >>> 0);
            this.startedAt = Date.now() - Math.min(3600e3, Math.max(0, Date.now() - (r.startedAt || Date.now())));
            this.phase = 'play';
            Nexus.ui.toast('Partido recuperado', { icon: '⚽' });
            this.pause();
            return true;
        }

        // ── Menús ───────────────────────────────────────────
        showHome() {
            if (!this.playing) this.phase = 'menu';
            const playing = this.playing;
            this.overlay.hidden = false;
            const best = Nexus.services.progress.stats('foosball');
            this.overlay.innerHTML = `<div class="ax-panel">
                <div class="fb-logo"><span class="fb-logo-ball" aria-hidden="true"></span> FUTBOLÍN</div>
                <p class="ax-sub">Modelo Tsunami: portero, dos defensas, cinco medios y tres delanteros. Partido a ${goalsSetting()} goles.</p>
                <div class="fb-choices">
                    <button type="button" class="fb-choice" data-do="go-cpu"><span>🤖</span><strong>Contra la máquina</strong><small>4 niveles, de Fácil a Maestro</small></button>
                    <button type="button" class="fb-choice" data-do="local"><span>👥</span><strong>2 jugadores</strong><small>En el mismo teclado o pantalla</small></button>
                    <button type="button" class="fb-choice" data-do="go-online"><span>🌐</span><strong>Online 1 contra 1</strong><small>En tiempo real, con sala o código</small></button>
                </div>
                ${best.played ? `<div class="ax-best">Llevas <b>${best.wins}</b> victorias en ${best.played} partidos</div>` : ''}
                <details class="fb-rules"><summary>Cómo se juega</summary>
                    <ul>
                        <li>Manejas <b>una barra cada vez</b>: la que tienes bajo el ratón o el dedo (con teclado, la que tiene la bola delante, o la que elijas con 1-4). Las demás se quedan quietas donde las dejaste.</li>
                        <li>Mueves la <b>barra entera</b>, como en un futbolín de verdad: se desplaza lo mismo que el ratón o el dedo, con todas sus figuras a la vez, hasta el tope de su recorrido (la zona sombreada).</li>
                        <li><b>Chutar:</b> mantén pulsado para cargar (las figuras van hacia atrás) y suelta para golpear. Un toque rápido es un pase corto.</li>
                        <li>Mover la barra justo al golpear manda la bola cruzada. <b>Levantar</b> (clic derecho, Mayús o ⤴) sube o baja la barra activa y deja pasar la bola por debajo; una barra levantada sigue así aunque pases a otra (chutar con ella la baja).</li>
                        <li>Al chutar, tus barras de delante se apartan solas para no tapar el tiro.</li>
                        <li>Saca quien recibe el gol. La bola que se queda quieta donde nadie llega vuelve al centro.</li>
                        <li>Dos jugadores: <b>amarillo</b> W/S, D chuta, A levanta, 1-4 eligen barra · <b>azul</b> ↑/↓, ← chuta, → levanta, 7-0 eligen barra.</li>
                    </ul></details>
                ${playing ? '<div class="ax-play-row"><button class="btn btn-ghost" data-do="resume" type="button">▶ Volver al partido</button></div>' : ''}
            </div>`;
            this.updateSide();
        }
        showCpu() {
            const ms = Nexus.services.progress.stats('foosball').byMode[this.level.id];
            const rec = ms && ms.played ? `Contra ${esc(this.level.label)}: <b>${ms.wins}</b> victorias en ${ms.played} partidos` : `Aún no has jugado contra el nivel ${esc(this.level.label)}`;
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel">
                <h2 class="ax-big">CONTRA LA MÁQUINA</h2>
                ${Kit.modeCards(LEVELS.map(l => ({ ...l, desc: l.desc + ' (×' + String(l.mult).replace('.', ',') + ')' })), this.level.id)}
                <div class="ax-best">${rec}</div>
                <div class="ax-play-row">
                    <button class="btn btn-ghost" data-do="home" type="button">← Volver</button>
                    <button class="btn btn-primary btn-glow" data-do="start" type="button">▶ Jugar · ${esc(this.level.label)}</button>
                </div>
            </div>`;
        }
        openMenu() {
            if (this.kind === 'online' && this.playing) { Nexus.ui.toast('En un partido online sólo puedes rendirte', { icon: 'ℹ️' }); return; }
            if (this.kind === 'online' && this.lobby.net) { this.lobby.showRoom(); return; }
            if (this.phase === 'play') this.pause();
            this.showHome();
        }
        onOverlay(e) {
            const lv = e.target.closest('[data-mode]');
            if (lv) { this.level = LEVELS.find(l => l.id === lv.dataset.mode) || this.level; Nexus.audio.play('click'); this.showCpu(); return; }
            const b = e.target.closest('[data-do]'); if (!b) return;
            Nexus.audio.play('click');
            const d = b.dataset.do;
            if (d === 'go-cpu') this.showCpu();
            else if (d === 'local') this.startLocal();
            else if (d === 'go-online') { this.save(); this.overlay.hidden = true; this.phase = 'menu'; this.kind = 'online'; this.lobby.show(); this.updateSide(); }
            else if (d === 'home') this.showHome();
            else if (d === 'start') this.startCpu();
            else if (d === 'resume') this.resume();
        }

        // ── Panel lateral ───────────────────────────────────
        toast(msg) {
            const t = this.$('#fb-toast'); if (!t) return;
            t.textContent = msg; t.classList.add('show');
            clearTimeout(this.toastT); this.toastT = this.later(() => t.classList.remove('show'), 2200);
        }
        players() {
            const me = Nexus.games.OnlineLobby.myInfo();
            if (this.kind === 'local') return [{ name: 'Amarillo', avatar: '🟡', color: RED, bot: true }, { name: 'Azul', avatar: '🔵', color: BLUE, bot: true }];
            const foe = this.kind === 'online' ? (this.lobby.peer || { name: 'Rival', avatar: '❔' }) : { name: `CPU · ${this.level.label}`, avatar: '🤖', bot: true };
            const a = Object.assign({}, me, { color: RED, me: true }), b = Object.assign({}, foe, { color: BLUE, me: false });
            return this.me === 0 ? [a, b] : [b, a];
        }
        updateSide() {
            if (this.destroyed) return;
            const st = this.st, pl = this.players(), playing = this.playing;
            const order = this.mirror ? [1, 0] : [0, 1];
            // Marcador: las dos tarjetas (con el fondo de perfil de cada uno) y los goles en medio
            const be = this.$('#fb-board');
            if (!be.querySelector('.fb-score')) be.innerHTML = '<div class="fb-score"><div class="fb-team"></div><span class="fb-goals"></span><div class="fb-team right"></div></div><div class="fb-target"></div>';
            const P = Nexus.games.players, teams = be.querySelectorAll('.fb-team');
            order.forEach((t, i) => {
                const p = pl[t], el = teams[i];
                el.style.setProperty('--c', p.color);
                P.paint(el, p, `<span class="fb-av">${P.av(p, 'md')}</span>
                    <b>${esc(p.name)}${p.me && this.kind !== 'local' ? ' <small>(tú)</small>' : ''}</b>${this.kind === 'online' ? P.tags(p, 'foosball', { level: false, of: false, hideUnranked: true }) : ''}`);
            });
            const goals = `<b>${st.score[order[0]]}</b><i>–</i><b>${st.score[order[1]]}</b>`, ge = be.querySelector('.fb-goals');
            if (ge.innerHTML !== goals) ge.innerHTML = goals;
            const tgt = `Partido a ${st.target} goles`, te = be.querySelector('.fb-target');
            if (te.textContent !== tgt) te.textContent = tgt;
            let s;
            if (this.phase === 'menu') s = 'Elige un modo para empezar';
            else if (this.phase === 'paused') s = '⏸ Partido en pausa';
            else if (this.phase === 'over') s = this.kind === 'local' ? `🏆 Gana el ${st.winner === 0 ? 'amarillo' : 'azul'}` : st.winner === this.me ? '🏆 ¡Has ganado!' : '🏁 Partido terminado';
            else if (st.phase === 'serve') s = st.serveTo === (this.kind === 'local' ? -1 : this.me) ? 'Saque: la bola va a tus medios' : 'Saque…';
            else if (st.phase === 'goal') s = '⚽ ¡Gol!';
            else s = this.kind === 'online' ? '🌐 Partido online' : this.kind === 'local' ? '👥 Amarillo contra azul' : `🤖 Contra la CPU · ${this.level.label}`;
            const se = this.$('#fb-status'); if (se.textContent !== s) se.textContent = s;
            const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
            const help = this.kind === 'local'
                ? '<b>Amarillo:</b> W/S mover · D chutar · A levantar · 1-4 barra<br><b>Azul:</b> ↑/↓ mover · ← chutar · → levantar · 7-0 barra<br><small>En pantalla táctil, cada uno arrastra sobre la barra que quiere mover en su mitad.</small>'
                : coarse ? 'Pon el dedo sobre la <b>barra</b> que quieres mover y arrástralo: se mueve entera, lo mismo que el dedo. Mantén <b>Chutar</b> para cargar y suelta para golpear; <b>⤴</b> levanta o baja esa barra (se queda levantada aunque cambies a otra).'
                : 'Mueves la <b>barra que está bajo el ratón</b>, entera y sin saltos: se desplaza lo mismo que el ratón. Mantén el <b>clic</b> para cargar y suelta para chutar; <b>clic derecho</b> o Mayús levanta o baja esa barra (se queda levantada aunque cambies a otra). Teclado: W/S, 1-4 eligen barra, espacio, P pausa.';
            const hh = `<p>${help}</p>`;
            const he = this.$('#fb-help'); if (he.innerHTML !== hh) he.innerHTML = hh;
            this.$('#fb-touch').classList.toggle('on', playing);
            this.$('#fb-touch2').classList.toggle('on', playing && this.kind === 'local');
            this.$('#fb-resign').disabled = !playing;
            this.$('#fb-resign').textContent = this.kind === 'local' ? '🏳️ Terminar' : '🏳️ Rendirse';
            this.$('#fb-pause').disabled = !playing || this.kind === 'online';
            this.$('#fb-pause').textContent = this.phase === 'paused' ? '▶ Seguir' : '⏸ Pausa';
            this.lastSide = st.score.join('-') + st.phase;
            this.tickSide(true);
        }
        tickSide(force) {
            const st = this.st;
            const key = st.score.join('-') + st.phase;
            if (!force && key !== this.lastSide) { this.updateSide(); return; }
            const set = (id, v) => { const el = this.root.querySelector(`[data-pill="${id}"]`); if (el && el.textContent !== v) el.textContent = v; };
            const me = this.kind === 'local' ? 0 : this.me;
            set('score', `${st.score[me]} – ${st.score[1 - me]}`);
            set('time', formatTime(Math.floor(st.time || 0)));
            set('ping', this.kind === 'online' && this.lobby.rtt != null ? Math.round(this.lobby.rtt) + ' ms' : '–');
            const t = st.teams[me], pw = this.$('#fb-power');
            const w = (t.phase === 'charge' ? Math.round(t.charge * 100) : 0) + '%';
            if (pw.style.width !== w) pw.style.width = w;
        }

        // ── Dibujo ──────────────────────────────────────────
        teamColor(team) {
            if (this.kind === 'local') return team === 0 ? RED : BLUE;
            return team === this.me ? RED : BLUE;
        }
        draw() {
            const ctx = this.ctx, st = this.st;
            ctx.save();
            ctx.clearRect(0, 0, this.cv.lw, this.cv.lh);
            if (this.vertical) { ctx.translate(0, LW); ctx.rotate(-Math.PI / 2); }
            if (this.mirror) { ctx.translate(LW, 0); ctx.scale(-1, 1); }
            this.drawTable(ctx);
            ctx.translate(RL, RL);
            // Recorrido de tu barra activa: hasta dónde puede llegar cada figura (la barra se mueve entera)
            if (this.phase === 'play' && this.myInput && typeof this.myInput.bar === 'number') {
                const ab = st.bars[this.myInput.bar];
                if (ab) {
                    ctx.save(); ctx.fillStyle = 'rgba(30,58,138,.07)'; ctx.strokeStyle = 'rgba(30,58,138,.22)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 6]);
                    for (const base of ab.bases) {
                        const y0 = Math.max(0, base - ab.range - 12), y1 = Math.min(H, base + ab.range + 12);
                        ctx.fillRect(ab.x - 22, y0, 44, y1 - y0); ctx.strokeRect(ab.x - 22, y0, 44, y1 - y0);
                    }
                    ctx.restore();
                }
            }
            // Barras: primero las varillas, luego las figuras, la bola entre medias según la altura
            for (const bar of st.bars) this.drawRod(ctx, bar);
            const b = st.ball, ballVisible = st.phase !== 'goal' || this.flash && this.flash.t < 0.15;
            if (st.phase === 'serve') {
                const k = Math.max(0, Math.min(1, st.timer / 1.1));
                if (this.playing) this.drawBall(ctx, b.x, b.y, 1 + k * 0.6, k);
            } else if (ballVisible) this.drawBall(ctx, b.x, b.y, 1, 0);
            for (const bar of st.bars) this.drawFigures(ctx, bar);
            ctx.restore();
            if (this.flash) this.drawFlash(ctx);
        }
        /** Mesa estilo Tsunami: mueble negro con esquinas cromadas, campo blanco brillante, tiras LED azules y marcadores de bolas. */
        drawTable(ctx) {
            const C = 34;
            // Mueble negro con un filo cromado
            const frame = ctx.createLinearGradient(0, 0, 0, LH);
            frame.addColorStop(0, '#22252c'); frame.addColorStop(0.5, '#0c0d11'); frame.addColorStop(1, '#1a1c22');
            ctx.fillStyle = frame; roundRect(ctx, 0, 0, LW, LH, 24); ctx.fill();
            const chrome = ctx.createLinearGradient(0, 0, LW, LH);
            chrome.addColorStop(0, '#f4f6fa'); chrome.addColorStop(0.3, '#8d939e'); chrome.addColorStop(0.55, '#e9ecf2'); chrome.addColorStop(1, '#6b717c');
            ctx.strokeStyle = chrome; ctx.lineWidth = 3; roundRect(ctx, 2.5, 2.5, LW - 5, LH - 5, 22); ctx.stroke();
            // Esquinas cromadas (como las del Tsunami)
            for (const [x, y, sx, sy] of [[0, 0, 1, 1], [LW, 0, -1, 1], [0, LH, 1, -1], [LW, LH, -1, -1]]) {
                ctx.save(); ctx.translate(x, y); ctx.scale(sx, sy);
                const g = ctx.createLinearGradient(0, 0, 60, 60); g.addColorStop(0, '#fbfcfe'); g.addColorStop(0.5, '#9aa1ad'); g.addColorStop(1, '#dfe3ea');
                ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(10, 4); ctx.lineTo(62, 4); ctx.lineTo(62, 14); ctx.lineTo(14, 14); ctx.lineTo(14, 62); ctx.lineTo(4, 62); ctx.lineTo(4, 10); ctx.quadraticCurveTo(4, 4, 10, 4); ctx.fill();
                ctx.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 4; i++) ctx.fillRect(20 + i * 9, 7, 5, 4);
                ctx.restore();
            }
            this.drawAbacus(ctx);
            ctx.save(); ctx.translate(RL, RL);
            // Porterías: hueco oscuro con luz azul
            for (const side of [0, 1]) {
                const x0 = side ? W : -RL + 8, w = RL - 8;
                ctx.fillStyle = '#04060d'; ctx.fillRect(x0, GY0 - 4, w, GY1 - GY0 + 8);
                const gl = ctx.createLinearGradient(side ? W : 0, 0, side ? W + w : -w, 0);
                gl.addColorStop(0, 'rgba(47,107,255,.65)'); gl.addColorStop(1, 'rgba(47,107,255,0)');
                ctx.fillStyle = gl; ctx.fillRect(x0, GY0 - 4, w, GY1 - GY0 + 8);
            }
            // Tira LED azul alrededor del campo (resplandor)
            const path = () => { ctx.beginPath(); ctx.moveTo(C, 0); ctx.lineTo(W - C, 0); ctx.lineTo(W, C); ctx.lineTo(W, H - C); ctx.lineTo(W - C, H); ctx.lineTo(C, H); ctx.lineTo(0, H - C); ctx.lineTo(0, C); ctx.closePath(); };
            ctx.save(); ctx.shadowColor = 'rgba(47,107,255,.95)'; ctx.shadowBlur = 26; ctx.strokeStyle = '#3b82ff'; ctx.lineWidth = 9; path(); ctx.stroke(); ctx.restore();
            // Campo blanco brillante
            path();
            const g = ctx.createLinearGradient(0, 0, 0, H);
            g.addColorStop(0, '#f3f5fa'); g.addColorStop(0.5, '#e4e8f0'); g.addColorStop(1, '#eef1f6');
            ctx.fillStyle = g; ctx.fill();
            ctx.save(); ctx.clip();
            // Brillo del cristal y bandas laterales azules (los costados iluminados)
            const sheen = ctx.createLinearGradient(0, 0, W, H); sheen.addColorStop(0, 'rgba(255,255,255,.55)'); sheen.addColorStop(0.35, 'rgba(255,255,255,0)'); sheen.addColorStop(0.7, 'rgba(255,255,255,.25)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = sheen; ctx.fillRect(0, 0, W, H);
            for (const y of [0, H - 20]) { const b = ctx.createLinearGradient(0, y, 0, y + 20); b.addColorStop(y ? 0 : 1, 'rgba(37,99,235,0)'); b.addColorStop(y ? 1 : 0, 'rgba(37,99,235,.55)'); ctx.fillStyle = b; ctx.fillRect(0, y, W, 20); }
            // Líneas del campo en gris azulado
            ctx.strokeStyle = 'rgba(70,90,150,.42)'; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
            ctx.beginPath(); ctx.arc(W / 2, H / 2, 70, 0, Math.PI * 2); ctx.stroke();
            ctx.fillStyle = 'rgba(70,90,150,.5)'; ctx.beginPath(); ctx.arc(W / 2, H / 2, 5, 0, Math.PI * 2); ctx.fill();
            for (const s of [0, 1]) {
                const x = s ? W : 0, d = s ? -1 : 1;
                ctx.strokeRect(Math.min(x, x + d * 115), H / 2 - 150, 115, 300);
                ctx.beginPath(); ctx.arc(x + d * 115, H / 2, 46, s ? Math.PI / 2 : -Math.PI / 2, s ? Math.PI * 1.5 : Math.PI / 2, false); ctx.stroke();
                // Área pequeña azul (como la portería iluminada del Tsunami)
                ctx.fillStyle = 'rgba(47,107,255,.10)'; ctx.fillRect(Math.min(x, x + d * 44), H / 2 - 92, 44, 184);
                ctx.strokeStyle = 'rgba(47,107,255,.55)'; ctx.strokeRect(Math.min(x, x + d * 44), H / 2 - 92, 44, 184);
                ctx.strokeStyle = 'rgba(70,90,150,.42)';
            }
            // Marca de la mesa en el campo (texto tenue, como el logo impreso del modelo)
            ctx.save(); ctx.globalAlpha = 0.16; ctx.fillStyle = '#1e3a8a'; ctx.font = '900 26px Outfit, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('NEXUS', W / 2, H / 2 - 112); ctx.fillText('NEXUS', W / 2, H / 2 + 112); ctx.restore();
            ctx.restore();
            // Chaflanes de las esquinas (negros, con filo azul)
            for (const [x0, y0, x1, y1, x2, y2] of [[0, 0, C, 0, 0, C], [W, 0, W - C, 0, W, C], [0, H, C, H, 0, H - C], [W, H, W - C, H, W, H - C]]) {
                ctx.fillStyle = '#0d1017'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.closePath(); ctx.fill();
                ctx.strokeStyle = 'rgba(59,130,255,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
            }
            // Postes cromados
            for (const x of [0, W]) for (const y of [GY0, GY1]) {
                const pg = ctx.createRadialGradient(x - 1.5, y - 1.5, 0.5, x, y, 5); pg.addColorStop(0, '#fff'); pg.addColorStop(1, '#8b919c');
                ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
        }
        /** Marcadores de bolas (ábaco) en las esquinas del mueble: los goles de cada equipo. */
        drawAbacus(ctx) {
            const st = this.st, tgt = Math.max(1, Math.min(10, st.target || 5));
            const draw = (x0, y, team, dir) => {
                const c = this.teamColor(team), n = Math.min(tgt, st.score[team] || 0);
                ctx.strokeStyle = 'rgba(210,216,226,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + dir * (tgt * 13 + 30), y); ctx.stroke();
                for (let i = 0; i < tgt; i++) {
                    // Las bolas marcadas se corren hacia el lado del equipo
                    const on = i < n, bx = x0 + dir * (on ? 10 + i * 13 : 30 + i * 13);
                    const bg = ctx.createRadialGradient(bx - 2, y - 2, 1, bx, y, 6);
                    bg.addColorStop(0, '#fff'); bg.addColorStop(0.45, on ? c : '#c9ced8'); bg.addColorStop(1, on ? shade(c, -0.35) : '#6b7280');
                    ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(bx, y, 5.5, 6, 0, 0, Math.PI * 2); ctx.fill();
                }
            };
            // Cada equipo, en la esquina de su portería
            const mirror = !!this.mirror;
            const yTop = 22, yBot = LH - 22;
            const leftTeam = 0, rightTeam = 1;
            draw(70, yTop, leftTeam, 1); draw(70, yBot, leftTeam, 1);
            draw(LW - 70, yTop, rightTeam, -1); draw(LW - 70, yBot, rightTeam, -1);
            void mirror;
        }
        drawRod(ctx, bar) {
            const x = bar.x, own = bar.team === 0 ? 1 : -1;
            const act = this.phase === 'play' && Array.isArray(this.activeBars) && this.activeBars.includes(bar.i);
            // Sombra y varilla cromada
            ctx.fillStyle = 'rgba(20,30,60,.22)'; ctx.fillRect(x - 1, -RL + 16, 9, H + RL * 2 - 22);
            const g = ctx.createLinearGradient(x - 4.5, 0, x + 4.5, 0);
            g.addColorStop(0, '#7b828e'); g.addColorStop(0.35, '#ffffff'); g.addColorStop(0.6, '#c3c8d1'); g.addColorStop(1, '#5d636e');
            if (act) { ctx.save(); ctx.shadowColor = this.teamColor(bar.team); ctx.shadowBlur = 18; }
            ctx.fillStyle = g; ctx.fillRect(x - 4.5, -RL + 6, 9, H + RL * 2 - 12);
            if (act) ctx.restore();
            // Topes de goma negros junto a las bandas
            ctx.fillStyle = '#15171c';
            for (const y of [-6, H + 6]) { roundRect(ctx, x - 7, y - 6, 14, 12, 4); ctx.fill(); }
            // Empuñadura del color del equipo en su lado de la mesa (las tuyas, abajo)
            const mine = bar.team === (this.kind === 'local' ? 0 : this.me);
            const c = this.teamColor(bar.team), hy = (this.kind === 'local' ? own > 0 : mine) ? H + RL - 32 : -RL + 2;
            const oy = hy + bar.off * 0.2;
            ctx.fillStyle = '#0b0c10'; roundRect(ctx, x - 8, oy, 16, 30, 6); ctx.fill();
            const hg = ctx.createLinearGradient(x - 6, 0, x + 6, 0); hg.addColorStop(0, shade(c, -0.3)); hg.addColorStop(0.45, shade(c, 0.35)); hg.addColorStop(1, shade(c, -0.25));
            ctx.fillStyle = hg; roundRect(ctx, x - 6, oy + 3, 12, 24, 5); ctx.fill();
            if (act) { ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 2.5; roundRect(ctx, x - 9, oy - 1, 18, 32, 7); ctx.stroke(); }
            // Barra levantada: aviso sobre la empuñadura
            if (bar.lock) { ctx.fillStyle = '#ffd43b'; ctx.font = '900 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('⤴', x + 15, oy + 12); }
        }
        drawFigures(ctx, bar) {
            const st = this.st, t = st.teams[bar.team], d = L.dirOf(bar.team), c = this.teamColor(bar.team);
            const th = typeof bar.theta === 'number' ? bar.theta : t.theta, raised = Math.abs(th) >= 1.2, reach = Math.sin(th) * (LEG + 4) * d;
            const lime = c === RED;   // las figuras amarillo flúor brillan un poco
            for (let k = 0; k < bar.bases.length; k++) {
                const y = L.figY(bar, k), x = bar.x;
                ctx.save();
                // Sombra sobre el campo claro
                ctx.fillStyle = 'rgba(30,40,80,.22)'; ctx.beginPath(); ctx.ellipse(x + reach * 0.5 + 4, y + 5, 14 + Math.abs(reach) * 0.5, 16, 0, 0, Math.PI * 2); ctx.fill();
                ctx.globalAlpha = raised ? 0.6 : 0.95;
                // Piernas y pie (plástico translúcido del color del equipo)
                if (Math.abs(reach) > 2) {
                    ctx.fillStyle = shade(c, -0.2);
                    roundRect(ctx, Math.min(x, x + reach) - 1, y - 6, Math.abs(reach) + 2, 12, 5); ctx.fill();
                }
                const fg = ctx.createLinearGradient(x + reach - FOOT_HX, 0, x + reach + FOOT_HX, 0);
                fg.addColorStop(0, shade(c, -0.35)); fg.addColorStop(1, shade(c, -0.1));
                ctx.fillStyle = fg; roundRect(ctx, x + reach - FOOT_HX, y - FOOT_HY, FOOT_HX * 2, FOOT_HY * 2, 5); ctx.fill();
                // Cuerpo: hombros anchos con brazos pegados (vista desde arriba, como las figuras del Tsunami)
                const bw = raised ? 26 : 20, bx = x + reach * 0.15;
                if (lime) { ctx.shadowColor = c; ctx.shadowBlur = 12; }
                const body = ctx.createLinearGradient(bx - bw / 2, y - 20, bx + bw / 2, y + 20);
                body.addColorStop(0, shade(c, 0.45)); body.addColorStop(0.5, c); body.addColorStop(1, shade(c, -0.3));
                ctx.fillStyle = body; roundRect(ctx, bx - bw / 2, y - 20, bw, 40, 9); ctx.fill();
                ctx.shadowBlur = 0;
                // Brazos
                ctx.fillStyle = shade(c, -0.12);
                roundRect(ctx, bx - 3.5, y - 24, 7, 9, 3.5); ctx.fill(); roundRect(ctx, bx - 3.5, y + 15, 7, 9, 3.5); ctx.fill();
                // Línea de la varilla atravesando la figura
                ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(bx - 1.2, y - 20, 2.4, 40);
                // Cabeza (del mismo plástico) con brillo
                const hx = x + reach * 0.22;
                const hg = ctx.createRadialGradient(hx - 3, y - 3, 1, hx, y, 9);
                hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.35, shade(c, 0.35)); hg.addColorStop(1, shade(c, -0.25));
                ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, y, 8.5, 0, Math.PI * 2); ctx.fill();
                ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 1.2; ctx.stroke();
                ctx.restore();
            }
        }
        drawBall(ctx, x, y, scale, fade) {
            const r = R * scale;
            ctx.save(); ctx.globalAlpha = 1 - (fade || 0) * 0.5;
            ctx.fillStyle = 'rgba(30,40,80,.3)'; ctx.beginPath(); ctx.ellipse(x + 3 + (scale - 1) * 14, y + 4 + (scale - 1) * 14, r, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
            // Bola roja de competición
            const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
            g.addColorStop(0, '#ffd2c4'); g.addColorStop(0.35, '#ff4d3d'); g.addColorStop(1, '#a3121f');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        }
        drawFlash(ctx) {
            const f = this.flash, k = f.t / 1.6, a = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
            const w = this.cv.lw, h = this.cv.lh, s = 1 + (1 - Math.min(1, k * 4)) * 0.4;
            ctx.save();
            ctx.globalAlpha = Math.max(0, a) * 0.35; ctx.fillStyle = this.teamColor(f.team); ctx.fillRect(0, 0, w, h);
            ctx.globalAlpha = Math.max(0, a);
            ctx.translate(w / 2, h / 2); ctx.scale(s, s);
            ctx.font = `900 ${Math.round(Math.min(w, h) * 0.14)}px system-ui, sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.strokeText(f.text, 0, 0);
            ctx.fillStyle = '#fff'; ctx.fillText(f.text, 0, 0);
            ctx.restore();
        }

        later(fn, ms) {
            const id = setTimeout(() => { this.timers.delete(id); if (!this.destroyed) fn(); }, ms);
            this.timers.add(id); return id;
        }

        destroy() {
            if (this.playing && this.kind !== 'online') { if (this.phase === 'play') this.phase = 'paused'; this.save(); }
            if (this.kind === 'online' && this.playing) {
                // Salir a mitad de partido online cuenta como derrota
                this.phase = 'over';
                const me = this.me, st = this.st;
                Nexus.services.progress.recordGame({ game: 'foosball', mode: 'online', won: false, score: 0, time: 0, xp: 5,
                    extra: { online: true, reason: 'resign', level: 'online', gf: st.score[me], ga: st.score[1 - me], target: st.target, golazos: 0, keeperGoals: 0, maxDeficit: 0 } });
            }
            this.destroyed = true;
            this.loop.destroy();
            this.cv.destroy();
            window.removeEventListener('pointerup', this.onUp);
            window.removeEventListener('pointercancel', this.onUp);
            window.removeEventListener('blur', this.onBlur);
            document.removeEventListener('keydown', this.onKey);
            document.removeEventListener('keyup', this.onKeyUp);
            if (this.unsubSettings) this.unsubSettings();
            this.timers.forEach(clearTimeout); this.timers.clear();
            if (this.resultModal) this.resultModal.close();
            this.lobby.destroy();
        }
    }

    function roundRect(ctx, x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }
    /** Aclara (k > 0) u oscurece (k < 0) un color #rrggbb. */
    function shade(hex, k) {
        const n = parseInt(hex.slice(1), 16), f = (v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
        return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
    }

    // ── Logros ──────────────────────────────────────────────
    const A = Nexus.services.achievements;
    const ev = (c) => (c.event && c.event.game === 'foosball') ? c.event : null;
    const cpuWin = (c, modes) => { const e = ev(c); return !!e && e.won && !e.extra.online && !e.extra.local && modes.includes(e.mode); };
    const realWin = (c) => { const e = ev(c); return !!e && e.won && !e.extra.local && e.extra.reason !== 'forfeit' ? e : null; };
    A.register([
        { id: 'fb_first', game: 'foosball', name: 'Primer partido ganado', desc: 'Gana un partido a la máquina.', icon: '⚽', rarity: 'common',
            test: (c) => cpuWin(c, ['easy', 'normal', 'hard', 'master']) },
        { id: 'fb_normal', game: 'foosball', name: 'De bar en bar', desc: 'Gana a la máquina en Normal o superior.', icon: '🍺', rarity: 'common',
            test: (c) => cpuWin(c, ['normal', 'hard', 'master']) },
        { id: 'fb_hard', game: 'foosball', name: 'Muñecas de acero', desc: 'Gana a la máquina en Difícil o superior.', icon: '🔥', rarity: 'rare',
            test: (c) => cpuWin(c, ['hard', 'master']) },
        { id: 'fb_master', game: 'foosball', name: 'Rey del futbolín', desc: 'Gana a la máquina en Maestro.', icon: '👑', rarity: 'legendary',
            test: (c) => cpuWin(c, ['master']) },
        { id: 'fb_clean', game: 'foosball', name: 'Portería a cero', desc: 'Gana un partido sin encajar ningún gol.', icon: '🧤', rarity: 'rare',
            test: (c) => { const e = realWin(c); return !!e && e.extra.ga === 0 && e.extra.reason === 'win'; } },
        { id: 'fb_rout', game: 'foosball', name: 'Goleada', desc: 'Gana por 4 goles o más de diferencia.', icon: '🥅', rarity: 'rare',
            test: (c) => { const e = realWin(c); return !!e && e.extra.gf - e.extra.ga >= 4; } },
        { id: 'fb_comeback', game: 'foosball', name: 'Remontada', desc: 'Gana un partido después de ir perdiendo por 2 goles o más.', icon: '🔄', rarity: 'epic',
            test: (c) => { const e = realWin(c); return !!e && e.extra.maxDeficit >= 2; } },
        { id: 'fb_golazo', game: 'foosball', name: 'Golazo', desc: 'Marca un gol con un chut fortísimo.', icon: '🚀', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && !e.extra.local && e.extra.golazos >= 1; } },
        { id: 'fb_keeper', game: 'foosball', name: 'Portero goleador', desc: 'Marca un gol chutando con el portero.', icon: '🦸', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && !e.extra.local && e.extra.keeperGoals >= 1; } },
        { id: 'fb_local', game: 'foosball', name: 'Pique en el bar', desc: 'Juega un partido a dos en el mismo dispositivo.', icon: '👥', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.local && e.extra.reason !== 'resign'; } },
        { id: 'fb_online', game: 'foosball', name: 'Futbolín en red', desc: 'Juega un partido online.', icon: '🌐', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.online; } },
        { id: 'fb_online_win', game: 'foosball', name: 'Campeón del barrio', desc: 'Gana un partido online.', icon: '🏆', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.online && e.won && e.extra.reason === 'win'; } },
        { id: 'fb_online10', game: 'foosball', name: 'Leyenda del futbolín', desc: 'Gana 10 partidos online.', icon: '🥇', rarity: 'epic',
            ...A.counter((c) => ((c.stats('foosball').byMode || {}).online || {}).wins || 0, 10) }
    ]);

    Nexus.games.registry.register({
        id: 'foosball', name: 'Futbolín', emoji: '⚽', accent: ACCENT,
        tagline: 'Modelo Tsunami · Contra la máquina · 2 jugadores · Online',
        description: 'Futbolín español modelo Tsunami (portero, dos defensas, cinco medios y tres delanteros) con física real: carga el chut, golpea, cruza el tiro y levanta las figuras. Contra la IA en 4 niveles, a dos en el mismo dispositivo u online en tiempo real.',
        tags: ['Deportes', 'Multijugador'],
        modes: LEVELS.map(l => ({ id: l.id, label: l.label })).concat([{ id: 'local', label: '2 jugadores' }, { id: 'online', label: 'Online' }]),
        metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }],
        mount: (root) => new FoosballGame(root)
    });
})();
