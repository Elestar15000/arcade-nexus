/* ============================================================
   NEXUS ARCADE · games/foosball/logic.js
   Futbolín español (distribución clásica tipo «Tsunami»):
   por equipo, 4 barras: portero (1), defensas (2), medios (5) y
   delanteros (3). Sin nada de pantalla (se prueba en Node:
   tests/foosball_test.mjs).

   Campo visto desde arriba: 1000 × 560 unidades, porterías en
   x = 0 (equipo 0) y x = 1000 (equipo 1), boca de 150.
   Las personas manejan UNA barra cada vez (input.bar: la que está
   bajo el ratón o el dedo, o la elegida con el teclado): sólo esa
   sube y baja y chuta; las demás se quedan donde estaban. Levantar
   es un interruptor por barra: una barra levantada sigue levantada
   aunque se pase a otra. Sin input.bar (la CPU) todas las barras del
   equipo siguen la misma altura y chutan a la vez.
   Mantener = cargar (el pie va hacia atrás), soltar = golpe.
   La física (paso fijo de 1/600 s) trata cada pie como un
   rectángulo que se mueve: la velocidad del pie se transmite a la
   bola, así que chutar, parar, controlar o pasar en diagonal
   (moviendo la barra al golpear) sale de la propia física.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
(function () {
    'use strict';

    const W = 1000, H = 560, R = 9;
    const GOAL = 150, GY0 = H / 2 - GOAL / 2, GY1 = H / 2 + GOAL / 2;
    const DT = 1 / 600;
    const LEG = 36;                                 // largo de la pierna (radio del giro del pie)
    const FOOT_HX = 7, FOOT_HY = 10;                // medio ancho (x) y medio alto (y) del pie
    const BACK = -0.95, FWD = 1.15, RAISED = 1.45;  // ángulos (rad): atrás cargando, adelante tras el golpe, levantadas
    const MAX_BALL = 1700;
    const E_WALL = 0.72, E_FOOT = 0.42, MU = 0.38;

    // Barras (de izquierda a derecha). team 0 ataca hacia +x, team 1 hacia −x.
    const ROLES = {
        keeper: { n: 1, gap: 0, range: 92, name: 'Portero' },
        defense: { n: 2, gap: 220, range: 148, name: 'Defensas' },
        mid: { n: 5, gap: 104, range: 50, name: 'Medios' },
        attack: { n: 3, gap: 175, range: 83, name: 'Delanteros' }
    };
    const LAYOUT = [
        { team: 0, role: 'keeper', x: 50 }, { team: 0, role: 'defense', x: 185 }, { team: 1, role: 'attack', x: 310 },
        { team: 0, role: 'mid', x: 435 }, { team: 1, role: 'mid', x: 565 }, { team: 0, role: 'attack', x: 690 },
        { team: 1, role: 'defense', x: 815 }, { team: 1, role: 'keeper', x: 950 }
    ];
    // Paredes: laterales, fondos con la boca de gol y chaflanes en las esquinas (la bola nunca se queda atascada)
    const C = 34;
    const WALLS = [
        [C, 0, W - C, 0], [C, H, W - C, H],
        [0, C, 0, GY0], [0, GY1, 0, H - C], [W, C, W, GY0], [W, GY1, W, H - C],
        [0, C, C, 0], [W - C, 0, W, C], [0, H - C, C, H], [W - C, H, W, H - C],
        // Interior de las porterías
        [-46, GY0, 0, GY0], [-46, GY1, 0, GY1], [-46, GY0, -46, GY1],
        [W, GY0, W + 46, GY0], [W, GY1, W + 46, GY1], [W + 46, GY0, W + 46, GY1]
    ];

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const dirOf = (team) => (team === 0 ? 1 : -1);

    function rng(seed) {
        let a = (seed >>> 0) || 1;
        return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }

    /** Estado del giro (de una barra o del equipo): ángulo, velocidad angular, fase, carga y potencia. */
    const newSpin = () => ({ theta: 0, omega: 0, phase: 'idle', charge: 0, power: 0 });
    function makeBars() {
        return LAYOUT.map((l, i) => {
            const r = ROLES[l.role];
            const bases = [];
            for (let k = 0; k < r.n; k++) bases.push(H / 2 + (k - (r.n - 1) / 2) * r.gap);
            return { i, team: l.team, role: l.role, x: l.x, bases, range: r.range, off: 0, vy: 0, ...newSpin(), lock: false };
        });
    }

    /** Partido nuevo. opts: { target (goles para ganar), serve (equipo que saca primero), seed } */
    function newMatch(opts = {}) {
        const st = {
            bars: makeBars(),
            teams: [0, 1].map(t => ({ theta: 0, omega: 0, held: false, raise: false, charge: 0, phase: 'idle', power: 0 })),
            ball: { x: W / 2, y: H / 2, vx: 0, vy: 0, z: 1 },
            score: [0, 0], target: opts.target || 5,
            phase: 'serve', timer: 1.1, serveTo: opts.serve === 1 ? 1 : 0,
            time: 0, still: 0, last: null, shot: null, events: [],
            rand: rng(opts.seed || 1),
            stats: [0, 1].map(() => ({ shots: 0, maxShot: 0, keeperGoals: 0, ownGoals: 0, maxDeficit: 0, touches: 0 })),
            winner: -1
        };
        placeServe(st);
        return st;
    }
    /** Saque por el centro: la bola cae en medio campo y rueda hacia los medios de quien saca. */
    function placeServe(st) {
        const b = st.ball, r = st.rand;
        b.x = W / 2; b.y = H / 2 + (r() - 0.5) * 220; b.vx = 0; b.vy = 0; b.z = 1;
        st.phase = 'serve'; st.timer = 1.1; st.still = 0;
    }

    // ── Barras ──────────────────────────────────────────────
    /** Desplazamiento de la barra que pone una figura lo más cerca posible de la altura y. */
    function offsetFor(bar, y) {
        let best = 0, bd = Infinity;
        for (const base of bar.bases) {
            const o = clamp(y - base, -bar.range, bar.range), d = Math.abs(base + o - y) + Math.abs(o - bar.off) * 0.001;
            if (d < bd) { bd = d; best = o; }
        }
        return best;
    }
    // Alcance vertical del portero (para las rampas de su área)
    const KY0 = H / 2 - ROLES.keeper.range - FOOT_HY, KY1 = H / 2 + ROLES.keeper.range + FOOT_HY;
    const figY = (bar, k) => bar.bases[k] + bar.off;
    /** Pie de una figura (centro y velocidad) según el giro del equipo. */
    function foot(st, bar, k) {
        const t = st.teams[bar.team], d = dirOf(bar.team);
        const th = typeof bar.theta === 'number' ? bar.theta : t.theta, om = typeof bar.omega === 'number' ? bar.omega : t.omega;
        return { x: bar.x + d * Math.sin(th) * LEG, y: figY(bar, k), vx: d * Math.cos(th) * om * LEG, vy: bar.vy, down: Math.abs(th) < 1.2 };
    }

    /** Máquina del giro (de una barra o del equipo): cargar (hacia atrás) → golpe (hacia delante) → volver. */
    function spin(r, held, rest, dt, onShot) {
        if (r.phase === 'idle' || r.phase === 'charge') {
            if (held) {
                if (r.phase === 'idle') { r.phase = 'charge'; r.charge = 0; }
                r.charge = Math.min(1, r.charge + dt / 0.45);
                const target = BACK * Math.min(1, r.charge * 1.6);
                const mv = clamp(target - r.theta, -7 * dt, 7 * dt);
                r.theta += mv; r.omega = mv / dt;
            } else if (r.phase === 'charge') {
                // Soltar: golpe con la fuerza cargada
                r.phase = 'swing'; r.power = 0.35 + 0.65 * r.charge;
                if (onShot) onShot();
            } else {
                // Reposo o levantadas
                r.omega = clamp((rest - r.theta) * 14, -12, 12);
                r.theta += r.omega * dt;
            }
        }
        if (r.phase === 'swing') {
            r.omega = 14 + 24 * r.power;
            r.theta += r.omega * dt;
            if (r.theta >= FWD) { r.theta = FWD; r.phase = 'recover'; }
        } else if (r.phase === 'recover') {
            r.omega = -9;
            r.theta += r.omega * dt;
            if (r.theta <= 0) { r.theta = 0; r.omega = 0; r.phase = 'idle'; r.charge = 0; }
        }
    }
    const fixBar = (bar) => { if (typeof bar.theta !== 'number') Object.assign(bar, newSpin(), { lock: false }); };
    /** Mueve una barra hacia la altura que pone una figura en y. */
    /** Mueve la barra hacia su objetivo: off (desplazamiento de la barra entera, personas) o y (una figura a esa altura, CPU). */
    function slide(bar, y, speed, dt, off) {
        const target = typeof off === 'number' && Number.isFinite(off) ? clamp(off, -bar.range, bar.range) : typeof y === 'number' ? offsetFor(bar, y) : bar.off;
        const d = target - bar.off, step = speed * dt;
        const mv = Math.abs(d) <= step ? d : Math.sign(d) * step;
        bar.off += mv; bar.vy = mv / dt;
    }

    /**
     * Aplica el mando de un equipo: { off (desplazamiento de la barra activa: personas) o y (altura objetivo: CPU), kick (mantener/soltar), raise, speed (u/s máx.), bar (índice de la barra activa) }.
     * Con bar: sólo esa barra se mueve y chuta, y raise (al pulsarlo) levanta o baja esa barra, que se queda así aunque se cambie de barra.
     * Sin bar (CPU): todas las barras siguen y, chutan a la vez y raise las levanta mientras se mantiene.
     */
    function control(st, team, input, dt) {
        const t = st.teams[team], speed = (input && input.speed) || 2600;
        const held = !!(input && input.kick), raise = !!(input && input.raise);
        const own = st.bars.filter(b => b.team === team);
        own.forEach(fixBar);
        const shot = () => { st.stats[team].shots++; };
        const active = input && typeof input.bar === 'number' && st.bars[input.bar] && st.bars[input.bar].team === team ? st.bars[input.bar] : null;
        if (!active) {
            // Todo el equipo a la vez (CPU): un único giro para todas las barras
            for (const bar of own) slide(bar, input && input.y, speed, dt);
            spin(t, held, raise ? RAISED : 0, dt, shot);
            for (const bar of own) { bar.theta = t.theta; bar.omega = t.omega; bar.phase = t.phase; bar.charge = t.charge; bar.power = t.power; bar.lock = false; }
            t.prevRaise = raise;
            return;
        }
        // Una barra cada vez (personas)
        for (const bar of own) { if (bar === active) slide(bar, input.y, speed, dt, input.off); else bar.vy = 0; }
        if (raise && !t.prevRaise && active.phase !== 'swing') active.lock = !active.lock;     // levantar / bajar esa barra
        t.prevRaise = raise;
        if (held && active.lock) active.lock = false;                                       // chutar con una barra levantada la baja
        for (const bar of own) {
            const on = bar === active;
            if (!on && bar.phase === 'charge') { bar.phase = 'idle'; bar.charge = 0; }        // al cambiar de barra se suelta sin chutar
            spin(bar, on && held, bar.lock ? RAISED : 0, dt, shot);
        }
        // El estado del equipo refleja la barra activa (marcador de carga, IA, etc.)
        t.theta = active.theta; t.omega = active.omega; t.phase = active.phase; t.charge = active.charge; t.power = active.power;
        t.bar = active.i;
    }

    // ── Bola ────────────────────────────────────────────────
    function wallCollide(st, b) {
        for (const s of WALLS) {
            const ex = s[2] - s[0], ey = s[3] - s[1], len2 = ex * ex + ey * ey;
            let u = ((b.x - s[0]) * ex + (b.y - s[1]) * ey) / len2; u = u < 0 ? 0 : u > 1 ? 1 : u;
            const px = s[0] + ex * u, py = s[1] + ey * u, dx = b.x - px, dy = b.y - py, d2 = dx * dx + dy * dy;
            if (d2 >= R * R || d2 === 0) continue;
            const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny;
            b.x = px + nx * (R + 0.01); b.y = py + ny * (R + 0.01);
            if (vn < 0) { b.vx -= (1 + E_WALL) * vn * nx; b.vy -= (1 + E_WALL) * vn * ny; if (-vn > 120) st.events.push({ k: 'wall', v: Math.min(1, -vn / 1200) }); }
        }
    }
    function footCollide(st, b, bar, k) {
        const f = foot(st, bar, k);
        if (!f.down) return;
        // Al chutar, las barras propias que quedan por delante de la bola se levantan solas (no tapan el tiro ni el pase)
        const tp = bar.phase || st.teams[bar.team].phase;
        const teamKick = st.bars.some(o => o.team === bar.team && (o.phase === 'swing' || o.phase === 'recover'));
        if (teamKick && dirOf(bar.team) * (bar.x - b.x) > LEG + FOOT_HX + R) return;
        const cx = clamp(b.x, f.x - FOOT_HX, f.x + FOOT_HX), cy = clamp(b.y, f.y - FOOT_HY, f.y + FOOT_HY);
        let dx = b.x - cx, dy = b.y - cy, d2 = dx * dx + dy * dy;
        if (d2 >= R * R) return;
        let nx, ny, d;
        if (d2 < 1e-6) {
            // Centro dentro del pie: se saca por el lado más corto
            const ox = FOOT_HX - Math.abs(b.x - f.x), oy = FOOT_HY - Math.abs(b.y - f.y);
            if (ox < oy) { nx = Math.sign(b.x - f.x) || dirOf(bar.team); ny = 0; d = -ox; } else { nx = 0; ny = Math.sign(b.y - f.y) || 1; d = -oy; }
        } else { d = Math.sqrt(d2); nx = dx / d; ny = dy / d; }
        // Al volver tras el chut, el pie pasa por encima de la bola en vez de arrastrarla hacia atrás
        if (tp === 'recover' && dirOf(bar.team) * nx < -0.3) return;
        b.x += nx * (R - d + 0.01); b.y += ny * (R - d + 0.01);
        const rvx = b.vx - f.vx, rvy = b.vy - f.vy, vn = rvx * nx + rvy * ny;
        if (vn >= 0) return;
        // De lado (la barra empuja la bola al moverse) el choque es blando: sin «bombeo» entre dos figuras
        const side = Math.abs(ny) > 0.8, e = side ? 0.12 : E_FOOT;
        b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
        const cap = Math.min(Math.abs(f.vy), 620) + 120;
        if (side && Math.abs(b.vy) > cap) b.vy = Math.sign(b.vy) * cap;
        // El pie es redondeado: empujada de lado, la bola resbala hacia delante o hacia atrás y se suelta
        if (side) b.vx += (Math.sign(b.x - f.x) || dirOf(bar.team)) * 70;
        // Rozamiento del pie: mover la barra al golpear arrastra la bola de lado (tiros y pases cruzados)
        const tvx = rvx - vn * nx, tvy = rvy - vn * ny;
        b.vx -= tvx * MU; b.vy -= tvy * MU;
        // Bola que llega flojita a una figura quieta: se queda controlada
        const sp = Math.hypot(b.vx, b.vy);
        if (sp > MAX_BALL) { b.vx *= MAX_BALL / sp; b.vy *= MAX_BALL / sp; }
        const team = bar.team, s = st.stats[team], spd = Math.hypot(b.vx, b.vy);
        const kick = (bar.phase || st.teams[team].phase) === 'swing';
        st.last = { team, role: bar.role, kick, speed: spd, t: st.time };
        s.touches++;
        if (kick) { s.maxShot = Math.max(s.maxShot, spd); st.shot = { team, role: bar.role, speed: spd, t: st.time }; }
        st.events.push({ k: kick ? 'kick' : 'touch', v: Math.min(1, -vn / 1200), team });
    }

    /** Avanza el partido dt segundos con los mandos de los dos equipos. */
    function step(st, dt, inputs) {
        st.events.length = 0;
        if (st.phase === 'over') return st;
        st.time += dt;
        if (st.phase === 'serve' || st.phase === 'goal') {
            st.timer -= dt;
            for (let t = 0; t < 2; t++) control(st, t, inputs[t], dt);
            if (st.timer <= 0) {
                if (st.phase === 'goal') { placeServe(st); return st; }
                // Cae la bola: rueda hacia los medios de quien saca
                const b = st.ball, toward = st.serveTo === 0 ? -1 : 1;
                b.vx = toward * (150 + st.rand() * 60); b.vy = (st.rand() - 0.5) * 120; b.z = 0;
                st.phase = 'live'; st.events.push({ k: 'serve' });
            }
            return st;
        }
        let acc = dt;
        while (acc > 1e-9) {
            const h = Math.min(DT, acc); acc -= h;
            for (let t = 0; t < 2; t++) control(st, t, inputs[t], h);
            const b = st.ball;
            b.x += b.vx * h; b.y += b.vy * h;
            // Rozamiento y peraltes junto a las bandas y detrás de los porteros (la bola vuelve al juego)
            const sp = Math.hypot(b.vx, b.vy);
            if (sp > 0) { const dec = (55 + 0.32 * sp) * h, k = sp <= dec ? 0 : (sp - dec) / sp; b.vx *= k; b.vy *= k; }
            if (b.y < 26) b.vy += 140 * h; else if (b.y > H - 26) b.vy -= 140 * h;
            // Campo con hoyos suaves bajo cada barra (como los futbolines españoles): la bola lenta cae hacia la barra más cercana
            if (sp < 140) {
                // El hoyo está justo delante de los pies de cada barra (donde se puede chutar)
                let nd = Infinity;
                for (const bar of st.bars) { const dd = bar.x + dirOf(bar.team) * 20 - b.x; if (Math.abs(dd) < Math.abs(nd)) nd = dd; }
                if (Math.abs(nd) > 4) b.vx += Math.sign(nd) * 110 * h;
            }
            // Rampas a los lados del portero: la bola que queda fuera de su alcance vuelve hacia el centro
            if (((b.x < 130 && b.x > 64) || (b.x > W - 130 && b.x < W - 64)) && (b.y < KY0 || b.y > KY1)) b.vy += (b.y < H / 2 ? 170 : -170) * h;
            if ((b.y < GY0 || b.y > GY1) && b.x < 46) b.vx += 300 * h;
            else if ((b.y < GY0 || b.y > GY1) && b.x > W - 46) b.vx -= 300 * h;
            for (const bar of st.bars) {
                if (Math.abs(b.x - bar.x) > LEG + FOOT_HX + R + 2) continue;
                for (let k = 0; k < bar.bases.length; k++) footCollide(st, b, bar, k);
            }
            wallCollide(st, b);   // las paredes, al final: una figura nunca mete la bola dentro de la banda
            // ¡Gol!
            if (b.x < -R - 2 || b.x > W + R + 2) { goal(st, b.x < 0 ? 1 : 0); return st; }
        }
        // Bola muerta (parada donde ninguna figura llega): saque neutral
        const b = st.ball;
        if (Math.hypot(b.vx, b.vy) < 18) {
            st.still += dt;
            const reach = st.bars.some(bar => Math.abs(b.x - bar.x) < LEG + FOOT_HX + R - 2 &&
                bar.bases.some(base => Math.abs(b.y - base) < bar.range + FOOT_HY + R - 2));
            if ((!reach && st.still > 2.2) || st.still > 6) { st.serveTo = st.rand() < 0.5 ? 0 : 1; placeServe(st); st.events.push({ k: 'dead' }); }
        } else st.still = 0;
        return st;
    }

    function goal(st, team) {
        st.score[team]++;
        const other = 1 - team, l = st.last;
        // Tiro propio reciente (aunque luego rebote en un rival): gol de quien chutó. Si no, y la tocó el rival: en propia meta
        const sh = st.shot && st.shot.team === team && st.time - st.shot.t < 1.6 ? st.shot : null;
        const own = !sh && !!(l && l.team !== team), keeper = !!(sh && sh.role === 'keeper');
        if (keeper) st.stats[team].keeperGoals++;
        if (own) st.stats[other].ownGoals++;
        st.stats[other].maxDeficit = Math.max(st.stats[other].maxDeficit, st.score[team] - st.score[other]);
        st.events.push({ k: 'goal', team, own, keeper, role: sh ? sh.role : own ? null : (l && l.role), speed: sh ? sh.speed : 0 });
        st.shot = null;
        st.serveTo = other;
        const b = st.ball; b.vx = 0; b.vy = 0;
        if (st.score[team] >= st.target) { st.phase = 'over'; st.winner = team; return; }
        st.phase = 'goal'; st.timer = 1.6;
    }

    /**
     * Barra activa de una persona: la propia más cercana a x (posición del ratón o del dedo en el campo);
     * con role, la de ese puesto; sin nada, la propia que mejor llega a la bola (teclado).
     */
    function activeBar(st, team, o = {}) {
        const own = st.bars.filter(b => b.team === team);
        if (o.role) { const r = own.find(b => b.role === o.role); if (r) return r.i; }
        if (typeof o.x === 'number') return own.reduce((a, b) => (Math.abs(b.x - o.x) < Math.abs(a.x - o.x) ? b : a)).i;
        const b = st.ball, d = dirOf(team);
        // La barra propia que tiene la bola delante (o encima) y más cerca
        const cand = own.filter(bar => d * (b.x - bar.x) > -(FOOT_HX + R + 6));
        const pool = cand.length ? cand : own;
        return pool.reduce((a, c) => (Math.abs(c.x - b.x) < Math.abs(a.x - b.x) ? c : a)).i;
    }

    // ── CPU ─────────────────────────────────────────────────
    const LEVELS = {
        easy: { speed: 650, delay: 0.24, noise: 20, predict: 0, aim: 0, charge: [0.05, 0.35], react: 0.55, tap: 0.4 },
        normal: { speed: 1050, delay: 0.15, noise: 11, predict: 0.6, aim: 0.4, charge: [0.25, 0.7], react: 0.8, tap: 0.7 },
        hard: { speed: 1400, delay: 0.09, noise: 5, predict: 1, aim: 0.6, charge: [0.5, 1], react: 0.92, tap: 0.9 },
        master: { speed: 2000, delay: 0.045, noise: 2, predict: 1, aim: 1, charge: [0.7, 1], react: 1, tap: 1 }
    };
    /** Altura y de la bola cuando llegue a x (rebotando en las bandas), o null si no va hacia allí. */
    function predictY(b, x) {
        if (Math.abs(b.vx) < 30 || Math.sign(x - b.x) !== Math.sign(b.vx)) return null;
        const t = (x - b.x) / b.vx;
        if (t > 1.5) return null;
        let y = b.y + b.vy * t;
        const lo = R, hi = H - R, span = hi - lo;
        y = (y - lo) % (2 * span); if (y < 0) y += 2 * span;
        return lo + (y > span ? 2 * span - y : y);
    }
    /**
     * Mando de la CPU para un equipo. mem: estado propio entre llamadas ({} al empezar). rand: azar.
     * Devuelve { y, kick, raise, speed }.
     */
    function ai(st, team, level, mem, dt, rand = Math.random) {
        const L = LEVELS[level] || LEVELS.normal, d = dirOf(team);
        mem.hist = mem.hist || []; mem.t = (mem.t || 0) + dt;
        const b0 = st.ball;
        mem.hist.push({ t: mem.t, x: b0.x, y: b0.y, vx: b0.vx, vy: b0.vy });
        while (mem.hist.length > 2 && mem.hist[1].t <= mem.t - L.delay) mem.hist.shift();
        const b = mem.hist[0];
        if (mem.noiseT === undefined || mem.t > mem.noiseT) { mem.noise = (rand() * 2 - 1) * L.noise; mem.noiseT = mem.t + 0.4 + rand() * 0.5; }
        if (st.phase !== 'live') { mem.kick = false; mem.charging = 0; return { y: H / 2 + mem.noise, kick: false, speed: L.speed }; }
        const own = st.bars.filter(bar => bar.team === team);
        // Barra que recibirá la bola: la siguiente en la dirección en la que viaja (o la más cercana si está parada)
        let y = b.y;
        const moving = Math.abs(b.vx) > 60;
        if (moving && L.predict > 0) {
            const toward = Math.sign(b.vx);
            const next = own.filter(bar => Math.sign(bar.x - b.x) === toward).sort((p, q) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x))[0];
            if (next) { const py = predictY(b, next.x - toward * 14); if (py !== null) y = b.y + (py - b.y) * L.predict; }
        }
        // Barra con la bola a tiro (delante del pie)
        let shooter = null;
        for (const bar of own) {
            const ahead = d * (b0.x - bar.x);
            if (ahead < 3 || ahead > 34) continue;
            for (let k = 0; k < bar.bases.length; k++) if (Math.abs(figY(bar, k) - b0.y) < FOOT_HY + R + 1) shooter = bar;
        }
        // Bola lenta justo detrás de una barra propia: apartar las figuras para que ruede hasta delante del pie
        if (!shooter) {
            const slowB = Math.hypot(b0.vx, b0.vy) < 160;
            for (const bar of own) {
                const ahead = d * (b0.x - bar.x);
                if ((slowB || bar.role === 'keeper') && ahead < 3 && ahead > -(FOOT_HX + R + 60)) {
                    // Se aparta la figura más cercana hacia su propio lado (sin arrastrar la bola)
                    let fy = figY(bar, 0);
                    for (let k = 1; k < bar.bases.length; k++) if (Math.abs(figY(bar, k) - b0.y) < Math.abs(fy - b0.y)) fy = figY(bar, k);
                    let s = Math.sign(fy - b0.y) || 1;
                    if ((s < 0 && fy - 40 < R) || (s > 0 && fy + 40 > H - R)) s = -s;
                    y = b0.y + s * 40; break;
                }
            }
        }
        // Bola que viene rápida hacia nuestra portería: tapar (sin apuntar ni cargar el tiro)
        const incoming = d * b0.vx < -200;
        if (incoming && L.predict > 0) {
            const nxt = own.filter(bar => d * (b0.x - bar.x) > 0).sort((p, q) => d * (p.x - q.x) * -1)[0];
            if (nxt) { const py = predictY(b, nxt.x); if (py !== null) y = b.y + (py - b.y) * L.predict; }
        }
        // Apuntar: golpear la bola un poco por arriba o por abajo para que salga hacia la portería (y lejos del portero)
        if (L.aim > 0 && shooter && !incoming) {
            const gx = team === 0 ? W : 0;
            const keeper = st.bars.find(bar => bar.team !== team && bar.role === 'keeper');
            const ky = figY(keeper, 0);
            let gy = H / 2;
            if (L.aim >= 0.8) gy = ky > H / 2 ? GY0 + 22 : GY1 - 22;
            const want = (gy - b0.y) / Math.max(80, Math.abs(gx - b0.x));
            y = b0.y - clamp(want * 26, -8, 8) * L.aim;
        }
        // Chutar
        if (shooter && !mem.charging && st.teams[team].phase === 'idle') {
            const slow = Math.hypot(b0.vx, b0.vy) < 260;
            const close = d * (b0.x - shooter.x) < 18;
            if (incoming) { if (close && rand() < L.tap * 0.6) mem.charging = 0.02; }
            else if (rand() < L.react) {
                if (slow && rand() < 0.85) mem.charging = L.charge[0] + rand() * (L.charge[1] - L.charge[0]);
                else if (rand() < L.tap) mem.charging = 0.02;
            }
        }
        let kick = false;
        if (mem.charging) {
            kick = true;
            if (st.teams[team].charge >= mem.charging || !shooter) {
                kick = false; mem.charging = 0;
                // Tiro cruzado: al soltar, la barra se mueve hacia donde se quiere mandar la bola
                if (L.aim > 0 && shooter) {
                    const gx = team === 0 ? W : 0, keeper = st.bars.find(bar => bar.team !== team && bar.role === 'keeper'), ky = figY(keeper, 0);
                    const gy = L.aim >= 0.8 ? (ky > H / 2 ? GY0 + 24 : GY1 - 24) : H / 2 + (rand() - 0.5) * GOAL * 0.6;
                    const ratio = (gy - b0.y) / Math.max(120, Math.abs(gx - b0.x));
                    mem.sweep = { dy: clamp(ratio * 2.4, -1, 1) * 120 * L.aim, until: mem.t + 0.12, y0: b0.y };
                }
            }
        }
        if (mem.sweep && mem.t < mem.sweep.until) y = mem.sweep.y0 + mem.sweep.dy;
        else mem.sweep = null;
        // Levantar los delanteros si la bola viene desde atrás propia y la tapan (sólo los mejores niveles)
        return { y: clamp(y + mem.noise, R, H - R), kick, raise: false, speed: L.speed };
    }

    Nexus.games.foosballLogic = {
        W, H, R, GOAL, GY0, GY1, DT, LEG, FOOT_HX, FOOT_HY, BACK, FWD, RAISED, ROLES, LAYOUT, WALLS, LEVELS, MAX_BALL,
        rng, newMatch, placeServe, step, control, offsetFor, figY, foot, predictY, ai, dirOf, activeBar
    };
})();

export const foosballLogic = Nexus.games.foosballLogic;
