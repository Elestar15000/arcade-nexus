/* ============================================================
   NEXUS ARCADE · games/volleyball/game.js — Vóley Playa
     · Contra la CPU (Fácil, Normal, Difícil, Maestro)
     · 2 jugadores en el mismo dispositivo
     · Online 1 contra 1 en tiempo real (vestíbulo compartido)
   Los jugadores son los Nexitos de cada uno, con lo que llevan
   puesto (nexito.js); online se manda el conjunto al empezar.
   Controles: ← → o A D para moverse, ↑ W o espacio para saltar; en
   pantalla táctil, ◀ ▶ y ▲. A dos: izquierda A D W, derecha ← → ↑.
   En un móvil se juega en horizontal: en vertical se pide girarlo
   (y el partido contra la CPU o a dos se queda esperando).
   Tres capas: fondo (canvas), Nexitos (SVG) y bola con efectos
   (canvas).
   Online: el anfitrión simula el partido (equipo 0) y manda una foto
   30 veces por segundo. El invitado (equipo 1, que se ve también a
   la izquierda) adelanta esa foto con sus propios mandos aún sin
   confirmar, así su Nexito responde al momento y ve la bola donde
   estará cuando llegue su golpe.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
import { arcade, definePlugin } from '../sdk.js';
import { kit } from '../shared/kit.js';
import { volleyballLogic } from './logic.js';
import { OnlineLobby } from '../shared/online.js';
import { players as playersMod } from '../shared/players.js';
import { Scene, SCENES, drawBall } from './scene.js';
import { NexitoSprite, cleanOutfit, cpuOutfit, randomOutfit } from './nexito.js';
export default (function () {
    'use strict';

    const { esc, formatNumber, formatTime } = Nexus.util;
    const Kit = kit, L = volleyballLogic;
    const { W, H, GROUND, NET_X, NET_TOP, BALL_R, BODY_UP } = L;
    const LW_MAX = 1290;                             // en pantallas muy anchas se ve más playa a los lados
    const ACCENT = '#ffb020', MINE = '#ffc629', FOE = '#ff5d73', P2 = '#35c8ff';
    const NET_HZ = 1 / 30, MAX_LEAD = 0.28, ROT_WAIT = 25;
    const LEVELS = [
        { id: 'easy', emoji: '🌱', label: 'Fácil', desc: 'Llega tarde y nunca remata.', mult: 1 },
        { id: 'normal', emoji: '🎯', label: 'Normal', desc: 'Recibe bien y remata de vez en cuando.', mult: 1.6 },
        { id: 'hard', emoji: '🔥', label: 'Difícil', desc: 'Se prepara el remate y te busca el hueco.', mult: 2.5 },
        { id: 'master', emoji: '💀', label: 'Maestro', desc: 'Lo lee todo y remata siempre que puede.', mult: 4 }
    ];
    const WHY = { smash: '¡Remate!', ace: '¡Saque directo!', touches: 'Más de tres toques', ground: 'A la arena' };
    const pointsSetting = () => { const v = +arcade.settings.get('volleyball.points'); return L.TARGETS.includes(v) ? v : 11; };
    const sceneSetting = () => {
        const v = arcade.settings.get('volleyball.scene');
        if (SCENES[v]) return v;
        const h = new Date().getHours();             // automático: según la hora
        return h >= 21 || h < 6 ? 'night' : h >= 18 ? 'sunset' : 'day';
    };
    const mq = (q) => !!(window.matchMedia && matchMedia(q).matches);
    /** Móvil en vertical: hay que girarlo para jugar. */
    const needsTurn = () => mq('(pointer: coarse) and (orientation: portrait) and (max-width: 767px)');
    const canLock = () => !!(document.documentElement.requestFullscreen && window.screen && screen.orientation && screen.orientation.lock);
    const newPad = () => ({ l: false, r: false, j: false, tap: false });

    class VolleyballGame {
        constructor(root) {
            this.root = root;
            this.destroyed = false;
            this.timers = new Set();
            this.level = LEVELS[1];
            this.kind = 'cpu'; this.phase = 'menu'; this.me = 0;
            this.st = L.newMatch({ target: pointsSetting() });
            this.keys = new Set(); this.taps = new Set();
            this.pads = [newPad(), newPad()];
            this.t = 0; this.fx = []; this.trail = []; this.shake = 0; this.flash = null; this.count = 0;
            this.vis = [{ x: 0, y: 0 }, { x: 0, y: 0 }]; this.visBall = { x: 0, y: 0 };
            this.peerLook = null;
            this.build();
            this.scene = new Scene(L);
            this.back = this.$('#vb-back'); this.bctx = this.back.getContext('2d');
            this.sprites = [new NexitoSprite(this.$('#vb-actors')), new NexitoSprite(this.$('#vb-actors'))];
            this.dress();
            this.cv = Kit.canvas(this.$('#vb-canvas'), this.$('#vb-wrap'), this.$('#vb-stage'), W, H, (api) => this.onResize(api));
            this.ctx = this.cv.ctx;
            this.bind();
            this.lobby = new OnlineLobby({
                game: 'volleyball', el: this.$('#vb-online'), title: 'VÓLEY PLAYA ONLINE',
                roomNote: 'Partido en tiempo real. Cada uno juega con su Nexito y lo que lleva puesto; los dos os veis en el campo de la izquierda.',
                setting: { label: 'Puntos para ganar', choices: L.TARGETS.map((n) => ({ id: String(n), label: `A ${n} puntos` })), value: String(pointsSetting()), storeKey: 'nexus.volleyballPoints' },
                startOptions: () => ({ seed: (Math.random() * 2 ** 31) >>> 0, serve: Math.random() < 0.5 ? 0 : 1 }),
                onStart: (ctx) => this.startOnline(ctx),
                onMessage: (m) => this.onNet(m),
                onLost: (info) => this.onPeerLost(info),
                onExit: () => this.showHome(),
                onStatus: () => this.updateSide()
            });
            this.loop = Kit.loop((dt) => this.update(dt), (dt) => this.draw(dt), () => { if (this.phase === 'play' && this.kind !== 'online') this.pause(); });
            this.checkTurn();
            this.loop.start();
            const code = OnlineLobby.inviteCode('volleyball');
            if (code) { this.kind = 'online'; this.overlay.hidden = true; this.lobby.show(); this.lobby.join(code); }
            else if (!this.resumeSaved()) this.showHome();
            arcade.on('settings:change', () => { if (sceneSetting() !== this.scene.id) this.cv.resize(); this.updateSide(); });
            this.updateSide();
        }

        // ── Plantilla ───────────────────────────────────────
        build() {
            const pad = (i) => `<div class="vb-pad vb-pad-${i}" data-pad="${i}">
                <div class="vb-lr" data-lr="${i}"><span class="vb-key" data-k="l" aria-hidden="true">◀</span><span class="vb-key" data-k="r" aria-hidden="true">▶</span></div>
                <button class="vb-key vb-jump" type="button" data-jump="${i}" aria-label="Saltar">▲</button></div>`;
            this.root.innerHTML = `
            <div class="game ax-game volleyball" style="--ax-accent:${ACCENT}">
                ${Kit.header({ emoji: Nexus.ui.icons.logo('volleyball'), title: 'Vóley Playa', pills: [
                    { id: 'score', icon: '🏐', init: '0 – 0', title: 'Marcador' },
                    { id: 'time', icon: '⏱️', init: '0:00', title: 'Tiempo de partido' },
                    { id: 'ping', icon: '📶', init: '–', title: 'Latencia' }] })}
                <div class="ax-body vb-body">
                    <div class="ax-stage-wrap" id="vb-wrap">
                        <div class="ax-stage overflow-hidden vb-stage" id="vb-stage">
                            <canvas id="vb-back" aria-hidden="true"></canvas>
                            <div class="vb-actors" id="vb-actors" aria-hidden="true"></div>
                            <canvas id="vb-canvas" aria-label="Pista de vóley playa" tabindex="0"></canvas>
                            <div class="vb-hud" id="vb-hud" hidden></div>
                            <button class="vb-round vb-nav" data-nav-open type="button" aria-label="Navegación" title="Navegación">☰</button>
                            <button class="vb-round vb-pause" id="vb-pause-m" type="button" aria-label="Pausa" title="Pausa">⏸</button>
                            <div class="vb-flash" id="vb-flash" role="status" aria-live="polite"></div>
                        </div>
                        <div class="vb-pads" id="vb-pads">${pad(0)}${pad(1)}</div>
                        <div class="ax-overlay overflow-y-auto vb-overlay" id="vb-overlay"></div>
                        <div class="ol-overlay justify-content-center overflow-y-auto" id="vb-online" hidden></div>
                    </div>
                    <aside class="ax-side vb-side">
                        <div class="ax-card" id="vb-board"></div>
                        <div class="ax-card"><div class="vb-status" id="vb-status" role="status">–</div></div>
                        <div class="ax-card vb-help" id="vb-help"></div>
                        <div class="ax-card"><div class="vb-actions">
                            <button class="btn btn-ghost" id="vb-pause" type="button">⏸ Pausa</button>
                            <button class="btn btn-ghost" id="vb-resign" type="button">🏳️ Rendirse</button>
                            <button class="btn btn-ghost" id="vb-menu" type="button">☰ Menú</button>
                        </div></div>
                    </aside>
                </div>
                <div class="vb-turn" id="vb-turn" role="alertdialog" aria-label="Gira el móvil para jugar" hidden>
                    <div class="vb-turn-in">
                        <div class="vb-turn-phone" aria-hidden="true"><i></i><b>🏐</b></div>
                        <h2>Gira el móvil</h2>
                        <p id="vb-turn-text"></p>
                        <button class="btn btn-primary" id="vb-turn-auto" type="button" hidden>⤢ Pantalla completa en horizontal</button>
                        <button class="btn btn-ghost" id="vb-turn-exit" type="button">☰ Volver al menú</button>
                    </div>
                </div>
            </div>`;
            this.$ = (s) => this.root.querySelector(s);
            this.overlay = this.$('#vb-overlay'); this.canvas = this.$('#vb-canvas'); this.game = this.$('.game');
        }

        onResize(api) {
            const wrap = this.$('#vb-wrap');
            // Pantallas más anchas que la pista: se ve más playa a los lados (la pista no cambia)
            const lw = Math.round(Math.max(W, Math.min(LW_MAX, H * (wrap.clientWidth - 8) / Math.max(1, wrap.clientHeight - 8))));
            if (Math.abs(lw - api.lw) > 1) { api.lw = lw; api.resize(); return; }
            this.ox = (api.lw - W) / 2;
            this.back.width = this.canvas.width; this.back.height = this.canvas.height;
            this.bctx.setTransform(api.scale, 0, 0, api.scale, 0, 0);
            this.scene.prepare(sceneSetting(), api.lw, api.lh, api.scale);
            const k = this.$('#vb-stage').clientWidth / api.lw;
            this.$('#vb-stage').style.setProperty('--k', k.toFixed(4));
            this.sprites.forEach((s) => s.resize(k));
        }

        get mirror() { return this.kind === 'online' && this.me === 1; }
        get playing() { return this.phase === 'play' || this.phase === 'paused'; }
        /** x de la pista → x del lienzo (el invitado ve la pista reflejada: siempre juega a la izquierda). */
        sx(x) { return this.ox + (this.mirror ? W - x : x); }

        // ── Nexitos ─────────────────────────────────────────
        dress() {
            const mine = cleanOutfit(arcade.pet().outfit);
            if (this.kind === 'online') { this.looks = this.me === 0 ? [mine, this.peerLook] : [this.peerLook, mine]; }
            else {
                const key = this.kind + this.level.id;
                if (this.rivalKey !== key || !this.rivalLook) { this.rivalKey = key; this.rivalLook = this.kind === 'local' ? randomOutfit(mine) : cpuOutfit(this.level.id, mine); }
                this.looks = [mine, this.rivalLook];
            }
            this.sprites.forEach((s, i) => s.dress(this.looks[i] || {}));
        }
        colorOf(i) { return this.kind === 'local' ? (i === 0 ? MINE : P2) : i === this.me ? MINE : FOE; }

        // ── Girar el móvil ──────────────────────────────────
        checkTurn() {
            const turn = needsTurn(), full = mq('(pointer: coarse) and (orientation: landscape) and (max-height: 560px)');
            this.game.classList.toggle('vb-full', full);
            if (turn !== this.turned) {
                this.turned = turn;
                if (!turn && this.phase === 'play' && this.kind !== 'online') this.count = 3;     // cuenta atrás al volver
                this.keys.clear(); this.pads = [newPad(), newPad()];
            }
            const show = turn && this.phase === 'play';
            const el = this.$('#vb-turn');
            if (el.hidden === show) {
                el.hidden = !show;
                this.$('#vb-turn-text').textContent = this.kind === 'online' ? 'El vóley se juega en horizontal. Tu rival te espera unos segundos en el saque.' : 'El vóley se juega en horizontal. El partido te espera: sigue en cuanto lo gires.';
                this.$('#vb-turn-auto').hidden = !canLock();
                this.$('#vb-turn-exit').textContent = this.kind === 'online' ? '🏳️ Rendirse' : '☰ Volver al menú';
            }
            const hint = this.overlay.querySelector('.vb-turn-hint'); if (hint) hint.hidden = !turn;
        }
        async lockLandscape() {
            try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); this.wentFull = true; await screen.orientation.lock('landscape'); }
            catch (e) { Nexus.ui.toast('Este navegador no deja girarla sola: gira el móvil (y quita el bloqueo de giro)', { icon: '📱' }); }
            this.checkTurn();
        }

        // ── Entrada ─────────────────────────────────────────
        bind() {
            const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); (this.offs = this.offs || []).push(() => el.removeEventListener(ev, fn, o)); };
            this.$('#vb-pause').addEventListener('click', () => this.togglePause());
            this.$('#vb-pause-m').addEventListener('click', () => this.togglePause());
            this.$('.vb-nav').addEventListener('click', () => this.pause());
            this.$('#vb-resign').addEventListener('click', () => this.resign());
            this.$('#vb-menu').addEventListener('click', () => this.openMenu());
            this.$('#vb-turn-auto').addEventListener('click', () => this.lockLandscape());
            this.$('#vb-turn-exit').addEventListener('click', () => { if (this.kind === 'online') this.resign(); else { this.phase = 'paused'; this.save(); this.showHome(); this.checkTurn(); } });
            this.overlay.addEventListener('click', (e) => this.onOverlay(e));
            on(document, 'keydown', (e) => this.key(e, true)); on(document, 'keyup', (e) => this.key(e, false));
            on(window, 'blur', () => { this.keys.clear(); this.pads = [newPad(), newPad()]; });
            on(window, 'resize', () => this.checkTurn()); on(window, 'orientationchange', () => this.later(() => this.checkTurn(), 120));
            this.$('#vb-wrap').addEventListener('contextmenu', (e) => { if (this.playing) e.preventDefault(); });

            // ◀ ▶: un solo mando; se puede pasar de un lado al otro sin levantar el dedo
            this.root.querySelectorAll('[data-lr]').forEach((el) => {
                const i = +el.dataset.lr, keys = el.querySelectorAll('.vb-key');
                const set = (e) => { const rc = el.getBoundingClientRect(), r = e ? e.clientX > rc.left + rc.width / 2 : null; this.pads[i].l = r === false; this.pads[i].r = r === true; keys[0].classList.toggle('on', r === false); keys[1].classList.toggle('on', r === true); };
                let id = null;
                el.addEventListener('pointerdown', (e) => { e.preventDefault(); id = e.pointerId; try { el.setPointerCapture(id); } catch (_) { /* puntero sintético */ } set(e); });
                el.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
                const up = (e) => { if (e.pointerId === id) { id = null; set(null); } };
                for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, up);
            });
            this.root.querySelectorAll('[data-jump]').forEach((el) => {
                const i = +el.dataset.jump;
                el.addEventListener('pointerdown', (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) { /* puntero sintético */ } this.pads[i].j = this.pads[i].tap = true; el.classList.add('on'); });
                const up = () => { this.pads[i].j = false; el.classList.remove('on'); };
                for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, up);
            });
        }
        key(e, down) {
            if (this.destroyed || document.querySelector('.modal-overlay.active')) return;
            if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
            const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
            if (down && !e.repeat && (k === 'p' || k === 'Escape') && this.kind !== 'online' && this.playing) { e.preventDefault(); this.togglePause(); return; }
            if (!['a', 'd', 'w', ' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp'].includes(k)) return;
            if (!down) { this.keys.delete(k); return; }
            if (this.phase !== 'play') return;
            e.preventDefault();
            if (!this.keys.has(k)) this.taps.add(k);         // una pulsación más corta que un fotograma también salta
            this.keys.add(k);
        }
        /** Mando de la persona i (0 = P1, 1 = P2 en local), en coordenadas de la pista. */
        readPad(i) {
            const p = this.pads[i], K = this.keys, T = this.taps, any = (...ks) => ks.some((k) => K.has(k)), local = this.kind === 'local';
            const left = local ? (i === 0 ? ['a'] : ['ArrowLeft']) : ['a', 'ArrowLeft'], right = local ? (i === 0 ? ['d'] : ['ArrowRight']) : ['d', 'ArrowRight'];
            const jump = local ? (i === 0 ? ['w', ' '] : ['ArrowUp']) : ['w', 'ArrowUp', ' '];
            let l = any(...left) || p.l, r = any(...right) || p.r;
            const j = any(...jump) || p.j || p.tap || jump.some((k) => T.has(k));
            p.tap = false; jump.forEach((k) => T.delete(k));
            if (this.mirror) [l, r] = [r, l];
            return { l, r, j };
        }

        // ── Partidas ────────────────────────────────────────
        startCpu() { this.newMatch('cpu', { serve: Math.random() < 0.5 ? 0 : 1, target: pointsSetting() }); }
        startLocal() { this.newMatch('local', { serve: Math.random() < 0.5 ? 0 : 1, target: pointsSetting() }); }
        newMatch(kind, { serve, target, me = 0, seed = (Math.random() * 2 ** 31) >>> 0 }) {
            if (this.resultModal) { this.resultModal.close(); this.resultModal = null; }
            this.kind = kind; this.me = me; this.rivalLook = null;
            this.st = L.newMatch({ target, serve });
            this.resetRun(seed);
            this.startedAt = Date.now();
            this.phase = 'play'; this.overlay.hidden = true;
            this.dress();
            arcade.audio.play('vbWhistle');
            this.save(); this.updateSide(); this.checkTurn();
            this.canvas.focus({ preventScroll: true });
        }
        resetRun(seed) {
            this.aiMem = {}; this.aiRand = L.rng(seed);
            this.keys.clear(); this.taps.clear(); this.pads = [newPad(), newPad()];
            this.fx = []; this.trail = []; this.shake = 0; this.flash = null; this.count = 0; this.mood = null; this.$('#vb-flash').className = 'vb-flash';
            this.remote = { l: false, r: false, j: false, n: null, age: 0, turned: false }; this.rotLeft = ROT_WAIT;
            this.clock = 0; this.hist = []; this.netEv = []; this.netT = this.inT = 0; this.sent = ''; this.hostInp = {}; this.myHitAt = -9;
            for (const v of [...this.vis, this.visBall]) v.x = v.y = 0;
        }
        startOnline({ role, opts }) {
            const target = L.TARGETS.includes(+opts.setting) ? +opts.setting : 11;
            this.newMatch('online', { serve: opts.serve ? 1 : 0, target, me: role === 'host' ? 0 : 1, seed: opts.seed >>> 0 });
            this.lobby.send({ t: 'L', o: this.looks[this.me] });
            Nexus.ui.toast(`Partido a ${target} puntos. Juegas en el campo de la izquierda`, { icon: '🏐' });
        }
        togglePause() { if (this.kind === 'online') { this.resign(); return; } if (this.phase === 'paused') this.resume(); else this.pause(); }
        pause() {
            if (this.phase !== 'play' || this.kind === 'online') return;
            this.phase = 'paused'; this.keys.clear(); this.save();
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                <h2 class="ax-big m-0">PAUSA</h2>
                <p class="ax-sub">${this.st.score[0]} – ${this.st.score[1]} · partido a ${this.st.target} puntos</p>
                <div class="ax-play-row">
                    <button class="btn btn-ghost" data-do="home" type="button">☰ Menú</button>
                    <button class="btn btn-ghost" data-do="resign" type="button">🏳️ ${this.kind === 'local' ? 'Terminar' : 'Rendirse'}</button>
                    <button class="btn btn-primary btn-glow" data-do="resume" type="button">▶ Seguir</button>
                </div></div>`;
            this.updateSide(); this.checkTurn();
        }
        resume() {
            if (this.phase !== 'paused') return;
            this.phase = 'play'; this.overlay.hidden = true; this.keys.clear();
            this.count = this.st.phase === 'live' ? 3 : 0;           // con la bola en el aire, cuenta atrás
            this.updateSide(); this.checkTurn(); this.canvas.focus({ preventScroll: true });
        }

        // ── Bucle ───────────────────────────────────────────
        update(dt) {
            if (this.destroyed) return;
            this.t += dt; this.fxStep(dt);
            if (this.phase !== 'play') return;
            if (this.kind !== 'online') {
                if (this.turned) return;                              // móvil en vertical: el partido espera
                if (this.count > 0) { const a = Math.ceil(this.count); this.count -= dt * 1.4; const b = Math.ceil(this.count); if (a !== b || !this.countShown) { this.countShown = true; this.say(b > 0 ? String(b) : '¡Ya!', 'count'); arcade.audio.play('click'); } if (this.count > 0) return; this.countShown = false; }
            }
            const st = this.st;
            if (this.kind === 'online' && this.me === 1) this.guestUpdate(dt);
            else {
                const inp = [null, null]; let hold = false;
                inp[0] = this.readPad(0);
                if (this.kind === 'cpu') inp[1] = L.ai(st, 1, this.level.id, this.aiMem, dt, this.aiRand);
                else if (this.kind === 'local') inp[1] = this.readPad(1);
                else {
                    const r = this.remote; inp[1] = { l: r.l, r: r.r, j: r.j || r.tap }; r.tap = false; r.age += dt;
                    // Quien tenga el móvil en vertical tiene un rato para girarlo antes del saque
                    if ((this.turned || r.turned) && st.phase === 'serve' && this.rotLeft > 0) { hold = true; this.rotLeft -= dt; }
                }
                this.hostInp = inp[0];
                const evs = L.step(st, dt, inp, { hold });
                this.onEvents(evs);
                if (this.kind === 'online') {
                    for (const e of evs) if (!['point', 'over', 'land'].includes(e.k) && this.netEv.length < 14) this.netEv.push([e.k, e.side ?? -1, Math.round(e.x || 0), Math.round(e.y || 0)]);
                    this.netT += dt; if (this.netT >= NET_HZ) { this.netT = 0; this.sendSnap(); }
                }
                if (st.phase === 'over') this.finish(st.winner === this.me || this.kind === 'local' ? 'win' : 'lose');
            }
            this.tick();
        }
        onEvents(evs) {
            const A = arcade.audio;
            for (const e of evs) {
                const sp = e.side >= 0 ? this.sprites[e.side] : null, x = e.x === undefined ? 0 : this.sx(e.x);
                if (sp && ['jump', 'land', 'hit', 'smash'].includes(e.k)) sp.event(e.k);
                if (e.k === 'jump') { A.play('vbJump'); this.sand(x, GROUND, 5, 60); }
                else if (e.k === 'land') this.sand(x, GROUND, 7, 80);
                else if (e.k === 'hit') { A.play('vbHit', (e.n || 1) * 0.3); this.ring(x, e.y, '#ffffff', 34); if (e.side === 1 && this.me === 1) this.myHitAt = this.clock; }
                else if (e.k === 'smash') { A.play('vbSmash'); this.ring(x, e.y, '#ffb020', 70); this.sparks(x, e.y); if (!Nexus.ui.fx.reduced()) this.shake = 1; if (e.side === 1 && this.me === 1) this.myHitAt = this.clock; }
                else if (e.k === 'net') A.play('vbNet');
                else if (e.k === 'wall') A.play('vbWall');
                else if (e.k === 'toss') A.play('vbToss');
                else if (e.k === 'sand') { A.play('vbSand'); this.sand(x, GROUND, 24, 190); }
                else if (e.k === 'serve') { A.play('vbWhistle'); this.trail = []; this.mood = null; }
                else if (e.k === 'point') {
                    if (this.kind === 'online' && this.me === 0) this.lobby.send({ t: 'G', s: this.st.score.slice(), w: e.side, why: e.why });
                    this.onPoint(e.side, e.why);
                }
            }
        }
        onPoint(side, why) {
            const mine = this.kind === 'local' ? null : side === this.me, st = this.st;
            this.mood = [side === 0 ? 'win' : 'lose', side === 1 ? 'win' : 'lose'];
            const who = mine === null ? (side === 0 ? 'Punto izquierda' : 'Punto derecha') : mine ? '¡Punto!' : 'Punto rival';
            const mp = Math.max(...st.score) >= st.target - 1 && Math.abs(st.score[0] - st.score[1]) >= 1 && !L.isOver(st.score, st.target);
            this.say(why === 'smash' || why === 'ace' ? WHY[why] : who, mine === false ? 'bad' : 'good', mp ? 'Punto de partido' : why === 'smash' || why === 'ace' ? who : WHY[why] || '');
            arcade.audio.play(mine === false ? 'vbLose' : 'vbPoint');
            this.updateSide(); this.save();
        }
        /** Letrero grande en mitad de la pista. */
        say(text, kind = '', sub = '') {
            const el = this.$('#vb-flash');
            el.className = 'vb-flash'; el.innerHTML = `<b>${esc(text)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`;
            void el.offsetWidth; el.className = `vb-flash show ${kind}`;
        }

        // ── Online ──────────────────────────────────────────
        sendSnap() {
            if (!this.lobby.net) return;
            const st = this.st, b = st.ball, r1 = (v) => Math.round(v * 10) / 10, h = this.hostInp || {};
            this.lobby.net.conn.send({ t: 'S', b: [b.x, b.y, b.vx, b.vy, b.spin].map(r1), p: st.p.map((p) => [r1(p.x), r1(p.y), r1(p.vx), r1(p.vy), p.ground ? 1 : 0, p.held ? 1 : 0, Math.max(0, Math.round(p.cool * 100) / 100)]),
                ph: st.phase, tm: Math.round(st.timer * 100) / 100, sv: st.server, s: st.score.slice(), c: [st.touches, st.side, st.rally, st.last === null ? -1 : st.last, st.smash ? 1 : 0],
                i: (h.l ? 1 : 0) | (h.r ? 2 : 0) | (h.j ? 4 : 0), n: this.remote.n, a: Math.round(this.remote.age * 1000), time: r1(st.time), e: this.netEv }, false);
            this.netEv = [];
        }
        guestUpdate(dt) {
            const st = this.st, my = this.readPad(0);
            this.clock += dt;
            this.hist.push({ t: this.clock, dt, i: my }); if (this.hist.length > 90) this.hist.shift();
            this.onEvents(L.step(st, dt, [this.hostInp, my], { remote: true }).filter((e) => e.side === 1 && ['jump', 'land', 'hit', 'smash'].includes(e.k)));
            this.inT += dt;
            const sig = `${my.l ? 1 : 0}${my.r ? 1 : 0}${my.j ? 1 : 0}${this.turned ? 1 : 0}`, changed = sig !== this.sent;
            if (this.lobby.net && (changed || this.inT >= NET_HZ)) {
                this.inT = 0; this.sent = sig;
                this.lobby.net.conn.send({ t: 'I', l: my.l ? 1 : 0, r: my.r ? 1 : 0, j: my.j ? 1 : 0, v: this.turned ? 1 : 0, n: Math.round(this.clock * 1000) }, changed);
            }
        }
        applySnap(m) {
            const nums = (a, n) => Array.isArray(a) && a.length >= n && a.slice(0, n).every(Number.isFinite);
            if (!nums(m.b, 5) || !Array.isArray(m.p) || m.p.length !== 2 || !m.p.every((p) => nums(p, 7)) || !nums(m.c, 5) || !nums(m.s, 2) || !['serve', 'live', 'point', 'over'].includes(m.ph)) return;
            const st = this.st, b = st.ball, old = [...st.p.map((p) => ({ x: p.x, y: p.y })), { x: b.x, y: b.y }], oldPh = st.phase;
            [b.x, b.y, b.vx, b.vy, b.spin] = m.b;
            st.p.forEach((p, i) => { const q = m.p[i]; p.x = q[0]; p.y = q[1]; p.vx = q[2]; p.vy = q[3]; p.ground = !!q[4]; p.held = !!q[5]; p.cool = q[6]; });
            if (m.ph !== 'over') st.phase = m.ph;                       // el final llega por el canal fiable
            st.timer = +m.tm || 0; st.server = m.sv === 1 ? 1 : 0; st.score = [m.s[0], m.s[1]]; st.time = +m.time || st.time;
            st.touches = m.c[0]; st.side = m.c[1] ? 1 : 0; st.rally = m.c[2]; st.last = m.c[3] < 0 ? null : m.c[3]; st.smash = !!m.c[4];
            this.hostInp = { l: !!(m.i & 1), r: !!(m.i & 2), j: !!(m.i & 4) };
            // Adelantar la foto con mis mandos que el anfitrión aún no había recibido al hacerla
            const from = Number.isFinite(m.n) && m.n !== null ? Math.max(m.n / 1000 + (+m.a || 0) / 1000, this.clock - MAX_LEAD) : this.clock;
            for (const h of this.hist) if (h.t > from) L.step(st, h.dt, [this.hostInp, h.i], { remote: true });
            // Las correcciones se reparten en unos fotogramas para que no se vean saltos
            const ease = (v, o, n) => { v.x += o.x - n.x; v.y += o.y - n.y; if (Math.hypot(v.x, v.y) > 170 || oldPh !== st.phase && st.phase === 'serve') v.x = v.y = 0; };
            ease(this.vis[0], old[0], st.p[0]); ease(this.vis[1], old[1], st.p[1]); ease(this.visBall, old[2], b);
            if (oldPh === 'point' && st.phase === 'serve') this.mood = null;
            if (Array.isArray(m.e)) this.onEvents(m.e.filter((x) => Array.isArray(x) && typeof x[0] === 'string').map((x) => ({ k: x[0], side: x[1] === 0 || x[1] === 1 ? x[1] : -1, x: +x[2] || 0, y: +x[3] || 0 }))
                .filter((e) => !['point', 'over'].includes(e.k) && !(e.side === 1 && (e.k === 'jump' || (e.k === 'hit' || e.k === 'smash') && this.clock - this.myHitAt < 0.5))));
        }
        onNet(m) {
            if (this.kind !== 'online' || !m) return;
            if (m.t === 'L') { this.peerLook = cleanOutfit(m.o); this.dress(); return; }
            const live = this.phase === 'play';
            if (m.t === 'I' && this.me === 0) {
                const r = this.remote, n = Number.isFinite(m.n) ? m.n : 0;
                if (r.n !== null && n < r.n) return;                     // llegó tarde: ya hay uno más nuevo
                if (m.j && !r.j) r.tap = true;
                r.l = !!m.l; r.r = !!m.r; r.j = !!m.j; r.turned = !!m.v; r.n = n; r.age = 0;
            } else if (m.t === 'S' && this.me === 1 && live) this.applySnap(m);
            else if (m.t === 'G' && this.me === 1 && live && Array.isArray(m.s)) {
                this.st.score = [+m.s[0] || 0, +m.s[1] || 0]; this.st.phase = 'point';
                this.onPoint(m.w === 1 ? 1 : 0, Object.prototype.hasOwnProperty.call(WHY, m.why) ? m.why : 'ground');
            } else if (m.t === 'E' && this.me === 1 && live && Array.isArray(m.s)) {
                const st = this.st; st.score = [+m.s[0] || 0, +m.s[1] || 0]; st.winner = m.w === 1 ? 1 : 0; st.phase = 'over'; st.bestRally = +m.r || 0;
                if (Array.isArray(m.stats) && m.stats.length === 2 && m.stats.every((x) => x && typeof x === 'object')) st.stats = m.stats;
                this.finish(st.winner === this.me ? 'win' : 'lose');
            } else if (m.t === 'resign' && this.playing) { this.st.winner = this.me; this.st.phase = 'over'; this.finish('forfeit'); }
        }
        onPeerLost({ wasPlaying }) {
            if (wasPlaying && this.kind === 'online' && this.playing) { this.st.winner = this.me; this.st.phase = 'over'; this.finish('forfeit'); }
            this.peerLook = null;
            this.updateSide();
        }

        // ── Fin ─────────────────────────────────────────────
        resign() {
            if (!this.playing) return;
            const local = this.kind === 'local';
            if (this.phase !== 'paused' && this.kind !== 'online') this.pause();
            Nexus.ui.modal.confirm({ title: local ? 'Terminar el partido' : 'Rendirse', icon: '🏳️', danger: !local, confirmLabel: local ? 'Terminar' : 'Rendirme',
                message: local ? 'El partido se termina sin resultado.' : 'El partido contará como derrota.' }).then((ok) => {
                if (!ok || this.destroyed || !this.playing) return;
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
                if (this.me === 0 && reason !== 'forfeit') { this.sendSnap(); this.lobby.send({ t: 'E', s: st.score, w: st.winner, r: st.bestRally, stats: st.stats }); }
                this.lobby.gameOver();
            }
            this.keys.clear(); this.save();
            this.mood = [st.winner === 0 ? 'win' : 'lose', st.winner === 1 ? 'win' : 'lose'];
            const me = local ? 0 : this.me, gf = st.score[me], ga = st.score[1 - me], ms = st.stats[me] || {};
            const won = st.winner === me, num = (v) => Math.max(0, Math.min(9999, Math.round(+v || 0)));
            const time = Math.round((Date.now() - this.startedAt) / 1000);
            const mode = local ? 'local' : online ? 'online' : this.level.id, mult = online ? 2 : local ? 0 : this.level.mult;
            const score = local ? 0 : Math.round((won ? 500 + 60 * Math.max(0, gf - ga) + 25 * Math.min(12, num(ms.smashPoints)) : 25 * gf) * mult);
            const xp = local ? 20 : Math.round((won ? 50 : 10) * mult);
            const result = arcade.finish({
                game: 'volleyball', mode, won: local ? false : won, score, time, xp,
                extra: { online, local, level: mode, reason, gf, ga, target: st.target, smashPoints: num(ms.smashPoints), aces: num(ms.aces), bestRally: num(st.bestRally), maxDeficit: num(ms.maxDeficit) }
            });
            this.updateSide(); this.checkTurn();
            arcade.audio.play(local || won ? 'win' : 'lose');
            const foe = online ? ((this.lobby.peer && this.lobby.peer.name) || 'tu rival') : `la CPU (${this.level.label})`;
            const actions = online ? [
                { label: '🔄 Revancha', kind: 'primary', onClick: () => this.later(() => this.lobby.ready(), 50) },
                { label: '🚪 Salir de la sala', kind: 'ghost', onClick: () => this.later(() => { this.lobby.leave(); this.lobby.show(); }, 50) }
            ] : [
                { label: '🔄 Otro partido', kind: 'primary', onClick: () => this.later(() => (local ? this.startLocal() : this.startCpu()), 50) },
                { label: '☰ Menú', kind: 'ghost', onClick: () => this.later(() => this.showHome(), 50) },
                { label: '🏠 Biblioteca', kind: 'ghost', onClick: () => { location.hash = '#/library'; } }
            ];
            const sub = reason === 'forfeit' ? `Tu rival abandonó el partido · ${gf} – ${ga}` : reason === 'resign' ? `Te has rendido · contra ${foe}` : local ? `Izquierda ${st.score[0]} – ${st.score[1]} Derecha` : `${gf} – ${ga} contra ${foe}`;
            this.later(() => {
                if (this.destroyed) return;
                const rm = this.resultModal = Nexus.ui.modal.resultModal({
                    emoji: local || won ? '🏆' : '🏐', kind: local || won ? 'win' : 'lose',
                    title: local ? `¡GANA LA ${st.winner === 0 ? 'IZQUIERDA' : 'DERECHA'}!` : won ? '¡VICTORIA!' : 'DERROTA', subtitle: sub,
                    stats: [{ label: 'Puntos', value: `${gf} – ${ga}` }, { label: 'Tiempo', value: formatTime(time) }, { label: 'Puntos de remate', value: String(num(ms.smashPoints)) },
                        local ? { label: 'Mejor peloteo', value: `${num(st.bestRally)} toques` } : { label: 'Puntuación', value: formatNumber(score) }],
                    result: local ? null : result, actions
                });
                if (online && rm && rm.closed) rm.closed.then(() => { if (this.resultModal === rm) this.resultModal = null; if (!this.destroyed && this.phase === 'over' && this.lobby.active === false) this.lobby.afterGame(); });
            }, 1100);
        }

        // ── Guardado (CPU y 2 jugadores) ────────────────────
        saveKey() { const u = arcade.player(); return u ? `run:${u.id}:volleyball` : null; }
        save() {
            const k = this.saveKey(); if (!k) return;
            if (this.kind === 'online' || !this.playing || this.st.phase === 'over') { arcade.local.remove(k); return; }
            const { events, ...st } = this.st;
            arcade.local.set(k, { v: 1, kind: this.kind, level: this.level.id, look: this.rivalLook, st });
        }
        resumeSaved() {
            const k = this.saveKey(), r = k && arcade.local.get(k), st = r && r.st;
            if (!r || r.v !== 1 || !st || !Array.isArray(st.p) || st.p.length !== 2 || !st.ball || !Array.isArray(st.score) || !Array.isArray(st.stats)) return false;
            this.kind = r.kind === 'local' ? 'local' : 'cpu'; this.level = LEVELS.find((l) => l.id === r.level) || this.level; this.me = 0;
            this.st = Object.assign(st, { events: [] });
            this.resetRun((Math.random() * 2 ** 31) >>> 0);
            this.startedAt = Date.now() - Math.min(3600, st.time || 0) * 1000;
            if (r.look) { this.rivalLook = cleanOutfit(r.look); this.rivalKey = this.kind + this.level.id; }
            this.dress();
            this.phase = 'play'; Nexus.ui.toast('Partido recuperado', { icon: '🏐' }); this.pause();
            return true;
        }

        // ── Menús ───────────────────────────────────────────
        showHome() {
            if (!this.playing) { this.phase = 'menu'; this.mood = null; }
            const playing = this.playing, best = arcade.stats('volleyball');
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                <div class="vb-logo lh-1 justify-content-center"><span class="vb-logo-nx">${Nexus.ui.nexito.mini({})}</span> VÓLEY PLAYA</div>
                <p class="ax-sub">Juegas con tu Nexito y todo lo que lleva puesto. Partido a ${pointsSetting()} puntos, con 2 de ventaja.</p>
                <p class="vb-turn-hint" ${needsTurn() ? '' : 'hidden'}>📱 Se juega con el móvil en horizontal</p>
                <div class="vb-choices">
                    <button type="button" class="vb-choice" data-do="go-cpu"><span>🤖</span><strong>Contra la máquina</strong><small>4 niveles, de Fácil a Maestro</small></button>
                    <button type="button" class="vb-choice" data-do="local"><span>👥</span><strong>2 jugadores</strong><small>En el mismo teclado o pantalla</small></button>
                    <button type="button" class="vb-choice" data-do="go-online"><span>🌐</span><strong>Online 1 contra 1</strong><small>En tiempo real, con sala o código</small></button>
                </div>
                ${best.played ? `<div class="ax-best">Llevas <b>${best.wins}</b> victorias en ${best.played} partidos</div>` : ''}
                <details class="vb-rules text-start text-body-secondary"><summary>Cómo se juega</summary>
                    <ul>
                        <li><b>Muévete</b> con ← → (o A D) y <b>salta</b> con ↑, W o espacio. En pantalla táctil, con ◀ ▶ y ▲.</li>
                        <li>La bola sale hacia donde la toques: ponte <b>un poco por detrás</b> y saldrá hacia delante; justo debajo y subirá recta.</li>
                        <li><b>Remate:</b> salta y <b>empuja hacia la red</b> con la bola por encima de la cinta. Cuanto más adelantada esté, más picado sale.</li>
                        <li><b>Hasta 3 toques</b> en tu campo antes de pasarla. Con el cuarto, punto para el rival.</li>
                        <li><b>Saque:</b> salta una vez para lanzarla al aire y golpéala al caer (también puedes rematarla).</li>
                        <li>Las mallas de los lados devuelven la bola. Los peloteos largos van cada vez más deprisa.</li>
                        <li>Dos jugadores: <b>izquierda</b> A D y W · <b>derecha</b> ← → y ↑.</li>
                    </ul></details>
                <div class="ax-play-row">
                    <button class="btn btn-ghost vb-only-full" data-nav-open type="button">☰ Navegación</button><a class="btn btn-ghost vb-only-full" href="#/library">🏠 Biblioteca</a>
                    ${playing ? '<button class="btn btn-primary" data-do="resume" type="button">▶ Volver al partido</button>' : ''}
                </div>
            </div>`;
            this.updateSide(); this.checkTurn();
        }
        showCpu() {
            const ms = (arcade.stats('volleyball').byMode || {})[this.level.id];
            const rec = ms && ms.played ? `Contra ${esc(this.level.label)}: <b>${ms.wins}</b> victorias en ${ms.played} partidos` : `Aún no has jugado contra el nivel ${esc(this.level.label)}`;
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                <h2 class="ax-big m-0">CONTRA LA MÁQUINA</h2>
                ${Kit.modeCards(LEVELS.map((l) => ({ ...l, desc: l.desc + ' (×' + String(l.mult).replace('.', ',') + ')' })), this.level.id)}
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
            if (lv) { this.level = LEVELS.find((l) => l.id === lv.dataset.mode) || this.level; arcade.audio.play('click'); this.showCpu(); if (!this.playing) { this.kind = 'cpu'; this.me = 0; this.dress(); } return; }
            const b = e.target.closest('[data-do]'); if (!b) return;
            arcade.audio.play('click');
            const d = b.dataset.do;
            if (d === 'go-cpu') this.showCpu();
            else if (d === 'local') this.startLocal();
            else if (d === 'go-online') { this.phase = 'menu'; this.save(); this.overlay.hidden = true; this.kind = 'online'; this.me = 0; this.lobby.show(); this.updateSide(); this.checkTurn(); }
            else if (d === 'home') this.showHome();
            else if (d === 'start') this.startCpu();
            else if (d === 'resume') this.resume();
            else if (d === 'resign') this.resign();
        }

        // ── Marcador y panel ────────────────────────────────
        players() {
            const pet = arcade.pet().name;
            if (this.kind === 'local') return [{ name: 'Izquierda', avatar: '🟡', bot: true }, { name: 'Derecha', avatar: '🔵', bot: true }];
            const me = Object.assign({}, OnlineLobby.myInfo(), { me: true, pet });
            const foe = this.kind === 'online' ? Object.assign({}, this.lobby.peer || { name: 'Rival', avatar: '❔' }, { me: false }) : { name: `CPU · ${this.level.label}`, avatar: '🤖', bot: true };
            return this.me === 0 ? [me, foe] : [foe, me];
        }
        updateSide() {
            if (this.destroyed || !this.lobby) return;
            const st = this.st, pl = this.players(), playing = this.playing, order = this.mirror ? [1, 0] : [0, 1], P = playersMod, online = this.kind === 'online';
            const be = this.$('#vb-board');
            if (!be.querySelector('.vb-score')) be.innerHTML = '<div class="vb-score"><div class="vb-team"></div><span class="vb-goals"></span><div class="vb-team"></div></div><div class="vb-target"></div>';
            const teams = be.querySelectorAll('.vb-team'), html = (el, h) => { if (el.innerHTML !== h) el.innerHTML = h; };
            order.forEach((t, i) => {
                const p = pl[t], el = teams[i]; el.style.setProperty('--c', this.colorOf(t));
                P.paint(el, p, `<span class="vb-av">${P.av(p, 'md')}</span><b>${esc(p.name)}${p.me ? ' <small>(tú)</small>' : ''}</b>${online ? P.tags(p, 'volleyball', { level: false, of: false, hideUnranked: true }) : ''}`);
            });
            html(be.querySelector('.vb-goals'), `<b>${st.score[order[0]]}</b><i>–</i><b>${st.score[order[1]]}</b>`);
            html(be.querySelector('.vb-target'), `Partido a ${st.target} puntos, con 2 de ventaja`);
            // Marcador sobre la pista
            const hud = this.$('#vb-hud'), show = playing || this.phase === 'over';
            hud.hidden = !show; this.$('#vb-pause-m').hidden = !playing; this.$('#vb-pause-m').textContent = online ? '🏳️' : '⏸';
            this.$('#vb-pause-m').setAttribute('aria-label', online ? 'Rendirse' : 'Pausa');
            const team = (t) => `<span class="vb-h-team" style="--c:${this.colorOf(t)}"><em>${esc(pl[t].name.replace(/^CPU · .*/, 'CPU'))}</em><b>${st.score[t]}</b><span class="vb-h-touch" data-touch="${t}"><i></i><i></i><i></i></span></span>`;
            if (show) html(hud, `${team(order[0])}<span class="vb-h-mid">${esc(online ? 'Online' : this.kind === 'local' ? '2 jugadores' : this.level.label)}<small>a ${st.target}</small></span>${team(order[1])}`);
            let s;
            if (this.phase === 'menu') s = 'Elige un modo para empezar';
            else if (this.phase === 'paused') s = '⏸ Partido en pausa';
            else if (this.phase === 'over') s = this.kind === 'local' ? `🏆 Gana la ${st.winner === 0 ? 'izquierda' : 'derecha'}` : st.winner === this.me ? '🏆 ¡Has ganado!' : '🏁 Partido terminado';
            else if (st.phase === 'serve') s = this.kind === 'local' ? `Saca la ${st.server === 0 ? 'izquierda' : 'derecha'}` : st.server === this.me ? '🏐 Sacas tú: salta para lanzarla' : 'Saca tu rival';
            else s = online ? '🌐 Partido online' : this.kind === 'local' ? '👥 Izquierda contra derecha' : `🤖 Contra la CPU · ${this.level.label}`;
            html(this.$('#vb-status'), esc(s));
            html(this.$('#vb-help'), this.kind === 'local' ? '<p><b>Izquierda:</b> A D para moverse · W salta<br><b>Derecha:</b> ← → para moverse · ↑ salta</p><p>Rematar: salta y empuja hacia la red.</p>'
                : mq('(pointer: coarse)') ? '<p><b>◀ ▶</b> para moverte y <b>▲</b> para saltar. En el aire, empuja <b>hacia la red</b> para rematar.</p>'
                : '<p><b>← →</b> para moverte y <b>↑</b> para saltar (o A D y W). En el aire, empuja <b>hacia la red</b> para rematar.</p><p>Tres toques como mucho.' + (online ? '' : ' <b>P</b> pausa.') + '</p>');
            const pads = this.$('#vb-pads'); pads.classList.toggle('on', playing); pads.classList.toggle('two', this.kind === 'local');
            this.$('#vb-resign').disabled = !playing; this.$('#vb-resign').textContent = this.kind === 'local' ? '🏳️ Terminar' : '🏳️ Rendirse';
            this.$('#vb-pause').disabled = !playing || online; this.$('#vb-pause').textContent = this.phase === 'paused' ? '▶ Seguir' : '⏸ Pausa';
            this.sideKey = st.score.join('-') + st.phase + st.server; this.touchKey = null;
            this.tick();
        }
        tick() {
            const st = this.st;
            if (st.score.join('-') + st.phase + st.server !== this.sideKey) { this.updateSide(); return; }
            const set = (id, v) => { const el = this.root.querySelector(`[data-pill="${id}"]`); if (el && el.textContent !== v) el.textContent = v; };
            const me = this.kind === 'local' ? 0 : this.me;
            set('score', `${st.score[me]} – ${st.score[1 - me]}`); set('time', formatTime(Math.floor(st.time || 0)));
            set('ping', this.kind === 'online' && this.lobby.rtt != null ? Math.round(this.lobby.rtt) + ' ms' : '–');
            const tk = `${st.side}:${st.phase === 'live' ? st.touches : 0}`;
            if (tk !== this.touchKey) { this.touchKey = tk; this.root.querySelectorAll('[data-touch]').forEach((el) => { const n = +el.dataset.touch === st.side && st.phase === 'live' ? st.touches : 0; [...el.children].forEach((d, i) => d.classList.toggle('on', i < n)); el.classList.toggle('full', n >= L.TOUCHES); }); }
        }

        // ── Dibujo ──────────────────────────────────────────
        sand(x, y, n, v) { if (Nexus.ui.fx.reduced()) n = Math.min(n, 4); for (let i = 0; i < n; i++) { const a = -Math.PI * (0.12 + Math.random() * 0.76), q = v * (0.4 + Math.random()); this.fx.push({ k: 'sand', x: x + (Math.random() - 0.5) * 34, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q * 1.25, r: 1.6 + Math.random() * 3, t: 0, life: 0.45 + Math.random() * 0.4 }); } }
        ring(x, y, c, r) { this.fx.push({ k: 'ring', x, y, c, r, t: 0, life: 0.32 }); }
        sparks(x, y) { for (let i = 0; i < 12; i++) { const a = Math.random() * Math.PI * 2, q = 160 + Math.random() * 260; this.fx.push({ k: 'spark', x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q, t: 0, life: 0.25 + Math.random() * 0.2 }); } }
        fxStep(dt) {
            this.shake = Math.max(0, this.shake - dt * 4);
            for (const f of this.fx) { f.t += dt; if (f.vx !== undefined) { f.x += f.vx * dt; f.y += f.vy * dt; if (f.k === 'sand') f.vy += 760 * dt; } }
            this.fx = this.fx.filter((f) => f.t < f.life);
            const k = Math.exp(-dt * 13); for (const v of [...this.vis, this.visBall]) { v.x *= k; v.y *= k; }
        }
        draw(dt = 0.016) {
            const { ctx, bctx, st, cv } = this, still = Nexus.ui.fx.reduced(), m = this.mirror ? -1 : 1;
            const idle = this.phase === 'paused' || this.turned && this.kind !== 'online';
            this.scene.drawBack(bctx, this.t, still);
            const bx = this.sx(st.ball.x + this.visBall.x), by = st.ball.y + this.visBall.y;
            const ps = st.p.map((p, i) => ({ x: this.sx(p.x + this.vis[i].x), y: Math.min(GROUND, p.y + this.vis[i].y) }));
            // Sombras en la arena, con el color de cada uno
            const shadow = (x, y, r, a) => { const h = Math.max(0, Math.min(1, (GROUND - y) / 420)); bctx.fillStyle = `rgba(50,20,50,${a * (1 - h * 0.65)})`; bctx.beginPath(); bctx.ellipse(x + 6, GROUND + 3, r * (1 - h * 0.35), r * 0.2 * (1 - h * 0.35), 0, 0, Math.PI * 2); bctx.fill(); };
            ps.forEach((p, i) => {
                bctx.strokeStyle = this.colorOf(i); bctx.globalAlpha = 0.85; bctx.lineWidth = 3; bctx.beginPath(); bctx.ellipse(p.x, GROUND + 3, 52, 11, 0, 0, Math.PI * 2); bctx.stroke(); bctx.globalAlpha = 1;
                shadow(p.x, p.y, 50, 0.42);
            });
            shadow(bx, by, 29, 0.4);
            if (this.phase === 'play' && st.phase === 'live' && arcade.settings.get('volleyball.guide') !== false) this.drawLanding(bctx);

            this.sprites.forEach((s, i) => { const p = st.p[i]; s.draw(idle ? 0 : dt, ps[i].x, ps[i].y, p.vx * m, p.vy, p.ground, L.dirOf(i) * m, this.mood ? this.mood[i] : '', still); });
            const stage = this.$('#vb-stage'), sh = this.shake > 0 ? `translate(${(Math.sin(this.t * 90) * 4 * this.shake).toFixed(1)}px,${(Math.cos(this.t * 70) * 3 * this.shake).toFixed(1)}px)` : '';
            if (stage.style.transform !== sh) stage.style.transform = sh;

            ctx.clearRect(0, 0, cv.lw, cv.lh);
            const hot = st.phase === 'live' && st.smash;
            // Estela
            if (!idle && this.phase === 'play') { this.trail.push([bx, by, hot]); if (this.trail.length > 13) this.trail.shift(); }
            if (st.phase === 'live') this.trail.forEach(([x, y, h], i) => { const k = i / this.trail.length; ctx.fillStyle = h ? `rgba(255,${120 + k * 100 | 0},40,${k * 0.4})` : `rgba(255,255,255,${k * 0.16})`; ctx.beginPath(); ctx.arc(x, y, BALL_R * (0.25 + 0.7 * k), 0, Math.PI * 2); ctx.fill(); });
            if (this.playing || this.phase === 'over') drawBall(ctx, bx, by, BALL_R, st.ball.a * m, hot ? 1 : 0);
            // Bola por encima de la pantalla: una flecha dice dónde está
            if (by < -BALL_R && this.playing) { const k = Math.min(1, -by / 260); ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(20,20,70,.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bx, 62); ctx.lineTo(bx - 13, 82); ctx.lineTo(bx + 13, 82); ctx.closePath(); ctx.stroke(); ctx.fill(); drawBall(ctx, bx, 100, 13 - k * 4, st.ball.a * m); }
            for (const f of this.fx) {
                const k = f.t / f.life;
                if (f.k === 'sand') { ctx.fillStyle = `rgba(236,200,136,${1 - k})`; ctx.beginPath(); ctx.arc(f.x, Math.min(f.y, GROUND + 14), f.r, 0, Math.PI * 2); ctx.fill(); }
                else if (f.k === 'ring') { ctx.globalAlpha = 1 - k; ctx.strokeStyle = f.c; ctx.lineWidth = 6 * (1 - k) + 1; ctx.beginPath(); ctx.arc(f.x, f.y, 8 + f.r * k, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
                else { ctx.strokeStyle = `rgba(255,214,90,${1 - k})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - f.vx * 0.05, f.y - f.vy * 0.05); ctx.stroke(); }
            }
            // Quién es cada uno mientras se saca
            if (this.phase === 'play' && st.phase === 'serve') ps.forEach((p, i) => { const label = this.kind === 'local' ? (mq('(pointer: coarse)') ? `J${i + 1}` : i === 0 ? 'A D · W' : '← → · ↑') : i === this.me ? 'TÚ' : ''; if (label) this.tag(ctx, p.x, p.y - (st.server === i ? 232 : 172) + Math.sin(this.t * 4) * 3, label, this.colorOf(i)); });
        }
        tag(ctx, x, y, text, c) {
            ctx.font = '800 17px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            const w = ctx.measureText(text).width + 22;
            ctx.fillStyle = 'rgba(14,14,46,.82)'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 14, w, 28, 14); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - 7, y + 13); ctx.lineTo(x + 7, y + 13); ctx.lineTo(x, y + 22); ctx.fill();
            ctx.fillStyle = c; ctx.fillText(text, x, y + 1);
        }
        /** Dónde va a caer la bola. */
        drawLanding(ctx) {
            const f = L.predict(this.st), x = this.sx(f.x), k = Math.max(0.35, 1 - f.t / 2), c = f.side === (this.kind === 'local' ? f.side : this.me) ? '255,255,255' : '255,120,130';
            ctx.strokeStyle = `rgba(${c},${0.35 + 0.5 * k})`; ctx.lineWidth = 3; ctx.setLineDash([9, 7]); ctx.lineDashOffset = -this.t * 26;
            ctx.beginPath(); ctx.ellipse(x, GROUND + 6, 24 + 20 * (1 - k), 6 + 5 * (1 - k), 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        }

        // ── Fin de la instancia ─────────────────────────────
        getSnapshot() { return { game: 'volleyball', kind: this.kind, phase: this.phase, score: this.st.score.slice() }; }
        later(fn, ms) { const t = setTimeout(() => { this.timers.delete(t); if (!this.destroyed) fn(); }, ms); this.timers.add(t); return t; }
        destroy() {
            if (this.kind !== 'online') this.save();
            else if (this.playing) {
                // Salir a mitad de partido online cuenta como derrota
                this.phase = 'over';
                const st = this.st, me = this.me;
                arcade.finish({ game: 'volleyball', mode: 'online', won: false, score: 0, time: 0, xp: 5,
                    extra: { online: true, local: false, reason: 'resign', level: 'online', gf: st.score[me], ga: st.score[1 - me], target: st.target, smashPoints: 0, aces: 0, bestRally: 0, maxDeficit: 0 } });
            }
            this.destroyed = true;
            this.loop.destroy(); this.cv.destroy();
            (this.offs || []).forEach((f) => f());
            this.timers.forEach(clearTimeout); this.timers.clear();
            if (this.resultModal) this.resultModal.close();
            this.sprites.forEach((s) => s.destroy());
            if (this.wentFull) { try { screen.orientation.unlock(); } catch (e) { /* ya estaba libre */ } if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
            this.lobby.destroy();
        }
    }

    return definePlugin({ volleyball: (root) => new VolleyballGame(root) });
})();
