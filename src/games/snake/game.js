/* ============================================================
   NEXUS ARCADE · games/snake/game.js
   Snake Neón: la serpiente de siempre con mecánicas propias.
     · Energía: mantén Espacio para el ⚡ Turbo (más rápido, puntos ×1,5)
       y usa 🦘 Salto para saltar 3 casillas por encima de tu propio
       cuerpo, rocas o rivales.
     · Frutas y poderes: 🌟 dorada, 🍄 seta (invierte controles),
       👻 Fantasma, 🧲 Imán, 🐢 Lento, 💰 Doble, ✂️ Tijeras, 💣 Bomba.
     · Racha: comer seguido sube el multiplicador de puntos.
     · Portales 🌀 que conectan dos puntos del mapa (el cuerpo también
       los atraviesa), rocas que aparecen con el tiempo.
     · 4 modos: Clásico, Evolución, Rival (serpientes enemigas con IA
       que compiten por la comida y se pueden cazar) y Zona (la arena se
       llena de lava y se encoge).
   Movimiento por casillas con interpolación suave.
   En vertical el tablero se ve girado (19 × 25): sólo cambia el dibujo y
   la entrada (view / viewDir); las casillas y las reglas son las mismas.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
import { arcade, definePlugin } from '../sdk.js';
import { kit } from '../shared/kit.js';
import { arcadeFrame, frameTop, frameNav } from '../shared/arcade-frame.js';
import { artHtml, drawArt } from '../shared/arcade-art.js';
export default (function () {
    'use strict';

    const { esc, clamp, formatNumber } = Nexus.util;
    const Kit = kit;

    // ── Datos ───────────────────────────────────────────────
    const GW = 25, GH = 19, CELL = 28;
    const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
    const FLIP = { up: 'left', left: 'up', down: 'right', right: 'down' };      // direcciones con el tablero girado
    const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
    const DIR_NAMES = ['up', 'right', 'down', 'left'];

    const ENERGY_MAX = 100, HOP_COST = 35, HOP_LEN = 3, TURBO_DRAIN = 38, ENERGY_REGEN = 5;
    const COMBO_WINDOW = 3.5;
    const ZONE_FIRST = 18, ZONE_EVERY = 12, ZONE_MAX_X = 8, ZONE_MAX_Y = 6;

    const FOODS = {
        apple:  { emoji: '🍎', name: 'Manzana', pts: 10, grow: 1, color: '#f87171', energy: 12, desc: '+10 y crece 1.' },
        gold:   { emoji: '🌟', name: 'Dorada', pts: 50, grow: 2, color: '#fbbf24', energy: 25, ttl: 9, desc: '+50, crece 2 y recarga energía. Dura 9 s.' },
        bit:    { emoji: '✨', name: 'Fragmento', pts: 3, grow: 0, color: '#a5b4fc', energy: 2, ttl: 14, desc: 'Restos de cola o de rivales. +3.' },
        shroom: { emoji: '🍄', name: 'Seta', pts: 40, grow: 1, color: '#f472b6', energy: 10, ttl: 12, desc: '+40, pero invierte tus controles 6 s.' },
        ghost:  { emoji: '👻', name: 'Fantasma', power: true, color: '#c4b5fd', ttl: 12, dur: 6, weight: 16, desc: '6 s intangible: atraviesas tu cuerpo, rocas, rivales y los bordes dan la vuelta.' },
        magnet: { emoji: '🧲', name: 'Imán', power: true, color: '#60a5fa', ttl: 12, dur: 8, weight: 15, desc: '8 s: las frutas cercanas vuelan hacia ti.' },
        slow:   { emoji: '🐢', name: 'Lento', power: true, color: '#4ade80', ttl: 12, dur: 6, weight: 12, desc: '6 s de tiempo lento para todos.' },
        double: { emoji: '💰', name: 'Doble', power: true, color: '#facc15', ttl: 12, dur: 8, weight: 14, desc: '8 s con los puntos ×2.' },
        scissors: { emoji: '✂️', name: 'Tijeras', power: true, color: '#fb7185', ttl: 12, dur: 0, weight: 12, desc: 'Corta la mitad de tu cola: se convierte en fragmentos.' },
        bomb:   { emoji: '💣', name: 'Bomba', power: true, color: '#f97316', ttl: 12, dur: 0, weight: 12, desc: 'Explota en radio 3: destruye rocas y corta a los rivales.' }
    };
    const FX_LABEL = { ghost: '👻 Fantasma', magnet: '🧲 Imán', slow: '🐢 Lento', double: '💰 ×2', confuse: '🍄 Invertido' };

    const MODES = [
        { id: 'classic', emoji: '🟢', label: 'Clásico', desc: 'Sin poderes ni trucos: sólo tú, la manzana y las paredes.',
            base: 0.14, min: 0.08, apples: 1 },
        { id: 'evolve', emoji: '🧬', label: 'Evolución', desc: 'Frutas especiales, portales, rocas, Turbo y Salto.',
            base: 0.13, min: 0.075, apples: 1, powers: true, skills: true, rocks: true, portals: true },
        { id: 'rival', emoji: '🐍', label: 'Rival', desc: 'Serpientes enemigas con IA compiten por la comida. Córtales el paso.',
            base: 0.13, min: 0.08, apples: 2, powers: true, skills: true, rivals: true },
        { id: 'zone', emoji: '🔥', label: 'Zona', desc: 'La arena se llena de lava y se encoge. Sobrevive cuanto puedas.',
            base: 0.13, min: 0.075, apples: 1, powers: true, skills: true, zone: true }
    ];

    // [cabeza, cola, dibujo del lomo]
    const PLAYER_COLORS = ['#6dff9a', '#00b8c4', '#fff27a'];
    const RIVAL_COLORS = [['#ffa04d', '#e0336b', '#ffe066'], ['#ff7ae0', '#7a3df0', '#ffd0f5'], ['#ffd43b', '#ff5d3b', '#fff6bf']];
    // Suelo de cada modo: [casilla A, casilla B, luz]
    const FLOORS = { classic: ['#143a5c', '#174468', '#3de0f5'], evolve: ['#26236b', '#2d2a7c', '#a879ff'], rival: ['#3a1f63', '#432573', '#ff6bc8'], zone: ['#432048', '#4d2652', '#ff914d'] };

    const key = (x, y) => x + ',' + y;
    const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    const rand = (n) => Math.floor(Math.random() * n);

    class SnakeGame {
        constructor(root) {
            this.root = root;
            this.destroyed = false;
            this.timers = new Set();
            this.mode = MODES[1];
            this.state = 'menu';
            this.t = 0;
            this.turboHeld = false;
            this.particles = []; this.floaters = [];
            this.shake = 0;
            this.build();
            this.resetGame();
            this.bind();
            this.loop = Kit.loop((dt) => this.update(dt), () => this.draw(), () => { if (this.state === 'playing') this.pause(); });
            this.loop.start();
            this.showMenu();
            this.unsubProgress = arcade.on('progress:update', () => this.updateRecords());
            this.updateRecords();
            this.run = Kit.autosave(this, { id: 'snake', exclude: ['mode', 'prev'] });
            this.resumeSaved();
        }

        /** Restaura una partida interrumpida (recarga o cierre) en pausa. */
        resumeSaved() {
            const saved = this.run.load();
            if (!saved || !Array.isArray(saved.snap.snake) || !saved.snap.snake.length) return;
            this.mode = MODES.find(m => m.id === saved.mode) || this.mode;
            this.run.apply(saved.snap);
            this.prev = this.snake.map(s => ({ ...s }));
            this.alpha = 1;
            this.state = 'playing';
            this.pause();
            this.updateModeUI(); this.updatePills(); this.updateSide();
            this.toast && this.toast('Partida recuperada');
        }

        // ── Plantilla ───────────────────────────────────────
        build() {
            this.root.innerHTML = `
            <div class="game ax-game af snake nx-skin" style="--ax-accent:#22c55e">
                <div class="af-grid">
                    ${frameTop([{ id: 'score', label: 'Puntos' }, { id: 'length', label: 'Longitud' }, { id: 'time', label: 'Tiempo' }])}
                    <aside class="af-left">
                        ${Kit.header({ emoji: Nexus.ui.icons.logo('snake'), title: 'Snake Neón', hero: { badge: 'Clásico' }, pills: [
                            { id: 'score', icon: '💎', init: '0', title: 'Puntos' },
                            { id: 'length', icon: '📏', init: '3', title: 'Longitud' },
                            { id: 'time', icon: '⏱️', init: '00:00', title: 'Tiempo' }] })}
                        <div class="ax-card af-tiles-card">
                            <h3>📊 Partida</h3>
                            <div class="af-tiles">
                                <div class="af-tile t-pink sn-pow"><small>Racha</small><b id="sn-combo">–</b></div>
                                <div class="af-tile t-violet sn-pow"><small>Multi</small><b id="sn-mult">×1</b></div>
                                <div class="af-tile t-green"><small>Frutas</small><b id="sn-apples">0</b></div>
                                <div class="af-tile t-cyan" id="sn-extra-row"><small id="sn-extra-label">Rivales</small><b id="sn-extra">0</b></div>
                                <div class="af-tile t-gold"><small>Mejor</small><b id="sn-best">0</b></div>
                            </div>
                        </div>
                        ${Kit.mascot('¡A por el récord!')}
                    </aside>
                    <div class="ax-stage-wrap" id="sn-wrap">
                        <div class="ax-stage overflow-hidden" id="sn-stage">
                            <canvas id="sn-canvas" aria-label="Tablero de Snake Neón"></canvas>
                            <div class="ax-toast fw-bold text-nowrap overflow-hidden" id="sn-toast" role="status"></div>
                        </div>
                    </div>
                    <aside class="af-right" id="sn-touch">
                        <div class="ax-card" id="sn-skill-card">
                            <h3>⚡ Energía</h3>
                            <div class="ax-bar overflow-hidden"><i id="sn-energy"></i></div>
                            <div class="sn-acts">
                                <button class="sn-act sn-turbo" data-act="turbo" type="button" title="Mantén pulsado: el doble de rápido y puntos ×1,5">${artHtml('turbo')}<span><b>Turbo</b><small>Mantén</small></span><kbd>Espacio</kbd></button>
                                <button class="sn-act sn-hop" data-act="hop" id="sn-btn-hop" type="button" title="Salta 3 casillas por encima de lo que haya">${artHtml('hop')}<span><b>Salto</b><small>${HOP_COST} de energía</small></span><kbd>Z</kbd></button>
                            </div>
                            <div class="ax-chips" id="sn-effects"></div>
                        </div>
                        <div class="ax-touch"><div class="ax-pad">
                            <button type="button" class="up" data-act="up" aria-label="Arriba">▲</button>
                            <button type="button" class="left" data-act="left" aria-label="Izquierda">◀</button>
                            <button type="button" class="down-b" data-act="down" aria-label="Abajo">▼</button>
                            <button type="button" class="right" data-act="right" aria-label="Derecha">▶</button>
                        </div></div>
                        <div class="ax-card sn-legend-card" id="sn-legend-card">
                            <h3>🍽️ Frutas y poderes</h3>
                            <div class="sn-legend" id="sn-legend"></div>
                        </div>
                    </aside>
                </div>
                <div class="ax-overlay overflow-y-auto" id="sn-overlay"></div>
            </div>`;
            this.$ = (s) => this.root.querySelector(s);
            this.canvas = this.$('#sn-canvas');
            this.stage = this.$('#sn-stage');
            this.overlay = this.$('#sn-overlay');
            this._frame = arcadeFrame(this.$('.af'), {
                game: this, dpad: 'snake.dpad', ratio: () => GW / GH, rotate: (on) => this.rotate(on), low: (w, h) => (h < 700 ? 90 : w > 600 ? 200 : 128),
                steps: [['.nx-mascot', 'af-off'], ['.sn-legend', 'tight'], ['.sn-legend', 'icons'], ['.sn-legend-card h3', 'af-off'], ['.sn-legend-card', 'af-off'], ['.af-tiles-card h3', 'af-off'],
                    ['#sn-skill-card h3', 'af-off'], ['.af-tiles-card', 'af-off'], ['#sn-skill-card', 'low'], ['#sn-effects', 'af-off']]
            });
            this.fit = Kit.canvas(this.canvas, this.$('#sn-wrap'), this.stage, this._rot ? GH * CELL : GW * CELL, this._rot ? GW * CELL : GH * CELL);
            this.ctx = this.fit.ctx;
        }

        /** Gira la vista del tablero (vertical ↔ horizontal). Con una partida en marcha, la deja en pausa. */
        rotate(on) {
            if (this._rot === on) return;
            this._rot = on; this._floor = null;
            this.particles = []; this.floaters = [];
            if (this.fit) { this.fit.lw = (on ? GH : GW) * CELL; this.fit.lh = (on ? GW : GH) * CELL; this.fit.resize(); if (!this.waiting) this.pause(); }
        }
        /** Casilla de la partida → casilla en pantalla. */
        view(c) { return this._rot ? { x: c.y, y: c.x } : c; }
        viewDir(d) { return DIRS[this._rot ? FLIP[d] : d]; }

        // ── Estado de partida ───────────────────────────────
        resetGame() {
            const m = this.mode;
            const cy = Math.floor(GH / 2), cx = Math.floor(GW / 2);
            this.snake = [{ x: cx, y: cy }, { x: cx - 1, y: cy }, { x: cx - 2, y: cy }];
            this.prev = this.snake.map(s => ({ ...s }));
            this.dir = 'right';
            this.queue = [];
            this.acc = 0; this.alpha = 1;
            this.grow = 0;
            this.foods = []; this.rocks = [];
            this.portals = null; this.portalCd = 0;
            this.rivals = []; this.respawns = [];
            this.zone = { l: 0, r: 0, t: 0, b: 0, next: ZONE_FIRST, level: 0 };
            this.fx = { ghost: 0, magnet: 0, slow: 0, double: 0, confuse: 0 };
            this.energy = m.skills ? 60 : 0;
            this.turboOn = false;
            this.combo = 0; this.comboT = 0;
            this.score = 0; this.apples = 0; this.time = 0; this.zoneAcc = 0;
            this.waiting = true;
            this.turboHeld = false;
            this.particles = []; this.floaters = [];
            this.kinds = new Set();
            this.stats = { apples: 0, golds: 0, maxLen: 3, maxCombo: 0, hops: 0, hopOver: 0, ghostPass: 0, portals: 0,
                kills: 0, shrooms: 0, magnetEats: 0, rocksBombed: 0, scissors: 0, bombs: 0, turboTime: 0, zoneLevel: 0, kinds: 0 };
            this.ensureApples();
            if (m.rivals) this.spawnRival(true);
            this.updatePills(); this.updateSide();
        }

        newGame(modeId) {
            if (modeId) this.mode = MODES.find(m => m.id === modeId) || this.mode;
            if (this.resultModal) { this.resultModal.close(); this.resultModal = null; }
            this.resetGame();
            this.state = 'playing';
            this.overlay.hidden = true;
            this.updateModeUI();
            this.updateRecords();
        }

        // ── Geometría ───────────────────────────────────────
        bounds() { const z = this.zone; return { x0: z.l, x1: GW - 1 - z.r, y0: z.t, y1: GH - 1 - z.b }; }
        inBounds(x, y) { const b = this.bounds(); return x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1; }
        inGrid(x, y) { return x >= 0 && x < GW && y >= 0 && y < GH; }

        occupied() {
            const s = new Set();
            for (const p of this.snake) s.add(key(p.x, p.y));
            for (const r of this.rivals) for (const p of r.body) s.add(key(p.x, p.y));
            for (const p of this.rocks) s.add(key(p.x, p.y));
            for (const f of this.foods) s.add(key(f.x, f.y));
            if (this.portals) { s.add(key(this.portals.a.x, this.portals.a.y)); s.add(key(this.portals.b.x, this.portals.b.y)); }
            return s;
        }

        freeCell(minDist = 0, ahead = false) {
            const occ = this.occupied();
            const head = this.snake[0], b = this.bounds();
            const all = [];
            for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
                if (occ.has(key(x, y))) continue;
                if (minDist && dist({ x, y }, head) < minDist) continue;
                if (ahead) {   // evita bloquear de frente el camino inmediato
                    const d = DIRS[this.dir];
                    let blocked = false;
                    for (let i = 1; i <= 5; i++) if (head.x + d.x * i === x && head.y + d.y * i === y) blocked = true;
                    if (blocked) continue;
                }
                all.push({ x, y });
            }
            return all.length ? all[rand(all.length)] : null;
        }

        // ── Comida ──────────────────────────────────────────
        spawnFood(type, cell) {
            cell = cell || this.freeCell(type === 'apple' ? 0 : 2);
            if (!cell) return null;
            const def = FOODS[type];
            const f = { x: cell.x, y: cell.y, type, ttl: def.ttl || null, max: def.ttl || null, born: this.t };
            this.foods.push(f);
            return f;
        }
        ensureApples() {
            const n = this.foods.filter(f => f.type === 'apple').length;
            for (let i = n; i < this.mode.apples; i++) {
                if (this.spawnFood('apple')) continue;
                // Sin hueco para otra manzana: si la serpiente llena el tablero, ¡victoria!
                const b = this.bounds(), cells = (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1);
                if (this.state === 'playing' && !this.foods.length && this.snake.length >= cells - this.rocks.length) this.die('¡Has llenado el tablero!', true);
                break;
            }
        }
        /** ¿Hay un tramo del cuerpo partido por un portal (la serpiente lo está cruzando)? */
        crossingPortal() {
            for (let i = 1; i < this.snake.length; i++) {
                const a = this.snake[i - 1], b = this.snake[i];
                if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 1) return true;
            }
            return false;
        }
        /** ¿Sigue alcanzable la comida (y la mayor parte del tablero) si se pone una roca en c? */
        rockIsSafe(c) {
            const b = this.bounds(), blocked = new Set();
            for (const r of this.rocks) blocked.add(key(r.x, r.y));
            blocked.add(key(c.x, c.y));
            for (let i = 1; i < this.snake.length - 1; i++) blocked.add(key(this.snake[i].x, this.snake[i].y));
            const h = this.snake[0], seen = new Set([key(h.x, h.y)]), q = [h];
            for (let qi = 0; qi < q.length; qi++) {
                const p = q[qi];
                for (const d of Object.values(DIRS)) {
                    const x = p.x + d.x, y = p.y + d.y, k = key(x, y);
                    if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1 || seen.has(k) || blocked.has(k)) continue;
                    seen.add(k); q.push({ x, y });
                }
            }
            if (this.foods.some(f => !seen.has(key(f.x, f.y)))) return false;
            const free = (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1) - blocked.size;
            return seen.size >= free * 0.9;     // no deja bolsas cerradas grandes
        }
        pickPower() {
            const list = Object.entries(FOODS).filter(([, d]) => d.power);
            const total = list.reduce((s, [, d]) => s + d.weight, 0);
            let x = Math.random() * total;
            for (const [k, d] of list) { if ((x -= d.weight) < 0) return k; }
            return 'ghost';
        }

        // ── Bucle ───────────────────────────────────────────
        baseInterval() { return Math.max(this.mode.min, this.mode.base - this.apples * 0.0022); }
        slowMul() { return this.fx.slow > 0 ? 1.6 : 1; }
        playerInterval() { return this.baseInterval() * this.slowMul() * (this.turboOn ? 0.5 : 1); }
        mult() {
            if (!this.mode.skills) return 1;
            return (1 + Math.min(Math.max(this.combo - 1, 0), 8) * 0.25) * (this.turboOn ? 1.5 : 1) * (this.fx.double > 0 ? 2 : 1);
        }

        update(dt) {
            this.t += dt;
            for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.98; p.vy *= 0.98; p.life -= dt; }
            this.particles = this.particles.filter(p => p.life > 0);
            for (const f of this.floaters) { f.y -= 28 * dt; f.life -= dt; }
            this.floaters = this.floaters.filter(f => f.life > 0);
            this.shake = Math.max(0, this.shake - dt * 3);
            if (this.toastT > 0 && (this.toastT -= dt) <= 0) this.$('#sn-toast').classList.remove('show');
            if (this.state !== 'playing' || this.waiting) return;

            this.time += dt;
            for (const k of Object.keys(this.fx)) if (this.fx[k] > 0) this.fx[k] = Math.max(0, this.fx[k] - dt);
            if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.combo = 0;

            // Energía y turbo
            if (this.mode.skills) {
                this.turboOn = this.turboHeld && this.energy > 0;
                if (this.turboOn) {
                    this.energy = Math.max(0, this.energy - TURBO_DRAIN * dt);
                    this.stats.turboTime += dt;
                    if (Math.random() < 0.6) { const h = this.snake[0]; this.burst(h.x, h.y, '#fde047', 1, 40); }
                } else this.energy = Math.min(ENERGY_MAX, this.energy + ENERGY_REGEN * dt);
            }

            // Comida con caducidad
            for (const f of this.foods) if (f.ttl !== null) f.ttl -= dt;
            this.foods = this.foods.filter(f => f.ttl === null || f.ttl > 0);
            this.ensureApples();

            // Portales
            // No se cierran mientras el cuerpo los está cruzando (antes quedaba partido en el dibujo)
            if (this.portals) { if ((this.portals.ttl -= dt) <= 0 && !this.crossingPortal()) { this.portals = null; this.portalCd = 7; } }
            else if (this.portalCd > 0) this.portalCd -= dt;

            // Zona
            if (this.mode.zone) {
                this.zoneAcc += dt;
                if (this.zoneAcc >= 1) { this.zoneAcc -= 1; this.score += 2; }
                if (this.zone.next !== Infinity && (this.zone.next -= dt) <= 0) {
                    this.shrinkZone();
                    if (this.state !== 'playing') return;
                }
            }

            // Rivales (reapariciones + movimiento)
            if (this.mode.rivals) {
                for (let i = 0; i < this.respawns.length; i++) this.respawns[i] -= dt;
                const want = Math.min(3, 1 + Math.floor(this.time / 50));
                if (this.rivals.length + this.respawns.filter(t => t > 0).length < want) this.respawns.push(5);
                while (this.respawns.length && this.respawns[0] <= 0) { this.respawns.shift(); this.spawnRival(false); }
                for (const r of this.rivals.slice()) {
                    r.acc += dt;
                    const iv = this.baseInterval() * 1.12 * this.slowMul();
                    while (r.acc >= iv && !r.dead && this.state === 'playing') { r.acc -= iv; this.rivalTick(r); }
                    r.alpha = Math.min(1, r.acc / iv);
                }
                this.rivals = this.rivals.filter(r => !r.dead);
                if (this.state !== 'playing') return;
            }

            // Serpiente del jugador
            this.acc += dt;
            let iv = this.playerInterval();
            while (this.acc >= iv && this.state === 'playing') {
                this.acc -= iv;
                this.tick();
                iv = this.playerInterval();
            }
            this.alpha = Math.min(1, this.acc / iv);
            this.stats.maxLen = Math.max(this.stats.maxLen, this.snake.length);
            this.tickPills(dt);
        }

        // ── Un paso de la serpiente del jugador ─────────────
        tick() {
            if (this.queue.length) this.dir = this.queue.shift();
            this.prev = this.snake.map(s => ({ ...s }));
            const d = DIRS[this.dir], head = this.snake[0];
            let nx = head.x + d.x, ny = head.y + d.y;
            const ghost = this.fx.ghost > 0;

            if (!this.inGrid(nx, ny)) {
                if (ghost) { nx = (nx + GW) % GW; ny = (ny + GH) % GH; }
                else return this.die(this.mode.zone ? 'Te quemaste con la lava' : 'Chocaste contra la pared');
            }
            if (!this.inBounds(nx, ny)) return this.die('Te quemaste con la lava');

            // Portales
            const P = this.portals;
            if (P) {
                const inA = nx === P.a.x && ny === P.a.y, inB = nx === P.b.x && ny === P.b.y;
                if (inA || inB) {
                    const to = inA ? P.b : P.a;
                    this.burst(nx, ny, '#22d3ee', 10);
                    nx = to.x; ny = to.y;
                    this.stats.portals++;
                    this.burst(nx, ny, '#fb923c', 10);
                    arcade.audio.play('flip');
                }
            }

            const food = this.foodAt(nx, ny);
            const willGrow = this.grow > 0 || (food && FOODS[food.type].grow > 0);
            if (!ghost) {
                const limit = willGrow ? this.snake.length : this.snake.length - 1;
                for (let i = 0; i < limit; i++) if (this.snake[i].x === nx && this.snake[i].y === ny) return this.die('Te mordiste la cola');
                if (this.rocks.some(r => r.x === nx && r.y === ny)) return this.die('Chocaste contra una roca');
                const hit = this.rivalAt(nx, ny);
                if (hit) {
                    if (hit.idx === 0 && this.snake.length + (willGrow ? 1 : 0) > hit.r.body.length) this.killRival(hit.r, true);
                    else return this.die(hit.idx === 0 ? 'Choque frontal con un rival más grande' : 'Te chocaste con un rival');
                }
            } else {
                for (let i = 0; i < this.snake.length - 1; i++) if (this.snake[i].x === nx && this.snake[i].y === ny) { this.stats.ghostPass++; break; }
            }

            this.snake.unshift({ x: nx, y: ny });
            if (this.grow > 0) this.grow--; else this.snake.pop();
            this.afterMove();
            if (this.state === 'playing') arcade.audio.play('key');
        }

        afterMove() {
            const h = this.snake[0];
            const f = this.foodAt(h.x, h.y);
            if (f) this.eat(f, true);
            if (this.fx.magnet > 0) this.pullFoods();
        }

        foodAt(x, y) { return this.foods.find(f => f.x === x && f.y === y) || null; }
        rivalAt(x, y) {
            for (const r of this.rivals) for (let i = 0; i < r.body.length; i++) if (r.body[i].x === x && r.body[i].y === y) return { r, idx: i };
            return null;
        }

        pullFoods() {
            const h = this.snake[0];
            const occ = this.occupied();
            for (const f of this.foods.slice()) {
                const def = FOODS[f.type];
                if (def.power || f.type === 'shroom') continue;
                const dx = h.x - f.x, dy = h.y - f.y;
                if (Math.abs(dx) + Math.abs(dy) > 5 || (!dx && !dy)) continue;
                const sx = Math.sign(dx), sy = Math.sign(dy);
                const tries = Math.abs(dx) >= Math.abs(dy) ? [[sx, 0], [0, sy]] : [[0, sy], [sx, 0]];
                for (const [ax, ay] of tries) {
                    if (!ax && !ay) continue;
                    const nx = f.x + ax, ny = f.y + ay;
                    if (!this.inBounds(nx, ny)) continue;
                    if (nx === h.x && ny === h.y) { this.stats.magnetEats++; this.eat(f, true); break; }
                    if (occ.has(key(nx, ny))) continue;
                    f.x = nx; f.y = ny; break;
                }
            }
        }

        // ── Comer ───────────────────────────────────────────
        eat(f, byPlayer) {
            const def = FOODS[f.type];
            this.foods = this.foods.filter(x => x !== f);
            const h = this.snake[0];
            const fv = this.view(f), cx = (fv.x + 0.5) * CELL, cy = (fv.y + 0.5) * CELL;
            this.spark(cx, cy, def.color, 14, 130);
            if (def.power) { this.usePower(f.type); this.ensureApples(); return; }

            this.stats.apples++; if (f.type === 'gold') this.stats.golds++;
            if (f.type !== 'bit') this.apples++;
            if (this.mode.skills) {
                this.combo = this.comboT > 0 ? this.combo + 1 : 1;
                this.comboT = COMBO_WINDOW;
                this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
                this.energy = Math.min(ENERGY_MAX, this.energy + def.energy);
            }
            const gain = Math.round(def.pts * this.mult());
            this.score += gain;
            this.grow += def.grow;
            this.floatText('+' + gain, def.color, cx, cy - 8);
            if (this.fx.magnet > 0 && byPlayer) { /* contado en pullFoods */ }
            arcade.audio.play(f.type === 'apple' ? 'combo' : 'orbCollect', this.combo + 1);

            if (f.type === 'shroom') {
                this.fx.confuse = 6; this.stats.shrooms++;
                this.pop('🍄 ¡Controles invertidos!', '#f472b6');
            }
            if (f.type === 'apple') this.onApple();
            this.ensureApples();
            this.updatePills();
        }

        onApple() {
            const m = this.mode;
            if (m.powers) {
                const powersOnMap = this.foods.filter(f => FOODS[f.type].power).length;
                if (powersOnMap < 2 && Math.random() < 0.38) this.spawnFood(this.pickPower());
                if (Math.random() < 0.15) this.spawnFood('gold');
                if (this.apples >= 5 && Math.random() < 0.13) this.spawnFood('shroom');
            }
            if (m.rocks && this.apples % 4 === 0 && this.rocks.length < 16) {
                // Nunca una roca que encierre la comida o cierre un pasillo (antes había muertes inevitables)
                let c = null;
                for (let tries = 0; tries < 24 && !c; tries++) { const x = this.freeCell(4, true); if (x && this.rockIsSafe(x)) c = x; }
                if (c) { this.rocks.push(c); this.burst(c.x, c.y, '#94a3b8', 8); }
            }
            if (m.portals && !this.portals && this.portalCd <= 0 && this.apples >= 6) this.spawnPortals();
        }

        spawnPortals() {
            const head = this.snake[0];
            for (let i = 0; i < 40; i++) {
                const a = this.freeCell(3), b = this.freeCell(3);
                if (a && b && dist(a, b) >= 9 && dist(a, head) >= 3 && dist(b, head) >= 3) {
                    this.portals = { a, b, ttl: 22 };
                    this.pop('🌀 ¡Portales abiertos!', '#22d3ee');
                    return;
                }
            }
        }

        usePower(kind) {
            const def = FOODS[kind];
            this.kinds.add(kind); this.stats.kinds = this.kinds.size;
            arcade.audio.play('powerActivate');
            const h = this.snake[0];
            if (def.dur) this.fx[kind] = def.dur;
            this.pop(`${def.emoji} ${def.name}`, def.color);
            if (kind === 'scissors') {
                const n = this.snake.length;
                const remove = Math.floor((n - 3) / 2);
                if (remove > 0) {
                    const cut = this.snake.splice(n - remove, remove);
                    this.stats.scissors += remove;
                    this.score += remove * 4;
                    // los trozos cortados se convierten en fragmentos
                    cut.filter((_, i) => i % Math.ceil(cut.length / 8) === 0).forEach(c => this.spawnFood('bit', c));
                    this.grow = 0;
                    this.prev = this.snake.map(s => ({ ...s }));
                    cut.forEach(c => this.burst(c.x, c.y, '#fb7185', 3));
                }
            } else if (kind === 'bomb') {
                this.stats.bombs++;
                const R = 3, near = (p) => Math.max(Math.abs(p.x - h.x), Math.abs(p.y - h.y)) <= R;
                const destroyed = this.rocks.filter(near);
                this.rocks = this.rocks.filter(r => !near(r));
                this.stats.rocksBombed += destroyed.length;
                this.score += destroyed.length * 20;
                destroyed.forEach(r => this.burst(r.x, r.y, '#f97316', 12));
                for (const r of this.rivals.slice()) {
                    const idx = r.body.findIndex(near);
                    if (idx === 0) this.killRival(r, true);
                    else if (idx > 0) this.cutRival(r, idx);
                }
                const hv = this.view(h);
                for (let i = 0; i < 28; i++) {
                    const a = Math.random() * Math.PI * 2, v = 80 + Math.random() * 260;
                    this.particles.push({ x: (hv.x + 0.5) * CELL, y: (hv.y + 0.5) * CELL, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7, max: 0.7, color: '#fb923c', s: 4 });
                }
                this.shake = 1;
                arcade.audio.play('explosion');
            }
        }

        // ── Habilidades ─────────────────────────────────────
        hop() {
            if (this.state !== 'playing' || !this.mode.skills) return;
            if (this.waiting) return;
            if (this.energy < HOP_COST) { this.toast('Sin energía para saltar'); arcade.audio.play('error'); return; }
            const d = DIRS[this.dir], h = this.snake[0];
            const cells = [];
            for (let i = 1; i <= HOP_LEN; i++) cells.push({ x: h.x + d.x * i, y: h.y + d.y * i });
            if (cells.some(c => !this.inBounds(c.x, c.y))) { this.toast('No hay espacio para saltar'); arcade.audio.play('error'); return; }
            const land = cells[cells.length - 1];
            const blockedBy = this.snake.some(s => s.x === land.x && s.y === land.y) || this.rocks.some(r => r.x === land.x && r.y === land.y) || this.rivalAt(land.x, land.y);
            if (blockedBy && this.fx.ghost <= 0) { this.toast('Aterrizaje bloqueado'); arcade.audio.play('error'); return; }
            const over = cells.slice(0, -1).some(c => this.snake.some(s => s.x === c.x && s.y === c.y));
            if (over) this.stats.hopOver++;
            this.stats.hops++;
            this.energy -= HOP_COST;
            for (const c of cells) {
                this.snake.unshift({ x: c.x, y: c.y });
                if (this.grow > 0) this.grow--; else this.snake.pop();
                this.burst(c.x, c.y, '#86efac', 6, 90);
            }
            this.prev = this.snake.map(s => ({ ...s }));
            this.acc = 0;
            arcade.audio.play('powerUse');
            this.afterMove();
        }

        // ── Zona ────────────────────────────────────────────
        shrinkZone() {
            const z = this.zone;
            if (z.l < ZONE_MAX_X) { z.l++; z.r++; }
            if (z.t < ZONE_MAX_Y && z.level % 4 !== 3) { z.t++; z.b++; }
            z.level++;
            this.stats.zoneLevel = z.level;
            z.next = (z.l >= ZONE_MAX_X && z.t >= ZONE_MAX_Y) ? Infinity : ZONE_EVERY;
            this.pop('🔥 ¡La zona se encoge!', '#f97316');
            this.shake = 0.8;
            arcade.audio.play('explosion');
            this.foods = this.foods.filter(f => this.inBounds(f.x, f.y));
            this.rocks = this.rocks.filter(r => this.inBounds(r.x, r.y));
            if (!this.inBounds(this.snake[0].x, this.snake[0].y)) return this.die('La lava te alcanzó');
            const idx = this.snake.findIndex((s, i) => i > 0 && !this.inBounds(s.x, s.y));
            if (idx > 0) {
                const lost = this.snake.splice(idx);
                lost.forEach(c => this.burst(c.x, c.y, '#f97316', 3));
                this.prev = this.snake.map(s => ({ ...s }));
            }
            this.ensureApples();
        }
        zoneWarn() {
            const z = this.zone;
            return this.mode.zone && z.next !== Infinity && z.next < 3.2;
        }

        // ── Rivales ─────────────────────────────────────────
        spawnRival(first) {
            const head = this.snake[0];
            const occ = this.occupied();
            for (let n = 0; n < 80; n++) {
                const dn = DIR_NAMES[rand(4)], d = DIRS[dn];
                const x = 2 + rand(GW - 4), y = 2 + rand(GH - 4);
                const cells = [];
                let ok = true;
                for (let i = 0; i < 4; i++) {
                    const c = { x: x - d.x * i, y: y - d.y * i };
                    if (!this.inBounds(c.x, c.y) || occ.has(key(c.x, c.y)) || dist(c, head) < (first ? 6 : 9)) { ok = false; break; }
                    cells.push(c);
                }
                if (!ok) continue;
                const color = RIVAL_COLORS[rand(RIVAL_COLORS.length)];
                this.rivals.push({ body: cells, prev: cells.map(c => ({ ...c })), dir: dn, acc: 0, alpha: 1, grow: 0, color, dead: false,
                    aggr: Math.min(0.5, 0.08 + this.time / 240) });
                this.burst(x, y, color[0], 12);
                return;
            }
        }

        rivalTick(r) {
            r.prev = r.body.map(s => ({ ...s }));
            const dn = this.rivalDecide(r);
            r.dir = dn;
            const d = DIRS[dn], head = r.body[0];
            const nx = head.x + d.x, ny = head.y + d.y;
            const ghost = this.fx.ghost > 0;
            if (!this.inBounds(nx, ny)) return this.killRival(r, false);
            // cuerpos (el último segmento se libera salvo que crezca)
            const selfLimit = r.grow > 0 ? r.body.length : r.body.length - 1;
            for (let i = 0; i < selfLimit; i++) if (r.body[i].x === nx && r.body[i].y === ny) return this.killRival(r, false);
            if (this.rocks.some(k => k.x === nx && k.y === ny)) return this.killRival(r, false);
            for (const o of this.rivals) {
                if (o === r || o.dead) continue;
                for (let i = 0; i < o.body.length; i++) if (o.body[i].x === nx && o.body[i].y === ny) return this.killRival(r, false);
            }
            if (!ghost) {
                const ph = this.snake[0];
                if (nx === ph.x && ny === ph.y) {
                    if (r.body.length < this.snake.length) return this.killRival(r, true);
                    return this.die('Un rival te embistió');
                }
                for (let i = 1; i < this.snake.length; i++) if (this.snake[i].x === nx && this.snake[i].y === ny) return this.killRival(r, true);
            }
            r.body.unshift({ x: nx, y: ny });
            if (r.grow > 0) r.grow--; else r.body.pop();
            const f = this.foodAt(nx, ny);
            if (f) {
                const def = FOODS[f.type];
                if (!def.power && f.type !== 'shroom') {
                    this.foods = this.foods.filter(x => x !== f);
                    if (r.body.length < 22) r.grow += def.grow;
                    this.burst(nx, ny, r.color[0], 8, 90);
                    this.ensureApples();
                }
            }
        }

        rivalDecide(r) {
            const head = r.body[0];
            const ph = this.snake[0];
            const ghost = this.fx.ghost > 0;
            const blocked = new Set();
            const addBody = (body, grows) => { const n = grows ? body.length : body.length - 1; for (let i = 0; i < n; i++) blocked.add(key(body[i].x, body[i].y)); };
            addBody(r.body, r.grow > 0);
            for (const o of this.rivals) if (o !== r && !o.dead) addBody(o.body, true);
            if (!ghost) {
                addBody(this.snake, this.grow > 0);
                if (r.body.length <= this.snake.length) for (const dn of DIR_NAMES) blocked.add(key(ph.x + DIRS[dn].x, ph.y + DIRS[dn].y));
            }
            for (const k of this.rocks) blocked.add(key(k.x, k.y));
            if (this.portals) { blocked.add(key(this.portals.a.x, this.portals.a.y)); blocked.add(key(this.portals.b.x, this.portals.b.y)); }
            blocked.delete(key(head.x, head.y));

            // Objetivos
            let targets = new Set();
            if (Math.random() < r.aggr && !ghost) {
                const d = DIRS[this.dir];
                const gx = ph.x + d.x * 3, gy = ph.y + d.y * 3;
                if (this.inBounds(gx, gy)) targets.add(key(gx, gy));
            }
            if (!targets.size) for (const f of this.foods) { const def = FOODS[f.type]; if (!def.power && f.type !== 'shroom') targets.add(key(f.x, f.y)); }

            const step = (x, y) => {
                const out = [];
                for (const dn of DIR_NAMES) {
                    const nx = x + DIRS[dn].x, ny = y + DIRS[dn].y;
                    if (!this.inBounds(nx, ny) || blocked.has(key(nx, ny))) continue;
                    out.push({ x: nx, y: ny, dn });
                }
                return out;
            };
            // BFS hasta el objetivo más cercano alcanzable
            const seen = new Set([key(head.x, head.y)]);
            let q = step(head.x, head.y).map(s => ({ ...s, first: s.dn }));
            q.forEach(s => seen.add(key(s.x, s.y)));
            let qi = 0;
            while (qi < q.length) {
                const c = q[qi++];
                if (targets.has(key(c.x, c.y))) return c.first;
                for (const n of step(c.x, c.y)) {
                    const k = key(n.x, n.y);
                    if (seen.has(k)) continue;
                    seen.add(k); q.push({ ...n, first: c.first });
                }
            }
            // Sin camino: la dirección con más espacio libre
            let best = null, bestN = -1;
            for (const s of step(head.x, head.y)) {
                const area = new Set([key(s.x, s.y)]); const fr = [s];
                while (fr.length && area.size < 60) {
                    const c = fr.shift();
                    for (const n of step(c.x, c.y)) { const k = key(n.x, n.y); if (!area.has(k)) { area.add(k); fr.push(n); } }
                }
                if (area.size > bestN) { bestN = area.size; best = s.dn; }
            }
            return best || r.dir;
        }

        killRival(r, byPlayer) {
            if (r.dead) return;
            r.dead = true;
            // los segmentos se convierten en fragmentos
            r.body.forEach((c, i) => { if (i % 2 === 0 && this.inBounds(c.x, c.y) && !this.foodAt(c.x, c.y)) this.spawnFood('bit', c); });
            r.body.forEach(c => this.burst(c.x, c.y, r.color[0], 4));
            this.rivals = this.rivals.filter(x => x !== r);
            if (byPlayer) {
                this.stats.kills++;
                const gain = Math.round(100 * (this.mode.skills ? Math.max(1, this.mult()) : 1));
                this.score += gain;
                this.pop(`🐍 ¡Rival eliminado! +${gain}`, '#fb923c');
                arcade.audio.play('win');
            }
            this.shake = Math.max(this.shake, 0.4);
            this.updatePills();
        }
        cutRival(r, idx) {
            const lost = r.body.splice(idx);
            lost.forEach((c, i) => { if (i % 2 === 0 && !this.foodAt(c.x, c.y)) this.spawnFood('bit', c); this.burst(c.x, c.y, r.color[0], 3); });
            r.prev = r.body.map(s => ({ ...s }));
            if (r.body.length < 2) this.killRival(r, true);
        }

        // ── Entrada ─────────────────────────────────────────
        bind() {
            const blocked = () => this.destroyed || !!document.querySelector('.modal-overlay.active');
            this.onKeyDown = (e) => {
                if (blocked()) return;
                if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
                if (this.handleKey(e.key, true, e.repeat)) e.preventDefault();
            };
            this.onKeyUp = (e) => this.handleKey(e.key, false, false);
            document.addEventListener('keydown', this.onKeyDown);
            document.addEventListener('keyup', this.onKeyUp);

            Kit.touchButtons(this.$('#sn-touch'), (a) => this.act(a, true), (a) => this.act(a, false));
            Kit.swipe(this.$('.af-grid'), (d) => { if (d !== 'tap') this.turn(d); });
            this.$('#sn-btn-hop').addEventListener('click', (e) => { if (e.detail === 0) this.hop(); });     // con el teclado (el toque ya lo atiende touchButtons)
            this.overlay.addEventListener('click', (e) => {
                const m = e.target.closest('[data-mode]');
                if (m) { this.mode = MODES.find(x => x.id === m.dataset.mode); this.showMenu(); this.updateRecords(); arcade.audio.play('click'); return; }
                const b = e.target.closest('[data-do]');
                if (!b) return;
                const d = b.dataset.do;
                if (d === 'start' || d === 'restart') this.newGame();
                else if (d === 'resume') this.resume();
                else if (d === 'menu') { this.state = 'menu'; this.showMenu(); }
            });
        }

        handleKey(k, down, repeat) {
            const dirs = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
                w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
            if (down && (k === 'p' || k === 'P' || k === 'Escape')) {
                if (this.state === 'playing') this.pause(); else if (this.state === 'paused') this.resume();
                return true;
            }
            if (down && k === 'Enter' && this.state === 'menu') { this.newGame(); return true; }
            if (k === ' ') { this.turboHeld = down; return true; }
            if (dirs[k]) { if (down && !repeat) this.turn(dirs[k]); return true; }
            if (down && !repeat && (k === 'z' || k === 'Z' || k === 'x' || k === 'X' || k === 'Shift')) { this.hop(); return true; }
            return false;
        }

        act(a, down) {
            if (a === 'turbo') { this.turboHeld = down; return; }
            if (!down) return;
            if (a === 'hop') this.hop(); else this.turn(a);
        }

        turn(dir) {
            if (this.state !== 'playing') return;
            if (this._rot) dir = FLIP[dir];
            if (this.fx.confuse > 0) dir = OPP[dir];
            if (this.waiting) {
                if (dir === OPP[this.dir]) return;
                this.dir = dir; this.waiting = false; this.acc = 0;
                return;
            }
            const last = this.queue.length ? this.queue[this.queue.length - 1] : this.dir;
            if (dir === last || dir === OPP[last] || this.queue.length >= 2) return;
            this.queue.push(dir);
        }

        // ── Pausa / fin ─────────────────────────────────────
        pause() {
            if (this.state !== 'playing') return;
            this.state = 'paused';
            this.turboHeld = false; this.turboOn = false;
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                <h2 class="ax-big m-0">PAUSA</h2>
                <div class="ax-play-row">
                    <button class="btn btn-primary" data-do="resume" type="button">▶ Continuar</button>
                    <button class="btn btn-ghost" data-do="restart" type="button">🔄 Reiniciar</button>
                    <button class="btn btn-ghost" data-do="menu" type="button">🎮 Modos</button>
                </div>${frameNav}</div>`;
        }
        resume() {
            if (this.state !== 'paused') return;
            this.state = 'playing';
            this.overlay.hidden = true;
        }

        showMenu() {
            this.overlay.hidden = false;
            const gs = arcade.stats('snake');
            const ms = gs.byMode[this.mode.id];
            const best = ms ? `Mejor: <b>${formatNumber(ms.bestScore)}</b> pts` : 'Aún sin récord';
            this.updateModeUI();
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                <div class="af-hero" aria-hidden="true">${['apple', 'gold', 'shroom', 'magnet', 'bomb'].map(artHtml).join('')}</div>
                <h2 class="ax-big m-0">SNAKE NEÓN</h2>
                <p class="ax-sub">La serpiente de siempre, con energía, poderes, portales y rivales</p>
                ${Kit.modeCards(MODES, this.mode.id)}
                <details class="ax-help text-start"><summary>📖 Cómo se juega</summary><ul>
                    <li><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> o <kbd>WASD</kbd> para girar (en móvil, desliza) · <kbd>P</kbd> pausa.</li>
                    <li><b>⚡ Turbo</b>: mantén <kbd>Espacio</kbd>; vas el doble de rápido y los puntos valen ×1,5, pero gasta energía. <b>🦘 Salto</b> (<kbd>Z</kbd>, ${HOP_COST} de energía): saltas ${HOP_LEN} casillas por encima de tu cuerpo, rocas o rivales; el aterrizaje debe estar libre. La energía se recarga sola y comiendo.</li>
                    <li><b>Racha</b>: comer en menos de ${COMBO_WINDOW} s seguidos sube el multiplicador hasta ×3.</li>
                    <li><b>Frutas</b>: 🌟 dorada (+50), 🍄 seta (+40 pero invierte los controles), y poderes 👻 Fantasma, 🧲 Imán, 🐢 Lento, 💰 Doble, ✂️ Tijeras y 💣 Bomba. Los poderes aparecen al comer y caducan si no los recoges.</li>
                    <li><b>Evolución</b>: aparecen rocas y portales 🌀 (entras por uno y sales por el otro, cuerpo incluido).</li>
                    <li><b>Rival</b>: las serpientes enemigas buscan la comida y te cierran el paso. Si chocan con tu cuerpo mueren y se convierten en fragmentos ✨; si chocas con ellas, pierdes. En un cara a cara gana la más larga.</li>
                    <li><b>Zona</b>: la lava avanza desde los bordes cada 12 s (se avisa antes). Lo que toque se quema: la cola se corta y si te alcanza la cabeza, pierdes.</li>
                </ul></details>
                <div class="ax-best">${best}</div>
                <div class="ax-play-row"><button class="btn btn-primary btn-glow" data-do="start" type="button">▶ Jugar · ${esc(this.mode.label)}</button></div>
                ${frameNav}
            </div>`;
        }

        updateModeUI() {
            const m = this.mode;
            this.$('#sn-skill-card').hidden = !m.skills;
            this.$('#sn-legend-card').hidden = !m.powers;
            this.root.querySelector('.af').classList.toggle('sn-plain', !m.skills);
            const extraRow = this.$('#sn-extra-row');
            extraRow.hidden = !(m.rivals || m.zone);
            this.$('#sn-extra-label').textContent = m.zone ? 'Zona' : 'Rivales';
            const lg = this.$('#sn-legend');
            if (!lg.firstChild) lg.innerHTML = Object.entries(FOODS).map(([k, d]) => `<div class="sn-leg" title="${esc(d.desc)}">${artHtml(k)}<b>${d.name}</b><small>${esc(d.desc)}</small></div>`).join('');
            this._frame.fit();
        }

        die(reason, won = false) {
            if (this.state === 'over') return;
            this.state = 'over';
            if (this.run) this.run.clear();
            this.turboHeld = false; this.turboOn = false;
            this.shake = 1;
            const h = this.snake[0];
            this.burst(h.x, h.y, '#4ade80', 30);
            this.snake.forEach(s => this.burst(s.x, s.y, '#22c55e', 2));
            arcade.audio.play(won ? 'win' : 'lose');
            const m = this.mode;
            if (won) { this.stats.fullBoard = 1; this.score += 5000; }
            const xp = Math.min(400, Math.round(this.score / 12) + this.apples + this.stats.kills * 15);
            const result = arcade.finish({
                game: 'snake', mode: m.id, won: false, endless: true, score: Math.round(this.score), time: Math.round(this.time), xp,
                extra: { ...this.stats, length: this.snake.length, mode: m.id, time: Math.round(this.time) },
                updateExtra: (x) => { x.totalApples = (x.totalApples || 0) + this.stats.apples; }
            });
            this.updatePills(); this.updateSide();
            const stats = [
                { label: 'Puntuación', value: formatNumber(Math.round(this.score)) },
                { label: 'Longitud máx.', value: String(this.stats.maxLen) },
                { label: 'Frutas', value: String(this.stats.apples) },
                { label: 'Tiempo', value: Nexus.util.formatTime(this.time) }
            ];
            if (m.rivals) stats.push({ label: 'Rivales cazados', value: String(this.stats.kills) });
            if (m.zone) stats.push({ label: 'Zona alcanzada', value: String(this.stats.zoneLevel) });
            const open = () => {
                if (this.destroyed) return;
                this.resultModal = Nexus.ui.modal.resultModal({
                    emoji: won ? '🏆' : '🐍', kind: won ? 'win' : 'lose', title: won ? '¡TABLERO COMPLETO!' : 'FIN DE LA PARTIDA', subtitle: reason, stats, result,
                    actions: [
                        { label: '🔄 Otra partida', kind: 'primary', onClick: () => { this.later(() => this.newGame(), 50); } },
                        { label: '☰ Cambiar modo', kind: 'ghost', onClick: () => { this.later(() => { this.state = 'menu'; this.showMenu(); }, 50); } },
                        { label: '🏠 Biblioteca', kind: 'ghost', onClick: () => { location.hash = '#/library'; } }
                    ]
                });
            };
            this.later(open, 700);
        }

        // ── Efectos visuales ────────────────────────────────
        burst(c, r, color, n, speed = 170) { const v = this.view({ x: c, y: r }); this.spark((v.x + 0.5) * CELL, (v.y + 0.5) * CELL, color, n, speed); }
        spark(x, y, color, n, speed) {
            for (let i = 0; i < n; i++) {
                const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.9);
                this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35 + Math.random() * 0.45, max: 0.8, color, s: 2 + Math.random() * 3 });
            }
        }
        floatText(text, color, x, y) { this.floaters.push({ text, color, x, y, life: 1.1 }); }
        pop(text, color) {
            const h = this.view(this.snake[0]);
            this.floatText(text, color, clamp((h.x + 0.5) * CELL, 90, this.fit.lw - 90), clamp((h.y - 0.6) * CELL, 24, this.fit.lh));
            this.toast(text);
        }
        toast(text) {
            const el = this.$('#sn-toast');
            el.textContent = text; el.classList.add('show'); this.toastT = 1.8;
        }

        // ── Dibujo ──────────────────────────────────────────
        draw() {
            const ctx = this.ctx, W = this.fit.lw, H = this.fit.lh, C = W / CELL, R = H / CELL;
            const lb = this.bounds(), b = this._rot ? { x0: lb.y0, x1: lb.y1, y0: lb.x0, y1: lb.x1 } : lb;
            ctx.save();
            ctx.clearRect(0, 0, W, H);
            if (this.shake > 0) ctx.translate((Math.random() - 0.5) * this.shake * 8, (Math.random() - 0.5) * this.shake * 8);
            ctx.drawImage(this.floor(), 0, 0, W, H);

            // Lava y aviso de zona
            if (this.mode.zone) {
                const pulse = 0.5 + 0.5 * Math.sin(this.t * 4);
                const inner = () => ctx.rect(b.x0 * CELL, b.y0 * CELL, (b.x1 - b.x0 + 1) * CELL, (b.y1 - b.y0 + 1) * CELL);
                if (this.zone.level) {
                    ctx.save(); ctx.beginPath(); ctx.rect(-10, -10, W + 20, H + 20); inner(); ctx.clip('evenodd');
                    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#ff5d3b'); g.addColorStop(0.5, '#d61f4a'); g.addColorStop(1, '#ff8a1f');
                    ctx.fillStyle = g; ctx.fillRect(-10, -10, W + 20, H + 20);
                    ctx.lineWidth = 5; ctx.lineCap = 'round';
                    for (let y = 0; y <= R; y++) { ctx.strokeStyle = `rgba(255,${190 + (y % 3) * 20},80,${0.35 + 0.2 * Math.sin(this.t * 2 + y)})`; ctx.beginPath(); for (let x = -1; x <= C + 1; x++) ctx.lineTo(x * CELL, (y + 0.5) * CELL + Math.sin(x * 0.9 + this.t * 1.6 + y * 1.7) * 6); ctx.stroke(); }
                    for (let i = 0; i < 26; i++) { const k = (this.t * 0.5 + i * 0.37) % 1; ctx.fillStyle = `rgba(255,236,140,${0.75 * (1 - k)})`; ctx.beginPath(); ctx.arc(((i * 97) % (C * 10)) / 10 * CELL, ((i * 53) % (R * 10)) / 10 * CELL, 2 + k * 7, 0, 7); ctx.fill(); }
                    ctx.restore();
                }
                if (this.zoneWarn()) {
                    const z = this.zone, eH = z.l < ZONE_MAX_X, eV = z.t < ZONE_MAX_Y && z.level % 4 !== 3, eX = this._rot ? eV : eH, eY = this._rot ? eH : eV;
                    ctx.fillStyle = `rgba(255,120,50,${0.25 + pulse * 0.35})`;
                    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++)
                        if ((eX && (x === b.x0 || x === b.x1)) || (eY && (y === b.y0 || y === b.y1))) ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
                }
                ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 3; ctx.shadowColor = '#ff914d'; ctx.shadowBlur = 14;
                ctx.beginPath(); inner(); ctx.stroke(); ctx.shadowBlur = 0;
            }

            // Portales
            if (this.portals) {
                this.drawPortal(this.portals.a, '#22d3ee', 1);
                this.drawPortal(this.portals.b, '#fb923c', -1);
            }
            // Rocas
            for (const r of this.rocks) {
                const v = this.view(r), x = v.x * CELL, y = v.y * CELL, q = (r.x * 7 + r.y * 13) % 4;
                ctx.fillStyle = 'rgba(5,4,30,.4)'; ctx.beginPath(); ctx.ellipse(x + 14, y + 24, 12, 4, 0, 0, 7); ctx.fill();
                // Roca tallada: silueta y tres caras
                const p = [[4, 19], [6 + q, 7], [15, 3], [24 - q, 8], [25, 20], [15, 25]].map(([a, c]) => [x + a, y + c]), m = [x + 14, y + 13];
                const poly = (l, f) => { ctx.fillStyle = f; ctx.beginPath(); l.forEach(t => ctx.lineTo(t[0], t[1])); ctx.closePath(); ctx.fill(); };
                poly(p, '#7f86c9'); poly([p[1], p[2], p[3], m], '#c3c9ff'); poly([p[3], p[4], p[5], m], '#5a5fa6');
                ctx.strokeStyle = '#1a1440'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath(); p.forEach(t => ctx.lineTo(t[0], t[1])); ctx.closePath(); ctx.stroke();
            }
            // Comida
            for (const f of this.foods) this.drawFood(f);

            // Rivales y jugador
            for (const r of this.rivals) this.drawSnake(r.body, r.prev, r.alpha, r.color, r.dir, true, 1);
            if (this.state !== 'menu') {
                const ghost = this.fx.ghost > 0;
                if (this.fx.magnet > 0) {
                    const h = this.view(this.pos(this.snake, this.prev, this.alpha, 0));
                    ctx.strokeStyle = `rgba(96,165,250,${0.25 + 0.15 * Math.sin(this.t * 6)})`; ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.arc((h.x + 0.5) * CELL, (h.y + 0.5) * CELL, CELL * 5.5, 0, Math.PI * 2); ctx.stroke();
                }
                this.drawSnake(this.snake, this.prev, this.alpha, PLAYER_COLORS, this.dir, false, ghost ? 0.5 + 0.15 * Math.sin(this.t * 10) : 1);
            }

            // Efectos de estado
            if (this.fx.confuse > 0) { ctx.strokeStyle = `rgba(244,114,182,${0.5 + 0.3 * Math.sin(this.t * 8)})`; ctx.lineWidth = 5; ctx.strokeRect(2, 2, W - 4, H - 4); }
            if (this.turboOn) { ctx.strokeStyle = 'rgba(253,224,71,.5)'; ctx.lineWidth = 3; ctx.strokeRect(2, 2, W - 4, H - 4); }
            if (this.fx.slow > 0) { ctx.fillStyle = 'rgba(74,222,128,.06)'; ctx.fillRect(0, 0, W, H); }

            for (const p of this.particles) {
                ctx.globalAlpha = Math.max(0, p.life / p.max);
                ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * 0.7, 0, 7); ctx.fill();
            }
            ctx.globalAlpha = 1;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.font = '800 17px Orbitron, system-ui, sans-serif';
            for (const f of this.floaters) {
                ctx.globalAlpha = Math.min(1, f.life * 1.6);
                Nexus.ui.icons.fillRich(ctx, f.text, f.x, f.y, { stroke: 'rgba(0,0,0,.75)', lineWidth: 4, color: f.color });
            }
            ctx.globalAlpha = 1;
            if (this.state === 'playing' && this.waiting) {
                // Aviso en una píldora (identidad Nexus)
                ctx.font = '700 18px Outfit, Inter, system-ui, sans-serif';
                const msg = this._frame && this.$('.af').classList.contains('af-full') ? 'Desliza para empezar' : 'Pulsa una flecha para empezar', tw = ctx.measureText(msg).width + 44;
                Kit.roundRect(ctx, W / 2 - tw / 2, H / 2 + 42, tw, 40, 20);
                ctx.fillStyle = '#ffd43b'; ctx.fill();
                ctx.strokeStyle = '#fff3b8'; ctx.lineWidth = 2; ctx.stroke();
                ctx.fillStyle = '#1b1503';
                ctx.fillText(msg, W / 2, H / 2 + 62);
            }
            ctx.restore();
        }

        pos(body, prev, alpha, i) {
            const c = body[i], p = prev[i];
            if (!p || Math.abs(c.x - p.x) + Math.abs(c.y - p.y) > 1) return c;
            return { x: p.x + (c.x - p.x) * alpha, y: p.y + (c.y - p.y) * alpha };
        }

        /** Suelo de casillas (se guarda ya dibujado). Con el ajuste de cuadrícula apagado, liso. */
        floor() {
            const grid = !!arcade.settings.get('snake.grid'), W = this.fit.lw, H = this.fit.lh, id = [this.mode.id, grid, W].join();
            if (this._floor && this._floor.id === id) return this._floor.img;
            const [a, b, light] = FLOORS[this.mode.id] || FLOORS.classic, img = document.createElement('canvas'); img.width = W * 2; img.height = H * 2;
            const c = img.getContext('2d'); c.scale(2, 2);
            c.fillStyle = a; c.fillRect(0, 0, W, H);
            if (grid) { c.fillStyle = b; for (let y = 0; y < H / CELL; y++) for (let x = y % 2; x < W / CELL; x += 2) { Kit.roundRect(c, x * CELL + 0.5, y * CELL + 0.5, CELL - 1, CELL - 1, 6); c.fill(); } }
            const spot = (x, y, r, col, o) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, Kit.rgba(col, o)); g.addColorStop(1, Kit.rgba(col, 0)); c.fillStyle = g; c.fillRect(0, 0, W, H); };
            spot(W * 0.2, H * 0.12, W * 0.8, light, 0.3); spot(W * 0.9, H * 0.95, W * 0.8, '#5b5bff', 0.32);
            const v = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72); v.addColorStop(0, 'rgba(6,5,34,0)'); v.addColorStop(1, 'rgba(6,5,34,.55)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
            this._floor = { id, img };
            return img;
        }

        drawSnake(body, prev, alpha, colors, dir, isRival, opacity) {
            const ctx = this.ctx, n = body.length;
            ctx.save();
            ctx.globalAlpha = opacity;
            ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            const pts = body.map((_, i) => { const v = this.view(this.pos(body, prev, alpha, i)); return { x: (v.x + 0.5) * CELL, y: (v.y + 0.5) * CELL }; });
            const wide = (i) => CELL * (0.8 - 0.42 * Math.pow(i / Math.max(2, n - 1), 2.2));
            const seg = (i, w, style, dy = 0) => {
                const a = pts[i], q = pts[i - 1], far = Math.abs(a.x - q.x) + Math.abs(a.y - q.y) > CELL * 1.5;
                ctx.strokeStyle = style; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a.x, a.y + dy);
                if (far) ctx.lineTo(a.x + 0.01, a.y + dy); else ctx.lineTo(q.x, q.y + dy);
                ctx.stroke();
            };
            const line = isRival ? '#2a0b34' : '#06303d';
            // sombra, contorno, cuerpo, luz y dibujo del lomo: cada capa entera antes de la siguiente
            if (opacity === 1) for (let i = n - 1; i >= 1; i--) seg(i, wide(i), 'rgba(4,3,26,.32)', 4);
            for (let i = n - 1; i >= 1; i--) seg(i, wide(i) + 4, line);
            for (let i = n - 1; i >= 1; i--) seg(i, wide(i), Kit.mix(colors[0], colors[1], i / Math.max(1, n - 1)));
            for (let i = n - 1; i >= 1; i--) seg(i, wide(i) * 0.3, 'rgba(255,255,255,.28)', -wide(i) * 0.2);
            ctx.fillStyle = colors[2];
            for (let i = 1; i < n; i++) { const a = pts[i], q = wide(i) * 0.2; ctx.beginPath(); ctx.moveTo(a.x, a.y - q); ctx.lineTo(a.x + q, a.y); ctx.lineTo(a.x, a.y + q); ctx.lineTo(a.x - q, a.y); ctx.closePath(); ctx.fill(); }

            // Cabeza (dibujada mirando a la derecha y girada)
            const h = pts[0], d = this.viewDir(dir), R = CELL * 0.56, lc = body[0];
            const near = this.foods.some(f => Math.abs(f.x - lc.x) + Math.abs(f.y - lc.y) <= 2), mouth = near ? 0.42 + 0.14 * Math.sin(this.t * 14) : 0;
            ctx.translate(h.x, h.y); ctx.rotate(Math.atan2(d.y, d.x));
            if (!mouth && (this.t * 0.9 + (isRival ? 0.5 : 0)) % 1 < 0.28) {
                ctx.strokeStyle = '#ff4d6d'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(R * 0.9, 0); ctx.lineTo(R * 1.45, 0); ctx.moveTo(R * 1.75, -3.5); ctx.lineTo(R * 1.45, 0); ctx.lineTo(R * 1.75, 3.5); ctx.stroke();
            }
            const g = ctx.createRadialGradient(-R * 0.1, -R * 0.3, 1, 0, 0, R * 1.25); g.addColorStop(0, Kit.mix(colors[0], '#ffffff', 0.55)); g.addColorStop(0.5, colors[0]); g.addColorStop(1, Kit.mix(colors[0], colors[1], 0.7));
            ctx.fillStyle = g; ctx.strokeStyle = line; ctx.lineWidth = 2.2; ctx.shadowColor = colors[0]; ctx.shadowBlur = 18;
            ctx.beginPath();
            if (mouth) { ctx.moveTo(R * 0.15, 0); ctx.lineTo(Math.cos(mouth) * R * 1.15, Math.sin(mouth) * R * 1.05); ctx.ellipse(0, 0, R * 1.15, R * 1.02, 0, mouth, Math.PI * 2 - mouth); }
            else ctx.ellipse(0, 0, R * 1.15, R * 1.02, 0, 0, Math.PI * 2);
            ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
            const dead = this.state === 'over' && !isRival;
            for (const k of [-1, 1]) {
                const ex = R * 0.12, ey = k * R * 0.52;
                if (dead) { ctx.strokeStyle = '#1a1440'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(ex - 3, ey - 3); ctx.lineTo(ex + 3, ey + 3); ctx.moveTo(ex + 3, ey - 3); ctx.lineTo(ex - 3, ey + 3); ctx.stroke(); continue; }
                ctx.fillStyle = '#fff'; ctx.strokeStyle = line; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(ex, ey, R * 0.37, 0, 7); ctx.fill(); ctx.stroke();
                ctx.fillStyle = isRival ? '#c4163a' : '#1a1440'; ctx.beginPath(); ctx.arc(ex + R * 0.12, ey, R * 0.21, 0, 7); ctx.fill();
                ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + R * 0.2, ey - R * 0.08, R * 0.075, 0, 7); ctx.fill();
                if (isRival) { ctx.strokeStyle = line; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ex + R * 0.42, ey - k * R * 0.1); ctx.lineTo(ex - R * 0.2, ey - k * R * 0.42); ctx.stroke(); }
            }
            ctx.restore();
            if (!isRival && this.fx.confuse > 0) Nexus.ui.icons.draw(ctx, 'dizzy', h.x, h.y - CELL * 0.95, CELL * 0.8, '#ffb3dc');
        }

        drawFood(f) {
            const ctx = this.ctx, def = FOODS[f.type], v = this.view(f);
            const cx = (v.x + 0.5) * CELL, cy = (v.y + 0.5) * CELL;
            const age = this.t - f.born, bob = Math.sin(this.t * 4 + f.x) * 1.6;
            if (f.ttl !== null && f.ttl < 3 && Math.floor(this.t * 6) % 2 === 0) ctx.globalAlpha = 0.35;
            const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, CELL);
            glow.addColorStop(0, Kit.rgba(def.color, 0.6)); glow.addColorStop(1, Kit.rgba(def.color, 0));
            ctx.fillStyle = glow; ctx.fillRect(cx - CELL, cy - CELL, CELL * 2, CELL * 2);
            ctx.fillStyle = 'rgba(5,4,30,.35)'; ctx.beginPath(); ctx.ellipse(cx, cy + CELL * 0.44, CELL * 0.28, 3, 0, 0, 7); ctx.fill();
            drawArt(ctx, f.type, cx, cy - 1 + bob, CELL * (f.type === 'bit' ? 0.66 : 1.06) * Math.min(1, age * 5 + 0.3));
            if (f.max && f.type !== 'bit') {
                ctx.strokeStyle = Kit.rgba(def.color, 0.95); ctx.lineWidth = 2.4; ctx.lineCap = 'round';
                ctx.beginPath(); ctx.arc(cx, cy, CELL * 0.64, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, f.ttl / f.max)); ctx.stroke();
            }
            ctx.globalAlpha = 1;
        }

        drawPortal(p, color, spin) {
            const ctx = this.ctx, v = this.view(p), cx = (v.x + 0.5) * CELL, cy = (v.y + 0.5) * CELL;
            const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, CELL * 1.05);
            g.addColorStop(0, '#fff'); g.addColorStop(0.25, Kit.rgba(color, 0.9)); g.addColorStop(0.6, Kit.rgba(color, 0.45)); g.addColorStop(1, Kit.rgba(color, 0));
            ctx.fillStyle = g; ctx.fillRect(cx - CELL, cy - CELL, CELL * 2, CELL * 2);
            ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'round';
            for (let i = 0; i < 3; i++) {
                const a = this.t * 3 * spin + i * (Math.PI * 2 / 3), r = CELL * (0.62 - i * 0.12);
                ctx.beginPath(); ctx.arc(cx, cy, r, a, a + 1.6); ctx.stroke();
            }
            if (this.portals && this.portals.ttl < 4 && Math.floor(this.t * 6) % 2 === 0) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(cx - CELL / 2, cy - CELL / 2, CELL, CELL); }
        }

        // ── Panel / píldoras ────────────────────────────────
        updatePills() {
            const set = (id, v) => { this.root.querySelectorAll(`[data-pill="${id}"]`).forEach(el => { el.textContent = v; }); };
            set('score', formatNumber(Math.round(this.score)));
            set('length', String(this.snake.length));
            set('time', Nexus.util.formatTime(this.time));
        }
        updateSide() {
            const set = (id, v) => { const el = this.$('#' + id); if (el) el.textContent = v; };
            set('sn-combo', this.combo > 1 ? `🔥 ${this.combo}` : '–');
            const mu = this.mult();
            set('sn-mult', '×' + (Math.round(mu * 100) / 100).toString().replace('.', ','));
            set('sn-apples', this.stats.apples);
            set('sn-extra', this.mode.zone ? this.stats.zoneLevel : this.stats.kills);
            this.$('#sn-energy').style.width = this.energy + '%';
            const hop = this.$('#sn-btn-hop');
            hop.disabled = this.energy < HOP_COST || !this.mode.skills;
            hop.classList.toggle('ready', !hop.disabled);
            this.$('.sn-turbo').classList.toggle('on', this.turboOn);
            this.updateEffects();
        }
        updateEffects() {
            const chips = [];
            for (const k of Object.keys(FX_LABEL)) if (this.fx[k] > 0) chips.push(`<span class="ax-chip${k === 'confuse' ? ' hot' : ''}">${FX_LABEL[k]} · ${Math.ceil(this.fx[k])} s</span>`);
            if (this.turboOn) chips.push('<span class="ax-chip hot">⚡ Turbo</span>');
            if (this.mode.zone && this.zone.next !== Infinity && this.state === 'playing') chips.push(`<span class="ax-chip${this.zoneWarn() ? ' hot' : ''}">🔥 Lava en ${Math.max(0, Math.ceil(this.zone.next))} s</span>`);
            const html = chips.join('') || '<span class="ax-hint">Sin efectos activos</span>';
            const el = this.$('#sn-effects');
            if (el.innerHTML !== html) el.innerHTML = html;
        }
        tickPills(dt) {
            this._pt = (this._pt || 0) + dt;
            if (this._pt > 0.12) { this._pt = 0; this.updatePills(); this.updateSide(); }
        }
        updateRecords() {
            const gs = arcade.stats('snake');
            const ms = gs.byMode[this.mode.id];
            const el = this.$('#sn-best');
            if (el) el.textContent = ms ? formatNumber(ms.bestScore) : '0';
        }

        later(fn, ms) {
            const id = setTimeout(() => { this.timers.delete(id); if (!this.destroyed) fn(); }, ms);
            this.timers.add(id);
            return id;
        }

        destroy() {
            this._frame.destroy();
            if (this.run) this.run.stop();
            this.destroyed = true;
            this.loop.destroy();
            this.fit.destroy();
            document.removeEventListener('keydown', this.onKeyDown);
            document.removeEventListener('keyup', this.onKeyUp);
            if (this.unsubProgress) this.unsubProgress();
            this.timers.forEach(clearTimeout); this.timers.clear();
            if (this.resultModal) this.resultModal.close();
        }
    }

    const plugin = definePlugin({ snake: (root) => new SnakeGame(root) });
    return plugin;
})();
