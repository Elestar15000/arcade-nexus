/* ============================================================
   NEXUS ARCADE · games/chapas/logic.js
   Fútbol chapas: física, reglas y CPU, sin nada de pantalla
   (se prueba en Node: tests/chapas_test.mjs).

   Campo de 1000 × 600 unidades con dos porterías de 180 de boca
   y 46 de fondo. Cada equipo tiene 5 chapas (radio 27, masa 1) y
   hay un balón (radio 13, masa 0,42). Por turnos: quien juega
   lanza UNA chapa; cuando todo se para, juega el rival. Gol si el
   balón cruza entera la línea de gol; saca de centro quien lo
   recibe. Las chapas no pueden entrar en las porterías.
   Física con paso fijo de 1/300 s (determinista en los dos
   navegadores): rozamiento, choques elásticos con masas y paredes
   como segmentos (los postes son sus extremos).
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
(function () {
    'use strict';

    const W = 1000, H = 600, RC = 27, RB = 13;
    const GW = 180, GD = 46, GY0 = (H - GW) / 2, GY1 = (H + GW) / 2, MID_X = W / 2, MID_Y = H / 2;
    const CIRCLE = 90;                               // radio del círculo central
    const DT = 1 / 300;
    const MIN_SPEED = 140, MAX_SPEED = 2300, CURVE = 1.25;
    const M_CAP = 1, M_BALL = 0.42;
    const E_CAPS = 0.86, E_BALL = 0.9, E_WALL_CAP = 0.62, E_WALL_BALL = 0.8;
    const FR = { cap: [560, 0.6], ball: [330, 0.85] };   // deceleración: base + parte proporcional a la velocidad
    const STOP = 4;
    const N = 5, BALL = 2 * N;                       // índices: 0–4 equipo 0, 5–9 equipo 1, 10 balón
    const GOAL_TAIL = 1.1;                           // segundos que sigue la jugada tras un gol (el balón en la red)

    // Paredes. walls: para todo; capLine: la boca de las porterías, sólo para las chapas.
    const WALLS = [], CAP_LINES = [];
    const seg = (arr, x1, y1, x2, y2, net = false) => arr.push({ x1, y1, x2, y2, net });
    seg(WALLS, 0, 0, W, 0); seg(WALLS, 0, H, W, H);
    seg(WALLS, 0, 0, 0, GY0); seg(WALLS, 0, GY1, 0, H); seg(WALLS, W, 0, W, GY0); seg(WALLS, W, GY1, W, H);
    // Redes (fondo y laterales de cada portería)
    // (la red amortigua: el balón no vuelve a salir)
    seg(WALLS, -GD, GY0, 0, GY0, true); seg(WALLS, -GD, GY1, 0, GY1, true); seg(WALLS, -GD, GY0, -GD, GY1, true);
    seg(WALLS, W, GY0, W + GD, GY0, true); seg(WALLS, W, GY1, W + GD, GY1, true); seg(WALLS, W + GD, GY0, W + GD, GY1, true);
    seg(CAP_LINES, 0, GY0, 0, GY1); seg(CAP_LINES, W, GY0, W, GY1);

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const team = (i) => (i < N ? 0 : i < BALL ? 1 : -1);
    const capsOf = (t) => (t === 0 ? [0, 1, 2, 3, 4] : [5, 6, 7, 8, 9]);
    /** Hacia dónde ataca cada equipo: el 0 a la derecha, el 1 a la izquierda. */
    const dirOf = (t) => (t === 0 ? 1 : -1);
    const goalX = (t) => (t === 0 ? W : 0);            // portería que ataca el equipo t

    // ── Alineación ──────────────────────────────────────────
    /** Formación 1-2-1-1 (portero, dos defensas, un medio y un delantero). kick: el equipo que saca. */
    function formation(kick) {
        const out = [];
        for (const t of [0, 1]) {
            const pts = [[58, MID_Y], [205, 175], [205, 425], [340, MID_Y], [t === kick ? MID_X - RC - RB - 12 : MID_X - CIRCLE - RC - 8, MID_Y]];
            for (const [x, y] of pts) out.push({ x: t === 0 ? x : W - x, y, vx: 0, vy: 0 });
        }
        // Delantero del equipo que no saca: un poco abierto para no taparle la salida al rival
        const fw = out[kick === 0 ? 9 : 4]; fw.y = MID_Y + (kick === 0 ? 70 : -70);
        out.push({ x: MID_X, y: MID_Y, vx: 0, vy: 0 });
        return out;
    }

    /** Partida nueva. target: goles para ganar. kick: quién saca primero. */
    function newGame(kick = 0, target = 3) {
        return { b: formation(kick), turn: kick, kick, score: [0, 0], target: clamp(target | 0, 1, 9), shots: 0, over: false, winner: -1, reason: '', last: null };
    }
    const cloneBodies = (b) => b.map(p => ({ x: p.x, y: p.y, vx: 0, vy: 0 }));

    // ── Simulación ──────────────────────────────────────────
    function speedOf(p) { return MIN_SPEED + Math.pow(clamp(p, 0, 1), CURVE) * (MAX_SPEED - MIN_SPEED); }
    /** Prepara un lanzamiento: shot = { i (chapa 0–9), a (rad), p (0–1) }. */
    function createSim(bodies, shot) {
        const b = cloneBodies(bodies);
        const c = b[shot.i], v = speedOf(shot.p);
        c.vx = Math.cos(shot.a) * v; c.vy = Math.sin(shot.a) * v;
        return { b, t: 0, done: false, goal: -1, goalT: 0, shooter: shot.i,
            ev: { hits: [], kicks: [], walls: [], ballWalls: 0, ballWallsBeforeGoal: 0, touchedBy: [], firstTouch: -1, lastTouch: -1 } };
    }
    const radius = (i) => (i === BALL ? RB : RC);
    const mass = (i) => (i === BALL ? M_BALL : M_CAP);

    function friction(p, i, dt) {
        const sp = Math.hypot(p.vx, p.vy); if (!sp) return;
        const f = i === BALL ? FR.ball : FR.cap;
        const dec = (f[0] + f[1] * sp) * dt;
        if (sp <= dec || sp < STOP) { p.vx = 0; p.vy = 0; return; }
        const k = (sp - dec) / sp; p.vx *= k; p.vy *= k;
    }
    function wallList(sim, i, list) {
        const p = sim.b[i], r = radius(i), e = i === BALL ? E_WALL_BALL : E_WALL_CAP;
        for (const s of list) {
            const ex = s.x2 - s.x1, ey = s.y2 - s.y1, len2 = ex * ex + ey * ey;
            let t = ((p.x - s.x1) * ex + (p.y - s.y1) * ey) / len2; t = t < 0 ? 0 : t > 1 ? 1 : t;
            const px = s.x1 + ex * t, py = s.y1 + ey * t, dx = p.x - px, dy = p.y - py, d2 = dx * dx + dy * dy;
            if (d2 >= r * r) continue;
            let nx, ny, d = Math.sqrt(d2);
            if (d < 1e-6) {
                // Centro sobre la pared: se empuja hacia dentro del campo
                nx = ey ? (p.x < MID_X ? 1 : -1) : 0; ny = ey ? 0 : (p.y < MID_Y ? 1 : -1);
                if (list === CAP_LINES) { nx = p.x < MID_X ? 1 : -1; ny = 0; }
                d = 0;
            } else { nx = dx / d; ny = dy / d; }
            p.x = px + nx * (r + 0.01); p.y = py + ny * (r + 0.01);
            const vn = p.vx * nx + p.vy * ny;
            if (vn >= 0) continue;
            // La red sólo frena si se toca desde dentro de la portería (por fuera, los laterales hacen de valla)
            const net = s.net && (p.x < 0 || p.x > W);
            p.vx -= (1 + (net ? 0.1 : e)) * vn * nx; p.vy -= (1 + (net ? 0.1 : e)) * vn * ny;
            const damp = net ? 0.45 : 0.985; p.vx *= damp; p.vy *= damp;
            sim.ev.walls.push(Math.min(1, -vn / 1400));
            if (i === BALL) sim.ev.ballWalls++;
        }
    }
    function collide(sim, i, k) {
        const a = sim.b[i], b = sim.b[k], ra = radius(i), rb = radius(k), min = ra + rb;
        const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
        if (d2 >= min * min) return;
        const d = Math.sqrt(d2) || 1e-6, nx = d2 ? dx / d : 1, ny = d2 ? dy / d : 0;
        const ma = mass(i), mb = mass(k), im = 1 / ma + 1 / mb, over = (min - d) + 0.01;
        a.x -= nx * over * (1 / ma) / im; a.y -= ny * over * (1 / ma) / im;
        b.x += nx * over * (1 / mb) / im; b.y += ny * over * (1 / mb) / im;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) return;
        const e = k === BALL || i === BALL ? E_BALL : E_CAPS;
        const j = (1 + e) * rel / im;
        a.vx -= j * nx / ma; a.vy -= j * ny / ma; b.vx += j * nx / mb; b.vy += j * ny / mb;
        if (k === BALL) {
            sim.ev.kicks.push(Math.min(1, rel / 1800));
            if (sim.goal < 0) { if (sim.ev.firstTouch < 0) sim.ev.firstTouch = i; sim.ev.lastTouch = i; sim.ev.touchedBy.push(i); }
        } else sim.ev.hits.push(Math.min(1, rel / 1800));
    }

    /** Avanza un paso fijo. Devuelve true cuando la jugada ha terminado. */
    function step(sim) {
        if (sim.done) return true;
        const b = sim.b;
        for (const p of b) { if (p.vx || p.vy) { p.x += p.vx * DT; p.y += p.vy * DT; } }
        for (let i = 0; i <= BALL; i++) for (let k = i + 1; k <= BALL; k++) collide(sim, i, k);
        for (let i = 0; i <= BALL; i++) {
            wallList(sim, i, WALLS);
            if (i !== BALL) wallList(sim, i, CAP_LINES);
        }
        // Red de seguridad: nada se escapa del campo (ni de las porterías)
        for (let i = 0; i <= BALL; i++) {
            const p = b[i], r = radius(i), inGoal = i === BALL && p.y > GY0 && p.y < GY1;
            const minX = inGoal ? -GD + r : r, maxX = inGoal ? W + GD - r : W - r;
            if (p.x < minX) { p.x = minX; p.vx = Math.abs(p.vx) * 0.5; }
            if (p.x > maxX) { p.x = maxX; p.vx = -Math.abs(p.vx) * 0.5; }
            if (p.y < r) { p.y = r; p.vy = Math.abs(p.vy) * 0.5; }
            if (p.y > H - r) { p.y = H - r; p.vy = -Math.abs(p.vy) * 0.5; }
        }
        const ball = b[BALL];
        if (sim.goal < 0 && ball.y > GY0 && ball.y < GY1) {
            if (ball.x < -RB) { sim.goal = 1; sim.goalT = sim.t; sim.ev.ballWallsBeforeGoal = sim.ev.ballWalls; }
            else if (ball.x > W + RB) { sim.goal = 0; sim.goalT = sim.t; sim.ev.ballWallsBeforeGoal = sim.ev.ballWalls; }
        }
        let moving = false;
        for (let i = 0; i <= BALL; i++) { friction(b[i], i, DT); if (b[i].vx || b[i].vy) moving = true; }
        sim.t += DT;
        if (!moving || sim.t > 30 || (sim.goal >= 0 && sim.t - sim.goalT > GOAL_TAIL)) {
            sim.done = true; for (const p of b) { p.vx = 0; p.vy = 0; }
        }
        return sim.done;
    }
    function run(sim) { while (!step(sim)) { /* nada */ } return sim; }

    // ── Reglas ──────────────────────────────────────────────
    /**
     * Aplica una jugada terminada al estado. Devuelve { goal (equipo que marca o −1), own, win, long, bank }.
     * Tras un gol se vuelve a alinear y saca quien lo ha recibido.
     */
    function judge(st, sim) {
        const shooter = team(sim.shooter);
        const out = { goal: sim.goal, own: false, win: false, long: false, bank: false, touched: sim.ev.firstTouch >= 0 };
        st.shots++;
        st.last = { i: sim.shooter, goal: sim.goal };
        if (sim.goal >= 0) {
            st.score[sim.goal]++;
            out.own = sim.goal !== shooter;
            // Gol desde campo propio: la chapa lanzada salió de su mitad
            out.bank = sim.ev.ballWallsBeforeGoal > 0;
            if (st.score[sim.goal] >= st.target) { st.over = true; st.winner = sim.goal; st.reason = 'goals'; out.win = true; }
            const conceded = 1 - sim.goal;
            st.kick = conceded;
            st.b = formation(conceded);
            st.turn = conceded;
        } else {
            st.b = sim.b.map(p => ({ x: p.x, y: p.y, vx: 0, vy: 0 }));
            st.turn = 1 - st.turn;
        }
        return out;
    }
    /** Turno perdido por tiempo (online). */
    function skipTurn(st) { st.turn = 1 - st.turn; st.shots++; }

    // ── Geometría ───────────────────────────────────────────
    /** ¿Está libre el segmento (x1,y1)→(x2,y2) para un disco de radio rad? (salta los índices de skip) */
    function segClear(b, x1, y1, x2, y2, skip, rad) {
        const ex = x2 - x1, ey = y2 - y1, len2 = ex * ex + ey * ey || 1;
        for (let i = 0; i <= BALL; i++) {
            if (skip.includes(i)) continue;
            const p = b[i], rr = rad + radius(i) - 1;
            let t = ((p.x - x1) * ex + (p.y - y1) * ey) / len2; t = t < 0 ? 0 : t > 1 ? 1 : t;
            if ((p.x - x1 - ex * t) ** 2 + (p.y - y1 - ey * t) ** 2 < rr * rr) return false;
        }
        return true;
    }
    /** Primer choque de una chapa lanzada en línea recta: { i (cuerpo) | wall, t, x, y } (para la guía). */
    function traceAim(b, i, a) {
        const s = b[i], dx = Math.cos(a), dy = Math.sin(a);
        let best = { t: Infinity };
        for (let k = 0; k <= BALL; k++) {
            if (k === i) continue;
            const p = b[k], rr = RC + radius(k), ox = p.x - s.x, oy = p.y - s.y, proj = ox * dx + oy * dy;
            if (proj <= 0) continue;
            const perp2 = ox * ox + oy * oy - proj * proj; if (perp2 > rr * rr) continue;
            const t = proj - Math.sqrt(rr * rr - perp2);
            if (t < best.t) best = { i: k, t, x: s.x + dx * t, y: s.y + dy * t };
        }
        const tx = dx > 0 ? (W - RC - s.x) / dx : dx < 0 ? (RC - s.x) / dx : Infinity;
        const ty = dy > 0 ? (H - RC - s.y) / dy : dy < 0 ? (RC - s.y) / dy : Infinity;
        const tw = Math.min(tx, ty);
        if (tw < best.t) return { wall: true, t: tw, x: s.x + dx * tw, y: s.y + dy * tw };
        return best;
    }

    // ── CPU ─────────────────────────────────────────────────
    const LEVELS = {
        easy: { err: 0.13, perr: 0.3, sims: 6, reply: 0, think: 0 },
        normal: { err: 0.04, perr: 0.12, sims: 16, reply: 0, think: 1 },
        hard: { err: 0.012, perr: 0.05, sims: 50, reply: 0, think: 1 },
        master: { err: 0.005, perr: 0.025, sims: 60, reply: 5, think: 1 }
    };
    /** Velocidad aproximada que necesita la chapa para recorrer d y llegar a «llegada». */
    function powerFor(d, arrive) {
        const f = FR.cap, v = arrive + (f[0] + f[1] * arrive) * 0 + Math.sqrt(arrive * arrive + 2 * (f[0] + f[1] * 400) * d);
        return clamp(Math.pow(clamp((v - MIN_SPEED) / (MAX_SPEED - MIN_SPEED), 0, 1), 1 / CURVE), 0.08, 1);
    }

    /** Lanzamientos candidatos del equipo t (geométricos, sin simular). */
    function candidates(st, t) {
        const b = st.b, ball = b[BALL], out = [];
        const gx = goalX(t), dir = dirOf(t), own = goalX(1 - t);
        const goalPts = [GY0 + RB + 16, MID_Y, GY1 - RB - 16].map(y => ({ x: gx + dir * 10, y, kind: 'goal' }));
        // Sacar el balón hacia las bandas del campo rival (despejes y pases)
        const clearPts = [{ x: MID_X + dir * 330, y: 70 }, { x: MID_X + dir * 330, y: H - 70 }, { x: MID_X + dir * 200, y: MID_Y }].map(p => Object.assign(p, { kind: 'clear' }));
        for (const i of capsOf(t)) {
            const c = b[i];
            for (const tg of goalPts.concat(clearPts)) {
                const ux0 = tg.x - ball.x, uy0 = tg.y - ball.y, ud = Math.hypot(ux0, uy0) || 1, ux = ux0 / ud, uy = uy0 / ud;
                const gx2 = ball.x - ux * (RC + RB), gy2 = ball.y - uy * (RC + RB);
                const cx = gx2 - c.x, cy = gy2 - c.y, cd = Math.hypot(cx, cy);
                if (cd < 1) continue;
                const cos = (cx * ux + cy * uy) / cd;
                if (cos < 0.35) continue;
                if (!segClear(b, c.x, c.y, gx2, gy2, [i, BALL], RC)) continue;
                const a = Math.atan2(cy, cx);
                const lane = tg.kind === 'goal' ? segClear(b, ball.x, ball.y, tg.x, tg.y, [i, BALL], RB) : true;
                const base = (tg.kind === 'goal' ? (lane ? 3 : 0.6) : 1) * cos * cos * (1 - Math.min(cd, 900) / 1500);
                for (const p of tg.kind === 'goal' ? [powerFor(cd, 900 + ud * 0.6), 1] : [powerFor(cd, 600 + ud * 0.5)]) out.push({ i, a, p, ease: base, kind: tg.kind });
            }
            // Empujón directo al balón
            const a = Math.atan2(ball.y - c.y, ball.x - c.x), d = Math.hypot(ball.x - c.x, ball.y - c.y);
            if ((Math.cos(a) * dir) > -0.2 && segClear(b, c.x, c.y, ball.x, ball.y, [i, BALL], RC)) out.push({ i, a, p: powerFor(d, 700), ease: 0.5, kind: 'push' });
            // Cerrar: ponerse entre el balón y la propia portería
            const bx = (ball.x + own) / 2, by = (ball.y + MID_Y) / 2, bd = Math.hypot(bx - c.x, by - c.y);
            if (bd > 40) out.push({ i, a: Math.atan2(by - c.y, bx - c.x), p: powerFor(bd, 0) * 0.92, ease: 0.35, kind: 'block' });
        }
        return out.sort((x, y) => y.ease - x.ease);
    }

    /** Valor de una posición para el equipo t (más alto, mejor). */
    function evaluate(b, t) {
        const ball = b[BALL], dir = dirOf(t), own = goalX(1 - t);
        let s = (ball.x - MID_X) * dir * 1.3;
        const dOwn = Math.hypot(ball.x - own, ball.y - MID_Y);
        if (dOwn < 360) s -= (360 - dOwn) * 2.4;
        // Quién llega antes al balón
        const near = (tt) => Math.min(...capsOf(tt).map(i => Math.hypot(b[i].x - ball.x, b[i].y - ball.y)));
        s += clamp(near(1 - t) - near(t), -300, 300) * 0.5;
        // Portería propia tapada: alguna chapa entre el balón y la portería
        const guarded = capsOf(t).some(i => Math.abs(b[i].x - own) < Math.abs(ball.x - own) && Math.abs(b[i].y - (ball.y + MID_Y) / 2) < 120);
        if (!guarded) s -= 140;
        // Amenaza: chapas rivales con tiro limpio a nuestra puerta
        let threat = 0;
        for (const i of capsOf(1 - t)) {
            const c = b[i], ux0 = own - ball.x, uy0 = MID_Y - ball.y, ud = Math.hypot(ux0, uy0) || 1, ux = ux0 / ud, uy = uy0 / ud;
            const gx = ball.x - ux * (RC + RB), gy = ball.y - uy * (RC + RB), cx = gx - c.x, cy = gy - c.y, cd = Math.hypot(cx, cy) || 1;
            if ((cx * ux + cy * uy) / cd < 0.55) continue;
            if (!segClear(b, c.x, c.y, gx, gy, [i, BALL], RC) || !segClear(b, ball.x, ball.y, own, MID_Y, [i, BALL], RB)) continue;
            threat = Math.max(threat, 520 - Math.min(ud, 900) * 0.4);
        }
        return s - threat;
    }

    /** Resultado de un lanzamiento para el equipo t: puntuación. */
    function scoreShot(st, shot, t) {
        const sim = run(createSim(st.b, shot));
        if (sim.goal === t) return { v: 10000, sim };
        if (sim.goal === 1 - t) return { v: -12000, sim };
        let v = evaluate(sim.b, t);
        if (sim.ev.firstTouch < 0) v -= 60;           // ni se ha tocado el balón
        return { v, sim };
    }

    /** La jugada de la CPU para el equipo que tiene el turno. rand: azar (0–1). Devuelve { i, a, p }. */
    function aiShot(st, level, rand = Math.random) {
        const Lv = LEVELS[level] || LEVELS.normal, t = st.turn;
        const cands = candidates(st, t);
        let pool = cands.slice(0, Lv.sims);
        if (!pool.length) {
            const i = capsOf(t)[Math.floor(rand() * N)], ball = st.b[BALL], c = st.b[i];
            return { i, a: Math.atan2(ball.y - c.y, ball.x - c.x) + (rand() - 0.5) * 0.2, p: 0.6 };
        }
        // Fácil: a menudo elige sin pensar entre los primeros
        if (!Lv.think && rand() < 0.6) { const c = pool[Math.floor(rand() * Math.min(5, pool.length))]; return noisy(c, Lv, rand); }
        let scored = pool.map(c => Object.assign({}, c, scoreShot(st, c, t)));
        // Robustez: el tiro sigue saliendo bien con un pequeño error (Difícil y Maestro)
        if (Lv.err < 0.02) {
            scored.sort((x, y) => y.v - x.v);
            for (const c of scored.slice(0, 8)) {
                const alt = scoreShot(st, { i: c.i, a: c.a + Lv.err * 1.6, p: c.p }, t).v, alt2 = scoreShot(st, { i: c.i, a: c.a - Lv.err * 1.6, p: c.p }, t).v;
                c.v = c.v * 0.5 + (alt + alt2) * 0.25;
            }
        }
        // Maestro: mira la mejor respuesta del rival a sus mejores opciones
        if (Lv.reply) {
            scored.sort((x, y) => y.v - x.v);
            for (const c of scored.slice(0, Lv.reply)) {
                if (c.v >= 10000) continue;
                const after = { b: c.sim.b.map(p => ({ x: p.x, y: p.y, vx: 0, vy: 0 })), turn: 1 - t };
                const opp = candidates(after, 1 - t).slice(0, 14);
                let worst = 0;
                for (const o of opp) { const r = scoreShot(after, o, 1 - t); if (r.sim.goal === 1 - t) { worst = 1; break; } }
                if (worst) c.v -= 4000;
            }
        }
        scored.sort((x, y) => y.v - x.v);
        return noisy(scored[0], Lv, rand);
    }
    function noisy(c, Lv, rand) {
        return { i: c.i, a: c.a + (rand() * 2 - 1) * Lv.err, p: clamp(c.p * (1 + (rand() * 2 - 1) * Lv.perr), 0.06, 1) };
    }

    Nexus.games.chapasLogic = {
        W, H, RC, RB, GW, GD, GY0, GY1, MID_X, MID_Y, CIRCLE, DT, N, BALL, WALLS, LEVELS, MAX_SPEED, MIN_SPEED,
        team, capsOf, dirOf, goalX, formation, newGame, createSim, step, run, judge, skipTurn, segClear, traceAim,
        candidates, evaluate, aiShot, speedOf, powerFor, radius
    };
})();

export const chapasLogic = Nexus.games.chapasLogic;
