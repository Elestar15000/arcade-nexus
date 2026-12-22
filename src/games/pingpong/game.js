/* ============================================================
   NEXUS ARCADE · games/pingpong/game.js — Ping Pong (tenis de mesa
   en 3D contra la CPU: Fácil, Normal, Difícil y Maestro)
   Se ve desde detrás de tu lado de la mesa. La pala sigue al ratón
   (o al dedo) a la altura a la que va a llegar la bola; el golpe es
   automático al llegar la bola si la pala está en su sitio, y el
   barrido de la pala en ese momento decide la fuerza, el efecto y
   la dirección (la física y las reglas están en logic.js).
   Saque: clic, toque o espacio. Teclado: flechas o WASD mueven la
   pala, P o Esc pausa.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
import { arcade, definePlugin } from '../sdk.js';
import { kit } from '../shared/kit.js';
import { pingpongLogic } from './logic.js';
import { OnlineLobby } from '../shared/online.js';
import { players as playersMod } from '../shared/players.js';
export default (function () {
    'use strict';

    const { esc, formatNumber, formatTime } = Nexus.util;
    const Kit = kit;
    const L = pingpongLogic;
    const { HL, HW, NET_H, NET_OUT, R, FLOOR } = L;
    const ACCENT = '#ff5a4f';
    const LAND = [960, 600], PORT = [600, 860];
    const PAD_R = 0.085;
    const KEY_SPEED = 620;                    // px/s de la pala con el teclado

    const LEVELS = [
        { id: 'easy', emoji: '🌱', label: 'Fácil', desc: 'Pelotea despacio y falla a menudo.', mult: 1 },
        { id: 'normal', emoji: '🎯', label: 'Normal', desc: 'Devuelve casi todo y busca los lados.', mult: 1.6 },
        { id: 'hard', emoji: '🔥', label: 'Difícil', desc: 'Rápido, con efectos y remates.', mult: 2.5 },
        { id: 'master', emoji: '💀', label: 'Maestro', desc: 'Llega a todo y castiga cada bola alta.', mult: 4 }
    ];
    const WHY = { ace: '¡Ace!', winner: '¡Punto!', missed: '¡Punto!', net: 'A la red', out: 'Fuera', own: 'Bota en su campo', serve: 'Falta de saque' };
    const gamesSetting = () => { const v = +arcade.settings.get('pingpong.games'); return [1, 3, 5].includes(v) ? v : 1; };
    const pointsSetting = () => { const v = +arcade.settings.get('pingpong.points'); return [11, 21].includes(v) ? v : 11; };

    class PingPongGame {
        constructor(root) {
            this.root = root;
            this.destroyed = false;
            this.timers = new Set();
            this.level = LEVELS[1];
            this.phase = 'menu';
            this.st = L.newMatch({ seed: 1 });
            this.keys = new Set();
            this.ptr = { x: LAND[0] / 2, y: LAND[1] * 0.78, vx: 0, vy: 0, t: 0, in: false };
            this.pad = { x: 0, z: 0.25, vx: 0, vz: 0, depth: -HL - 0.15 };
            this.aiMem = {}; this.aiPad = { x: 0, z: 0.3 };
            this.fx = []; this.trail = []; this.msg = null; this.shake = 0;
            this.build();
            this.cv = Kit.canvas(this.$('#tm-canvas'), this.$('#tm-wrap'), this.$('#tm-stage'), LAND[0], LAND[1], (api) => this.onResize(api));
            this.ctx = this.cv.ctx;
            this.setCamera();
            this.crowd = this.makeCrowd();
            this.bind();
            this.loop = Kit.loop((dt) => this.update(dt), () => this.draw(), () => { if (this.phase === 'play') this.pause(); });
            this.loop.start();
            if (!this.resumeSaved()) this.showHome();
            this.unsubSettings = arcade.on('settings:change', () => this.updateSide());
            this.updateSide();
        }

        // ── Plantilla ───────────────────────────────────────
        build() {
            this.root.innerHTML = `
            <div class="game ax-game pingpong" style="--ax-accent:${ACCENT}">
                ${Kit.header({ emoji: Nexus.ui.icons.logo('pingpong'), title: 'Ping Pong', pills: [
                    { id: 'score', icon: '🏓', init: '0 – 0', title: 'Puntos' },
                    { id: 'games', icon: '🏆', init: '0 – 0', title: 'Juegos' },
                    { id: 'rally', icon: '🔁', init: '0', title: 'Golpes del punto' }] })}
                <div class="ax-body tm-body">
                    <div class="ax-stage-wrap" id="tm-wrap">
                        <div class="ax-stage overflow-hidden tm-stage" id="tm-stage">
                            <canvas id="tm-canvas" aria-label="Mesa de ping pong" tabindex="0"></canvas>
                            <div class="ax-toast fw-bold text-nowrap overflow-hidden" id="tm-toast" role="status"></div>
                        </div>
                        <div class="ax-overlay overflow-y-auto tm-overlay" id="tm-overlay"></div>
                    </div>
                    <aside class="ax-side tm-side">
                        <div class="ax-card tm-board" id="tm-board"></div>
                        <div class="ax-card"><div class="tm-status fw-bold text-center" id="tm-status" role="status" aria-live="polite">–</div></div>
                        <div class="ax-card tm-help" id="tm-help"></div>
                        <div class="ax-card">
                            <div class="tm-actions">
                                <button class="btn btn-ghost" id="tm-pause" type="button">⏸ Pausa</button>
                                <button class="btn btn-ghost" id="tm-resign" type="button">🏳️ Rendirse</button>
                                <button class="btn btn-ghost" id="tm-menu" type="button">☰ Menú</button>
                            </div>
                        </div>
                    </aside>
                </div>
            </div>`;
            this.$ = (s) => this.root.querySelector(s);
            this.overlay = this.$('#tm-overlay');
            this.canvas = this.$('#tm-canvas');
        }

        onResize(api) {
            // Móvil en vertical: la mesa se ve igual, desde detrás, pero con un encuadre alto
            const wrap = this.$('#tm-wrap'), vertical = wrap.clientHeight > wrap.clientWidth * 1.1;
            if (vertical !== !!this.vertical) {
                this.vertical = vertical;
                [api.lw, api.lh] = vertical ? PORT : LAND;
                this.later(() => { api.resize(); this.setCamera(); this.crowd = this.makeCrowd(); }, 0);
            }
        }

        // ── Cámara (proyección en perspectiva) ──────────────
        setCamera() {
            const W = this.cv.lw, H = this.cv.lh, v = this.vertical;
            const C = v ? [0, -3.9, 1.6] : [0, -3.35, 1.22], T = v ? [0, 0.35, -0.12] : [0, 0.55, -0.08];
            const f = norm([T[0] - C[0], T[1] - C[1], T[2] - C[2]]), r = norm(cross(f, [0, 0, 1])), u = cross(r, f);
            this.cam = { C, f, r, u, W, H, F: 1, cy: H * (v ? 0.52 : 0.5) };
            // Escala: la línea de fondo propia ocupa casi todo el ancho
            const a = this.proj(-HW, -HL, 0), b = this.proj(HW, -HL, 0);
            this.cam.F = (W * (v ? 0.9 : 0.66)) / (b.x - a.x);
        }
        proj(x, y, z) {
            const c = this.cam, d = [x - c.C[0], y - c.C[1], z - c.C[2]];
            const cz = Math.max(0.05, dot(d, c.f)), k = c.F / cz;
            return { x: c.W / 2 + dot(d, c.r) * k, y: c.cy - dot(d, c.u) * k, s: k };
        }
        /** Punto de la pantalla → punto del plano y = py (para colocar la pala bajo el ratón). */
        unproj(sx, sy, py) {
            const c = this.cam, a = (sx - c.W / 2) / c.F, b = -(sy - c.cy) / c.F;
            const dir = [c.r[0] * a + c.u[0] * b + c.f[0], c.r[1] * a + c.u[1] * b + c.f[1], c.r[2] * a + c.u[2] * b + c.f[2]];
            const t = (py - c.C[1]) / (dir[1] || 1e-6);
            return { x: c.C[0] + dir[0] * t, z: c.C[2] + dir[2] * t };
        }

        // ── Entrada ─────────────────────────────────────────
        bind() {
            const cvs = this.canvas;
            cvs.addEventListener('contextmenu', (e) => e.preventDefault());
            cvs.addEventListener('pointerdown', (e) => { this.onPtr(e); this.ptr.in = true; if (this.phase === 'play') { e.preventDefault(); this.canvas.focus({ preventScroll: true }); this.tryServe(); } });
            cvs.addEventListener('pointermove', (e) => this.onPtr(e));
            this.$('#tm-pause').addEventListener('click', () => (this.phase === 'paused' ? this.resume() : this.pause()));
            this.$('#tm-resign').addEventListener('click', () => this.resign());
            this.$('#tm-menu').addEventListener('click', () => this.openMenu());
            this.overlay.addEventListener('click', (e) => this.onOverlay(e));
            this.onKey = (e) => this.key(e, true);
            this.onKeyUp = (e) => this.key(e, false);
            document.addEventListener('keydown', this.onKey);
            document.addEventListener('keyup', this.onKeyUp);
            this.onBlur = () => this.keys.clear();
            window.addEventListener('blur', this.onBlur);
        }
        onPtr(e) {
            const rc = this.canvas.getBoundingClientRect();
            const x = (e.clientX - rc.left) / rc.width * this.cv.lw, y = (e.clientY - rc.top) / rc.height * this.cv.lh;
            // En táctil la pala va un poco por encima del dedo, para verla
            this.ptr.tx = x; this.ptr.ty = y - (e.pointerType === 'touch' ? 46 : 0);
            this.ptr.in = true;
        }
        key(e, down) {
            if (this.destroyed || document.querySelector('.modal-overlay.active')) return;
            if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
            const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
            if (down && (k === 'p' || k === 'Escape') && (this.phase === 'play' || this.phase === 'paused')) { e.preventDefault(); this.phase === 'paused' ? this.resume() : this.pause(); return; }
            if (this.phase !== 'play') return;
            if (down && (k === ' ' || k === 'Enter')) { e.preventDefault(); this.tryServe(); return; }
            if (!['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) return;
            e.preventDefault();
            if (down) this.keys.add(k); else this.keys.delete(k);
        }
        tryServe() {
            const st = this.st;
            if (this.phase !== 'play' || st.phase !== 'serve' || st.server !== 0) return;
            const sp = Math.hypot(this.pad.vx, this.pad.vz);
            L.serve(st, 0, { aim: this.pad.x / (HW * 0.8), power: Math.max(0.3, Math.min(1, 0.3 + sp / 4)), spin: Math.max(-1, Math.min(1, this.pad.vz * 0.4)) });
        }

        // ── Partidas ────────────────────────────────────────
        startCpu() {
            if (this.resultModal) { this.resultModal.close(); this.resultModal = null; }
            const seed = (Math.random() * 2 ** 31) >>> 0;
            this.st = L.newMatch({ seed, points: pointsSetting(), games: gamesSetting(), server: Math.random() < 0.5 ? 0 : 1 });
            this.begin();
            arcade.audio.play('click');
        }
        begin() {
            this.aiMem = {}; this.fx = []; this.trail = []; this.msg = null; this.keys.clear();
            this.startedAt = this.startedAt && this.resumed ? this.startedAt : Date.now();
            this.resumed = false;
            this.phase = 'play';
            this.overlay.hidden = true;
            this.save();
            this.updateSide();
            this.canvas.focus({ preventScroll: true });
            this.toast(this.st.server === 0 ? 'Sacas tú: haz clic para sacar' : 'Saca la CPU');
        }
        pause() {
            if (this.phase !== 'play') return;
            this.phase = 'paused'; this.keys.clear();
            this.save();
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                <h2 class="ax-big m-0">PAUSA</h2>
                <p class="ax-sub">${this.st.score[0]} – ${this.st.score[1]}${this.st.bestOf > 1 ? ` · juegos ${this.st.games[0]} – ${this.st.games[1]}` : ''} · contra la CPU (${esc(this.level.label)})</p>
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
        resign() {
            if (this.phase !== 'play' && this.phase !== 'paused') return;
            if (this.phase === 'play') this.pause();
            Nexus.ui.modal.confirm({ title: 'Rendirse', icon: '🏳️', danger: true, confirmLabel: 'Rendirme', message: 'El partido contará como derrota.' }).then(ok => {
                if (!ok || this.destroyed || (this.phase !== 'paused' && this.phase !== 'play')) return;
                this.st.winner = 1; this.st.phase = 'over';
                this.finish('resign');
            });
        }
        finish(reason) {
            if (this.phase === 'over' || this.phase === 'menu') return;
            this.phase = 'over';
            const st = this.st, won = st.winner === 0 && reason === 'win', s = st.stats[0];
            const time = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
            const pf = st.history.reduce((a, g) => a + g[0], 0) + st.score[0], pa = st.history.reduce((a, g) => a + g[1], 0) + st.score[1];
            const mult = this.level.mult;
            const score = Math.round((won ? 400 + 25 * pf + 150 * st.games[0] : 15 * pf) * mult);
            const xp = Math.round((won ? 45 : 10) * mult);
            this.save();
            const result = arcade.finish({
                game: 'pingpong', mode: this.level.id, won, score, time, xp,
                extra: { reason, level: this.level.id, games: st.games.slice(), history: st.history.slice(), pf, pa, bestOf: st.bestOf, points: st.points,
                    aces: s.aces, smashes: s.smashes, maxRally: s.maxRally, winners: s.winners, errors: s.errors, shutout: !!s.shutout, comeback: !!s.comeback }
            });
            this.updateSide();
            arcade.audio.play(won ? 'win' : 'lose');
            const res = st.history.map(g => `${g[0]}-${g[1]}`).join(' · ') || `${st.score[0]}-${st.score[1]}`;
            this.later(() => {
                if (this.destroyed) return;
                this.resultModal = Nexus.ui.modal.resultModal({
                    emoji: won ? '🏆' : '🏓', kind: won ? 'win' : 'lose', title: won ? '¡VICTORIA!' : 'DERROTA',
                    subtitle: reason === 'resign' ? `Te has rendido · contra la CPU (${this.level.label})` : `${res} contra la CPU (${this.level.label})`,
                    stats: [
                        { label: 'Puntos', value: `${pf} – ${pa}` }, { label: 'Tiempo', value: formatTime(time) },
                        { label: 'Peloteo más largo', value: `${s.maxRally} golpes` }, { label: 'Puntuación', value: formatNumber(score) }
                    ],
                    result, actions: [
                        { label: '🔄 Otro partido', kind: 'primary', onClick: () => this.later(() => this.startCpu(), 50) },
                        { label: '☰ Menú', kind: 'ghost', onClick: () => this.later(() => this.showHome(), 50) },
                        { label: '🏠 Biblioteca', kind: 'ghost', onClick: () => { location.hash = '#/library'; } }
                    ]
                });
            }, 1000);
        }

        // ── Guardado ────────────────────────────────────────
        saveKey() { const u = arcade.player(); return u ? `run:${u.id}:pingpong` : null; }
        save() {
            const k = this.saveKey(); if (!k) return;
            const st = this.st;
            if (!(this.phase === 'play' || this.phase === 'paused') || st.phase === 'over') { arcade.local.remove(k); return; }
            arcade.local.set(k, { v: 1, level: this.level.id, startedAt: this.startedAt,
                st: { points: st.points, bestOf: st.bestOf, score: st.score, games: st.games, history: st.history, firstServer: st.firstServer, stats: st.stats } });
        }
        resumeSaved() {
            const k = this.saveKey(); if (!k) return false;
            const r = arcade.local.get(k);
            if (!r || r.v !== 1 || !r.st || !Array.isArray(r.st.score)) return false;
            this.level = LEVELS.find(l => l.id === r.level) || this.level;
            const st = L.newMatch({ seed: (Math.random() * 2 ** 31) >>> 0, points: r.st.points, games: r.st.bestOf, server: r.st.firstServer });
            Object.assign(st, { score: r.st.score.slice(0, 2), games: r.st.games.slice(0, 2), history: r.st.history || [] });
            if (Array.isArray(r.st.stats)) st.stats = r.st.stats;
            st.server = L.serverFor(st); L.placeServe(st);
            this.st = st;
            this.startedAt = Date.now() - Math.min(3600e3, Math.max(0, Date.now() - (r.startedAt || Date.now())));
            this.resumed = true;
            this.begin();
            Nexus.ui.toast('Partido recuperado', { icon: '🏓' });
            this.pause();
            return true;
        }

        // ── Menús ───────────────────────────────────────────
        showHome() {
            if (this.phase !== 'paused') this.phase = 'menu';
            const best = arcade.stats('pingpong'), playing = this.phase === 'paused';
            const g = gamesSetting(), p = pointsSetting();
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                <div class="tm-logo lh-1 d-flex align-items-center justify-content-center"><span class="tm-logo-pad" aria-hidden="true"></span> PING PONG</div>
                <p class="ax-sub">Tenis de mesa en 3D contra la máquina · ${g > 1 ? `al mejor de ${g} juegos` : '1 juego'} a ${p} puntos</p>
                ${Kit.modeCards(LEVELS.map(l => ({ ...l, desc: l.desc + ' (×' + String(l.mult).replace('.', ',') + ')' })), this.level.id)}
                ${best.played ? `<div class="ax-best">Llevas <b>${best.wins}</b> victorias en ${best.played} partidos</div>` : ''}
                <details class="tm-rules text-start text-body-secondary"><summary>Cómo se juega</summary>
                    <ul>
                        <li>La <b>pala sigue al ratón</b> (o a tu dedo). Ponla donde va a llegar la bola: el golpe sale solo si la bola le llega a la pala.</li>
                        <li>Lo que haces con la pala <b>justo al golpear</b> cuenta: quieta, un toque suave; con un barrido rápido, un golpe fuerte. Hacia arriba la bola lleva <b>liftado</b> (cae antes y corre al botar); hacia abajo, <b>cortado</b>.</li>
                        <li>La <b>dirección</b> la elige dónde golpeas la bola: por su izquierda la mandas a la derecha y al revés.</li>
                        <li>Una bola alta y un barrido fuerte hacia abajo es un <b>remate</b>. Golpear con el borde de la pala o demasiado fuerte desde abajo acaba en la red o fuera.</li>
                        <li>Saca con <b>clic, toque o espacio</b>: la bola bota primero en tu campo. Si roza la red y entra, se repite.</li>
                        <li>Juegos a ${p} puntos con 2 de ventaja; dos saques cada uno (uno a uno al llegar a ${p - 1} iguales).</li>
                    </ul></details>
                <div class="ax-play-row">
                    ${playing ? '<button class="btn btn-ghost" data-do="resume" type="button">▶ Volver al partido</button>' : ''}
                    <button class="btn btn-primary btn-glow" data-do="start" type="button">▶ Jugar · ${esc(this.level.label)}</button>
                </div>
            </div>`;
            this.updateSide();
        }
        openMenu() { if (this.phase === 'play') this.pause(); this.showHome(); }
        onOverlay(e) {
            const lv = e.target.closest('[data-mode]');
            if (lv) { this.level = LEVELS.find(l => l.id === lv.dataset.mode) || this.level; arcade.audio.play('click'); this.showHome(); return; }
            const b = e.target.closest('[data-do]'); if (!b) return;
            arcade.audio.play('click');
            const d = b.dataset.do;
            if (d === 'start') this.startCpu();
            else if (d === 'home') this.showHome();
            else if (d === 'resume') this.resume();
        }

        // ── Panel lateral ───────────────────────────────────
        toast(msg) {
            const t = this.$('#tm-toast'); if (!t) return;
            t.textContent = msg; t.classList.add('show');
            clearTimeout(this.toastT); this.toastT = this.later(() => t.classList.remove('show'), 2200);
        }
        players() {
            const me = OnlineLobby.myInfo();
            return [Object.assign({}, me, { color: ACCENT, me: true }), { name: `CPU · ${this.level.label}`, avatar: '🤖', bot: true, color: '#3b82f6' }];
        }
        updateSide() {
            if (this.destroyed) return;
            const st = this.st, pl = this.players(), P = playersMod;
            const be = this.$('#tm-board');
            if (!be.querySelector('.tm-score')) be.innerHTML = '<div class="tm-score"><div class="tm-team"></div><span class="tm-pts"></span><div class="tm-team right"></div></div><div class="tm-games"></div>';
            be.querySelectorAll('.tm-team').forEach((el, i) => {
                const p = pl[i]; el.style.setProperty('--c', p.color);
                P.paint(el, p, `<span class="tm-av">${P.av(p, 'md')}</span><b>${esc(p.name)}${p.me ? ' <small>(tú)</small>' : ''}</b>`);
            });
            const pts = `<b>${st.score[0]}</b><i>–</i><b>${st.score[1]}</b>`, pe = be.querySelector('.tm-pts');
            if (pe.innerHTML !== pts) pe.innerHTML = pts;
            const gt = st.bestOf > 1 ? `Juegos ${st.games[0]} – ${st.games[1]} · al mejor de ${st.bestOf}${st.history.length ? ' · ' + st.history.map(g => g.join('-')).join(', ') : ''}` : `Juego a ${st.points} puntos`;
            const ge = be.querySelector('.tm-games'); if (ge.textContent !== gt) ge.textContent = gt;
            let s;
            if (this.phase === 'menu') s = 'Elige un nivel para empezar';
            else if (this.phase === 'paused') s = '⏸ Partido en pausa';
            else if (this.phase === 'over') s = st.winner === 0 ? '🏆 ¡Has ganado!' : '🏁 Partido terminado';
            else if (st.phase === 'serve') s = st.server === 0 ? '🏓 Tu saque: clic, toque o espacio' : '🤖 Saca la CPU';
            else s = `🤖 Contra la CPU · ${this.level.label}`;
            const se = this.$('#tm-status'); if (se.textContent !== s) se.textContent = s;
            const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
            const help = coarse
                ? 'Arrastra el dedo: la pala va <b>sobre el dedo</b>. Colócala donde llegará la bola y <b>desliza</b> al golpear para dar fuerza. Toca para sacar.'
                : 'La pala sigue al <b>ratón</b>: ponla donde llegará la bola. <b>Barre</b> al golpear para dar fuerza (arriba = liftado, abajo = cortado o remate). <b>Clic</b> o espacio para sacar · flechas/WASD · P pausa.';
            const hh = `<p>${help}</p>`, he = this.$('#tm-help'); if (he.innerHTML !== hh) he.innerHTML = hh;
            const playing = this.phase === 'play' || this.phase === 'paused';
            this.$('#tm-resign').disabled = !playing;
            this.$('#tm-pause').disabled = !playing;
            this.$('#tm-pause').textContent = this.phase === 'paused' ? '▶ Seguir' : '⏸ Pausa';
            this.sideKey = this.key4();
            this.tickSide();
        }
        key4() { const st = this.st; return st.score.join('-') + st.games.join('-') + st.phase + this.phase; }
        tickSide() {
            const st = this.st;
            if (this.sideKey !== this.key4()) { this.updateSide(); return; }
            const set = (id, v) => { const el = this.root.querySelector(`[data-pill="${id}"]`); if (el && el.textContent !== v) el.textContent = v; };
            set('score', `${st.score[0]} – ${st.score[1]}`);
            set('games', `${st.games[0]} – ${st.games[1]}`);
            set('rally', String(st.phase === 'live' ? st.rally : (st.last ? st.last.rally : 0)));
        }

        // ── Bucle ───────────────────────────────────────────
        update(dt) {
            if (this.destroyed) return;
            this.fx = this.fx.filter(f => (f.t += dt) < f.life);
            if (this.msg) { this.msg.t += dt; if (this.msg.t > 1.4) this.msg = null; }
            this.shake = Math.max(0, this.shake - dt * 3);
            if (this.phase !== 'play') return;
            const st = this.st;
            this.movePad(dt);
            // La bola en tu mano al sacar
            if (st.phase === 'serve' && st.server === 0) {
                st.ball.x = Math.max(-HW + 0.12, Math.min(HW - 0.12, this.pad.x + 0.06));
                st.ball.z = 0.2 + Math.sin(performance.now() / 260) * 0.05;
            }
            const ai = L.ai(st, 1, this.level.id, this.aiMem, dt, { x: this.pad.x });
            this.aiPad = { x: ai.x, z: ai.z };
            L.step(st, dt, { 0: { pad: { x: this.pad.x, z: this.pad.z, vx: this.pad.vx, vz: this.pad.vz } }, 1: { hit: ai.hit } });
            const b = st.ball;
            this.trail.push({ x: b.x, y: b.y, z: b.z }); if (this.trail.length > 9) this.trail.shift();
            this.events();
            if (st.phase === 'over' && this.phase === 'play') this.finish('win');
            this.tickSide();
        }
        movePad(dt) {
            const p = this.ptr, k = this.keys;
            if (k.size) {
                const ax = (k.has('d') || k.has('ArrowRight') ? 1 : 0) - (k.has('a') || k.has('ArrowLeft') ? 1 : 0);
                const ay = (k.has('s') || k.has('ArrowDown') ? 1 : 0) - (k.has('w') || k.has('ArrowUp') ? 1 : 0);
                p.tx = Math.max(0, Math.min(this.cv.lw, (p.tx ?? p.x) + ax * KEY_SPEED * dt));
                p.ty = Math.max(0, Math.min(this.cv.lh, (p.ty ?? p.y) + ay * KEY_SPEED * dt));
            }
            const ox = p.x, oy = p.y;
            if (p.tx !== undefined) { p.x = p.tx; p.y = p.ty; }
            // Velocidad del puntero (px/s), suavizada
            const a = Math.min(1, dt * 14);
            p.vx += ((p.x - ox) / Math.max(dt, 1e-3) - p.vx) * a; p.vy += ((p.y - oy) / Math.max(dt, 1e-3) - p.vy) * a;
            // Profundidad de la pala: donde vas a golpear (la bola que viene) o tu línea de fondo
            const st = this.st, key = st.rally + ':' + st.bounces.join('') + st.phase + (st.serving ? 's' : '');
            if (this.predKey !== key) { this.predKey = key; this.pred = st.phase === 'live' && st.hitter === 1 ? L.predictContact(st, 0) : null; }
            const target = this.pred ? this.pred.y : -HL - 0.15;
            this.pad.depth += (target - this.pad.depth) * Math.min(1, dt * 8);
            const w = this.unproj(p.x, p.y, this.pad.depth), s = this.proj(w.x, this.pad.depth, w.z).s;
            this.pad.x = Math.max(-HW - 0.7, Math.min(HW + 0.7, w.x));
            this.pad.z = Math.max(-0.1, Math.min(1.2, w.z));
            this.pad.vx = p.vx / s; this.pad.vz = -p.vy / s;
        }
        events() {
            const st = this.st, A = arcade.audio;
            for (const e of st.events) {
                if (e.t === 'hit') {
                    A.play('ppHit', e.power); this.spark(e.x, e.y, e.z, e.smash ? '#fde047' : '#ffffff', e.smash ? 16 : 8);
                    if (e.smash) { this.shake = 1; this.flashMsg(e.p === 0 ? '¡Remate!' : 'Remate de la CPU', e.p === 0 ? '#fde047' : '#93c5fd'); }
                } else if (e.t === 'bounce') { A.play('ppBounce'); this.fx.push({ k: 'ring', x: e.x, y: e.y, t: 0, life: 0.45 }); }
                else if (e.t === 'net' || e.t === 'netcord') A.play('ppNet');
                else if (e.t === 'serve') A.play('ppBounce');
                else if (e.t === 'let') { this.toast('Let: el saque tocó la red. Se repite'); }
                else if (e.t === 'point') {
                    A.play(e.w === 0 ? 'ppPoint' : 'pongMiss');
                    this.flashMsg(e.w === 0 ? WHY[e.why] || '¡Punto!' : `Punto CPU · ${WHY[e.why] && e.why !== 'winner' && e.why !== 'missed' ? WHY[e.why].toLowerCase() : 'no llegas'}`, e.w === 0 ? '#4ade80' : '#f87171');
                    this.save();
                } else if (e.t === 'game' && st.bestOf > 1 && st.phase !== 'over') {
                    this.toast(`${e.w === 0 ? 'Ganas' : 'Pierdes'} el juego ${e.score[0]}-${e.score[1]}`);
                }
            }
            st.events.length = 0;
            if (st.phase === 'serve' && this.lastServer !== st.server + ':' + st.score.join('')) {
                this.lastServer = st.server + ':' + st.score.join('');
                if (st.server === 0) this.toast('Tu saque');
            }
        }
        flashMsg(text, color) { this.msg = { text, color, t: 0 }; }
        spark(x, y, z, color, n) {
            for (let i = 0; i < n; i++) {
                const a = Math.random() * Math.PI * 2, v = 0.5 + Math.random() * 1.6;
                this.fx.push({ k: 'spark', x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, t: 0, life: 0.35 + Math.random() * 0.25, color });
            }
        }
        later(fn, ms) {
            const id = setTimeout(() => { this.timers.delete(id); if (!this.destroyed) fn(); }, ms);
            this.timers.add(id); return id;
        }

        // ── Dibujo ──────────────────────────────────────────
        makeCrowd() {
            const out = [], r = L.rng(42);
            for (let i = 0; i < 260; i++) out.push({ x: r() * 9 - 4.5, z: 0.3 + r() * 1.9, h: r() * 360, k: r() });
            return out;
        }
        draw() {
            const ctx = this.ctx, W = this.cv.lw, H = this.cv.lh;
            ctx.save();
            ctx.clearRect(0, 0, W, H);
            if (this.shake > 0) ctx.translate((Math.random() - 0.5) * 8 * this.shake, (Math.random() - 0.5) * 8 * this.shake);
            this.drawArena(ctx, W, H);
            const st = this.st, b = st.ball;
            this.drawCpu(ctx);
            this.drawTable(ctx);
            const ballFar = b.y > 0;
            if (ballFar) this.drawBall(ctx);
            this.drawNet(ctx);
            if (!ballFar) this.drawBall(ctx);
            this.drawFx(ctx);
            if (this.phase === 'play' || this.phase === 'paused' || this.phase === 'over') this.drawPad(ctx);
            this.drawHud(ctx, W, H);
            ctx.restore();
        }
        poly(ctx, pts) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); }
        drawArena(ctx, W, H) {
            const P = (x, y, z) => this.proj(x, y, z);
            const hz = P(0, 6, FLOOR + 2.4).y, fl = P(0, 6, FLOOR).y;
            // Fondo: pabellón oscuro con focos
            let g = ctx.createLinearGradient(0, 0, 0, H);
            g.addColorStop(0, '#0b0a24'); g.addColorStop(0.45, '#1b1446'); g.addColorStop(1, '#0d1030');
            ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
            for (const [x, c] of [[0.2, 'rgba(255,90,79,.18)'], [0.8, 'rgba(59,130,246,.2)'], [0.5, 'rgba(255,255,255,.12)']]) {
                const rg = ctx.createRadialGradient(W * x, 0, 0, W * x, 0, H * 0.75);
                rg.addColorStop(0, c); rg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
            }
            // Gradas con público
            ctx.fillStyle = '#151236'; ctx.fillRect(0, hz - 6, W, fl - hz + 6);
            for (const c of this.crowd) {
                const p = P(c.x, 6.3, FLOOR + 0.9 + c.z * 0.9); if (p.y > fl - 4) continue;
                ctx.fillStyle = `hsla(${c.h},55%,${30 + c.k * 25}%,.85)`;
                const r = Math.max(2, 0.12 * p.s);
                ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
                ctx.fillRect(p.x - r * 1.1, p.y + r * 0.8, r * 2.2, r * 1.8);
            }
            // Vallas publicitarias
            const a = P(-6, 5.2, FLOOR), bb = P(6, 5.2, FLOOR), top = P(0, 5.2, FLOOR + 0.55).y;
            g = ctx.createLinearGradient(0, top, 0, a.y); g.addColorStop(0, '#2a1f6e'); g.addColorStop(1, '#120d3a');
            ctx.fillStyle = g; ctx.fillRect(a.x, top, bb.x - a.x, a.y - top);
            ctx.fillStyle = 'rgba(255,212,59,.9)'; ctx.font = `800 ${Math.max(10, (a.y - top) * 0.55)}px Outfit, sans-serif`; ctx.textBaseline = 'middle';
            const label = 'NEXUS ARCADE  ◆  PING PONG  ◆  ', tw = ctx.measureText(label).width, off = (performance.now() / 40) % tw;
            ctx.save(); ctx.beginPath(); ctx.rect(a.x, top, bb.x - a.x, a.y - top); ctx.clip();
            for (let x = a.x - off; x < bb.x; x += tw) ctx.fillText(label, x, (top + a.y) / 2);
            ctx.restore();
            // Suelo de la pista
            const f1 = P(-5, 5.2, FLOOR), f2 = P(5, 5.2, FLOOR), f3 = P(5, -3.4, FLOOR), f4 = P(-5, -3.4, FLOOR);
            g = ctx.createLinearGradient(0, f1.y, 0, H); g.addColorStop(0, '#7a2b3e'); g.addColorStop(1, '#b23a48');
            this.poly(ctx, [f1, f2, f3, f4]); ctx.fillStyle = g; ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
            this.poly(ctx, [P(-3.2, 4.2, FLOOR), P(3.2, 4.2, FLOOR), P(3.2, -2.9, FLOOR), P(-3.2, -2.9, FLOOR)]); ctx.stroke();
            // Brillo de los focos en el suelo
            const sp = P(0, 0, FLOOR), rg = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, W * 0.55);
            rg.addColorStop(0, 'rgba(255,255,255,.14)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
        }
        drawTable(ctx) {
            const P = (x, y, z) => this.proj(x, y, z), T = -0.03;
            // Patas y estructura
            ctx.fillStyle = '#1f2433';
            for (const [x, y] of [[-HW + 0.18, -HL + 0.3], [HW - 0.18, -HL + 0.3], [-HW + 0.18, HL - 0.3], [HW - 0.18, HL - 0.3]]) {
                const a = P(x - 0.03, y, T), b = P(x + 0.03, y, FLOOR);
                ctx.fillRect(a.x, a.y, Math.max(2, b.x - a.x), b.y - a.y);
            }
            const sh = [P(-HW - 0.1, -HL - 0.1, FLOOR), P(HW + 0.1, -HL - 0.1, FLOOR), P(HW + 0.1, HL + 0.1, FLOOR), P(-HW - 0.1, HL + 0.1, FLOOR)];
            this.poly(ctx, sh); ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fill();
            // Canto de la mesa (frente y laterales)
            const c = (x, y, z) => P(x, y, z);
            ctx.fillStyle = '#0e2a57';
            this.poly(ctx, [c(-HW, -HL, 0), c(HW, -HL, 0), c(HW, -HL, T), c(-HW, -HL, T)]); ctx.fill();
            ctx.fillStyle = '#123569';
            this.poly(ctx, [c(-HW, -HL, 0), c(-HW, HL, 0), c(-HW, HL, T), c(-HW, -HL, T)]); ctx.fill();
            this.poly(ctx, [c(HW, -HL, 0), c(HW, HL, 0), c(HW, HL, T), c(HW, -HL, T)]); ctx.fill();
            // Tablero
            const n = c(0, -HL, 0), f = c(0, HL, 0), g = ctx.createLinearGradient(0, f.y, 0, n.y);
            g.addColorStop(0, '#1b4f9c'); g.addColorStop(1, '#2366c4');
            this.poly(ctx, [c(-HW, -HL, 0), c(HW, -HL, 0), c(HW, HL, 0), c(-HW, HL, 0)]); ctx.fillStyle = g; ctx.fill();
            // Reflejo de los focos
            const lg = ctx.createLinearGradient(c(-HW, 0, 0).x, 0, c(HW, 0, 0).x, 0);
            lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.45, 'rgba(255,255,255,.09)'); lg.addColorStop(0.55, 'rgba(255,255,255,.09)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = lg; ctx.fill();
            // Líneas blancas
            ctx.fillStyle = '#f8fafc';
            const band = (x0, y0, x1, y1) => { this.poly(ctx, [c(x0, y0, 0), c(x1, y0, 0), c(x1, y1, 0), c(x0, y1, 0)]); ctx.fill(); };
            const lw = 0.02;
            band(-HW, -HL, HW, -HL + lw); band(-HW, HL - lw, HW, HL);
            band(-HW, -HL, -HW + lw, HL); band(HW - lw, -HL, HW, HL);
            band(-0.0015, -HL, 0.0015, HL);
        }
        drawNet(ctx) {
            const P = (x, y, z) => this.proj(x, y, z), X = HW + NET_OUT;
            // Postes
            ctx.fillStyle = '#9ca3af';
            for (const s of [-1, 1]) { const a = P(s * X - 0.02, 0, NET_H + 0.01), b = P(s * X + 0.02, 0, -0.04); ctx.fillRect(a.x, a.y, Math.max(2, b.x - a.x), b.y - a.y); }
            // Malla
            this.poly(ctx, [P(-X, 0, NET_H), P(X, 0, NET_H), P(X, 0, 0), P(-X, 0, 0)]);
            ctx.fillStyle = 'rgba(15,23,42,.42)'; ctx.fill();
            ctx.strokeStyle = 'rgba(226,232,240,.22)'; ctx.lineWidth = 1;
            ctx.beginPath();
            for (let x = -X; x <= X; x += 0.05) { const a = P(x, 0, NET_H), b = P(x, 0, 0); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
            for (let z = 0.03; z < NET_H; z += 0.03) { const a = P(-X, 0, z), b = P(X, 0, z); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
            ctx.stroke();
            ctx.fillStyle = '#f8fafc';
            this.poly(ctx, [P(-X, 0, NET_H + 0.006), P(X, 0, NET_H + 0.006), P(X, 0, NET_H - 0.012), P(-X, 0, NET_H - 0.012)]); ctx.fill();
        }
        drawBall(ctx) {
            const b = this.st.ball;
            if (this.phase === 'menu') return;
            const over = Math.abs(b.x) <= HW && Math.abs(b.y) <= HL && b.z >= -0.01;
            if (!over && b.z < 0 && Math.abs(b.x) <= HW && Math.abs(b.y) <= HL) return;   // bajo la mesa
            // Sombra
            const sz = over ? 0.001 : FLOOR, sp = this.proj(b.x, b.y, sz), hgt = Math.max(0, b.z - sz);
            ctx.fillStyle = `rgba(0,0,0,${Math.max(0.08, 0.42 - hgt * 0.35)})`;
            ctx.beginPath(); ctx.ellipse(sp.x, sp.y, Math.max(2, R * sp.s * (1.2 + hgt)), Math.max(1, R * sp.s * 0.45 * (1 + hgt)), 0, 0, Math.PI * 2); ctx.fill();
            // Estela
            this.trail.forEach((t, i) => {
                const p = this.proj(t.x, t.y, t.z), k = i / this.trail.length;
                ctx.fillStyle = `rgba(255,214,170,${k * 0.25})`;
                ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.5, R * p.s * k), 0, Math.PI * 2); ctx.fill();
            });
            const p = this.proj(b.x, b.y, b.z), r = Math.max(2.5, R * p.s);
            const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
            g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#ffe3c2'); g.addColorStop(1, '#f59e0b');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        }
        drawPaddle(ctx, x, y, z, color, alpha, mirror) {
            const p = this.proj(x, y, z), r = PAD_R * p.s;
            ctx.save(); ctx.globalAlpha = alpha;
            // Mango
            const hx = mirror ? -1 : 1;
            ctx.strokeStyle = '#a16207'; ctx.lineCap = 'round'; ctx.lineWidth = r * 0.42;
            ctx.beginPath(); ctx.moveTo(p.x + hx * r * 0.55, p.y + r * 0.6); ctx.lineTo(p.x + hx * r * 1.05, p.y + r * 1.45); ctx.stroke();
            // Pala: canto de madera y goma
            ctx.fillStyle = '#d6a65a'; ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 1.06, r * 1.12, 0, 0, Math.PI * 2); ctx.fill();
            const g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
            g.addColorStop(0, shade(color, 0.35)); g.addColorStop(1, color);
            ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 1.06, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
            return p;
        }
        drawPad(ctx) {
            const st = this.st, d = this.pad.depth;
            const near = st.phase === 'live' && st.hitter === 1 && this.pred;
            const p = this.drawPaddle(ctx, this.pad.x, d, this.pad.z, '#e11d48', 0.88, false);
            // Guía: dónde va a llegar la bola (sólo en Fácil y Normal)
            if (near && (this.level.id === 'easy' || this.level.id === 'normal')) {
                const q = this.proj(this.pred.x, this.pred.y, this.pred.z);
                ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.setLineDash([4, 5]); ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.arc(q.x, q.y, L.REACH * q.s * 0.55, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
            }
            if (st.phase === 'serve' && st.server === 0) {
                ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '700 15px Inter, sans-serif'; ctx.textAlign = 'center';
                ctx.fillText('Clic para sacar', p.x, p.y - PAD_R * p.s - 16); ctx.textAlign = 'start';
            }
        }
        drawCpu(ctx) {
            const P = (x, y, z) => this.proj(x, y, z), pad = this.aiPad;
            const bx = Math.max(-1.2, Math.min(1.2, pad.x * 0.75)), y = HL + 0.75;
            // Cuerpo: robot de la CPU con camiseta azul
            const hip = P(bx, y, FLOOR + 0.82), sh = P(bx, y, 0.42), head = P(bx, y, 0.62);
            const w = 0.22 * sh.s;
            ctx.fillStyle = '#111827';
            ctx.fillRect(hip.x - w * 0.55, hip.y, w * 0.4, P(bx, y, FLOOR).y - hip.y); ctx.fillRect(hip.x + w * 0.15, hip.y, w * 0.4, P(bx, y, FLOOR).y - hip.y);
            const g = ctx.createLinearGradient(sh.x - w, 0, sh.x + w, 0); g.addColorStop(0, '#1d4ed8'); g.addColorStop(1, '#60a5fa');
            ctx.fillStyle = g; roundRect(ctx, sh.x - w, sh.y, w * 2, hip.y - sh.y, w * 0.4); ctx.fill();
            ctx.fillStyle = '#e5e7eb'; ctx.beginPath(); ctx.arc(head.x, head.y, 0.11 * head.s, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#22d3ee'; roundRect(ctx, head.x - 0.07 * head.s, head.y - 0.025 * head.s, 0.14 * head.s, 0.045 * head.s, 0.02 * head.s); ctx.fill();
            // Brazo hasta la pala
            const pp = P(pad.x, HL + 0.12, pad.z), side = pad.x >= bx ? 1 : -1;
            ctx.strokeStyle = '#1d4ed8'; ctx.lineWidth = 0.06 * sh.s; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(sh.x + side * w * 0.85, sh.y + w * 0.3); ctx.lineTo(pp.x, pp.y); ctx.stroke();
            this.drawPaddle(ctx, pad.x, HL + 0.12, pad.z, '#111827', 1, true);
        }
        drawFx(ctx) {
            for (const f of this.fx) {
                const k = f.t / f.life;
                if (f.k === 'ring') {
                    const p = this.proj(f.x, f.y, 0.002);
                    ctx.strokeStyle = `rgba(255,255,255,${0.6 * (1 - k)})`; ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.ellipse(p.x, p.y, (0.02 + k * 0.08) * p.s, (0.008 + k * 0.03) * p.s, 0, 0, Math.PI * 2); ctx.stroke();
                } else {
                    const p = this.proj(f.x + f.vx * f.t * 0.3, f.y, f.z + f.vz * f.t * 0.3);
                    ctx.fillStyle = f.color; ctx.globalAlpha = 1 - k;
                    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, 0.006 * p.s), 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
                }
            }
        }
        drawHud(ctx, W, H) {
            const st = this.st;
            if (this.phase === 'menu') return;
            // Marcador pequeño arriba a la izquierda
            ctx.save();
            ctx.fillStyle = 'rgba(8,10,30,.72)'; roundRect(ctx, 14, 14, 172, 62, 12); ctx.fill();
            ctx.font = '700 14px Inter, sans-serif'; ctx.textBaseline = 'middle';
            const row = (y, name, pts, gms, col, srv) => {
                ctx.fillStyle = col; ctx.fillRect(24, y - 7, 4, 14);
                ctx.fillStyle = '#e5e7eb'; ctx.fillText(name, 36, y);
                if (srv) { ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(108, y, 4, 0, Math.PI * 2); ctx.fill(); }
                ctx.fillStyle = '#9ca3af'; if (st.bestOf > 1) ctx.fillText(String(gms), 128, y);
                ctx.fillStyle = '#fff'; ctx.font = '800 18px Outfit, sans-serif'; ctx.fillText(String(pts), 152, y); ctx.font = '700 14px Inter, sans-serif';
            };
            row(34, 'Tú', st.score[0], st.games[0], ACCENT, st.server === 0);
            row(58, 'CPU', st.score[1], st.games[1], '#3b82f6', st.server === 1);
            ctx.restore();
            // Mensaje del punto
            if (this.msg) {
                const k = this.msg.t, a = k < 0.15 ? k / 0.15 : Math.max(0, 1 - (k - 0.9) / 0.5);
                ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center';
                ctx.font = `800 ${Math.round(W * 0.055)}px Outfit, sans-serif`;
                ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(8,10,30,.8)'; ctx.strokeText(this.msg.text, W / 2, H * 0.3);
                ctx.fillStyle = this.msg.color; ctx.fillText(this.msg.text, W / 2, H * 0.3);
                ctx.restore();
            }
        }

        destroy() {
            if ((this.phase === 'play' || this.phase === 'paused')) { this.phase = 'paused'; this.save(); }
            this.destroyed = true;
            this.loop.destroy();
            this.cv.destroy();
            window.removeEventListener('blur', this.onBlur);
            document.removeEventListener('keydown', this.onKey);
            document.removeEventListener('keyup', this.onKeyUp);
            if (this.unsubSettings) this.unsubSettings();
            this.timers.forEach(clearTimeout); this.timers.clear();
            if (this.resultModal) this.resultModal.close();
        }
    }

    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    function roundRect(ctx, x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }
    function shade(hex, k) {
        const n = parseInt(hex.slice(1), 16), f = (v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
        return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
    }

    const plugin = definePlugin({ pingpong: (root) => new PingPongGame(root) });
    return plugin;
})();
