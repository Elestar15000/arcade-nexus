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
   Pase: si el balón, golpeado por una chapa tuya en ese tiro, llega
   a OTRA chapa tuya, se le queda pegado como a un imán y vuelves a
   lanzar. Con el pase número 3 de la jugada le toca al rival. Quien
   tiene el balón pegado lo lleva siempre por delante de donde apunta
   (si cabe). st.passes: pases de la jugada; st.hold: chapa con el
   balón pegado (−1: ninguna).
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
    const MAX_PASSES = 3;                            // pases por jugada: con el último, turno del rival
    const MAGNET = 7;                                // a qué distancia de la chapa atrapa el imán el balón que le llega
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
        return { b: formation(kick), turn: kick, kick, score: [0, 0], target: clamp(target | 0, 1, 9), shots: 0, over: false, winner: -1, reason: '', last: null, passes: 0, hold: -1 };
    }
    const cloneBodies = (b) => b.map(p => ({ x: p.x, y: p.y, vx: 0, vy: 0 }));

    // ── Simulación ──────────────────────────────────────────
    function speedOf(p) { return MIN_SPEED + Math.pow(clamp(p, 0, 1), CURVE) * (MAX_SPEED - MIN_SPEED); }
    /** Dónde queda el balón pegado a la chapa i cuando apunta hacia a: justo delante, o donde estaba si ahí no cabe. */
    function heldBall(b, i, a) {
        const c = b[i], ball = b[BALL], x = c.x + Math.cos(a) * (RC + RB + 0.02), y = c.y + Math.sin(a) * (RC + RB + 0.02);
        if (x < RB || x > W - RB || y < RB || y > H - RB) return { x: ball.x, y: ball.y };
        for (let k = 0; k < BALL; k++) if (k !== i && (b[k].x - x) ** 2 + (b[k].y - y) ** 2 < (RC + RB) ** 2) return { x: ball.x, y: ball.y };
        return { x, y };
    }
    /** Prepara un lanzamiento: shot = { i (chapa 0–9), a (rad), p (0–1) }. hold: la chapa que tiene el balón pegado (−1: ninguna). */
    function createSim(bodies, shot, hold = -1) {
        const b = cloneBodies(bodies);
        if (hold >= 0 && hold === shot.i) Object.assign(b[BALL], heldBall(b, hold, shot.a));
        const c = b[shot.i], v = speedOf(shot.p);
        c.vx = Math.cos(shot.a) * v; c.vy = Math.sin(shot.a) * v;
        return { b, t: 0, done: false, goal: -1, goalT: 0, shooter: shot.i, kicker: -1, held: -1, hx: 0, hy: 0,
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
    /** El balón llega a otra chapa del que lanza: se le queda pegado. Devuelve true si lo atrapa. */
    function magnet(sim, i) {
        if (sim.held >= 0 || sim.goal >= 0 || sim.kicker < 0 || i === sim.kicker || team(i) !== team(sim.shooter)) return false;
        const c = sim.b[i], o = sim.b[BALL], dx = o.x - c.x, dy = o.y - c.y, d = Math.hypot(dx, dy);
        if (d > RC + RB + MAGNET || d < 1e-6 || o.x < RB || o.x > W - RB) return false;
        const rel = (c.vx - o.vx) * dx + (c.vy - o.vy) * dy;
        if (rel <= 0) return false;                  // se aleja: no lo atrapa
        sim.held = i; sim.hx = dx / d; sim.hy = dy / d;
        // La chapa absorbe parte del golpe
        c.vx += (o.vx - c.vx) * 0.12; c.vy += (o.vy - c.vy) * 0.12;
        sim.ev.touchedBy.push(i); sim.ev.lastTouch = i; sim.ev.pass = Math.min(1, rel / d / 1800);
        carry(sim);
        return true;
    }
    /** Balón pegado: sigue a su chapa. */
    function carry(sim) {
        const c = sim.b[sim.held], o = sim.b[BALL], d = RC + RB + 0.02;
        o.x = c.x + sim.hx * d; o.y = c.y + sim.hy * d; o.vx = c.vx; o.vy = c.vy;
    }
    /** Con el balón pegado, lo que lo golpea o la valla que toca empujan a la chapa que lo lleva. */
    function carryHits(sim) {
        const c = sim.b[sim.held], o = sim.b[BALL];
        carry(sim);
        for (let k = 0; k < BALL; k++) {
            if (k === sim.held) continue;
            const q = sim.b[k], dx = q.x - o.x, dy = q.y - o.y, d2 = dx * dx + dy * dy, min = RC + RB;
            if (d2 >= min * min) continue;
            const d = Math.sqrt(d2) || 1e-6, nx = dx / d, ny = dy / d, half = (min - d + 0.01) / 2;
            q.x += nx * half; q.y += ny * half; c.x -= nx * half; c.y -= ny * half;
            const rel = (c.vx - q.vx) * nx + (c.vy - q.vy) * ny;
            if (rel > 0) { const j = (1 + E_CAPS) * rel / 2; c.vx -= j * nx; c.vy -= j * ny; q.vx += j * nx; q.vy += j * ny; sim.ev.hits.push(Math.min(1, rel / 1800)); }
            carry(sim);
        }
        const px = clamp(o.x, RB, W - RB) - o.x, py = clamp(o.y, RB, H - RB) - o.y;
        if (px) { c.x += px; if (c.vx * px < 0) c.vx *= -0.4; }
        if (py) { c.y += py; if (c.vy * py < 0) c.vy *= -0.4; }
        if (px || py) carry(sim);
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
            if (team(i) === team(sim.shooter)) sim.kicker = i;
            if (sim.goal < 0) { if (sim.ev.firstTouch < 0) sim.ev.firstTouch = i; sim.ev.lastTouch = i; sim.ev.touchedBy.push(i); }
        } else sim.ev.hits.push(Math.min(1, rel / 1800));
    }

    /** Avanza un paso fijo. Devuelve true cuando la jugada ha terminado. */
    function step(sim) {
        if (sim.done) return true;
        const b = sim.b;
        for (const p of b) { if (p.vx || p.vy) { p.x += p.vx * DT; p.y += p.vy * DT; } }
        for (let i = 0; i <= BALL; i++) for (let k = i + 1; k <= BALL; k++) {
            if (k === BALL && (sim.held >= 0 || magnet(sim, i))) continue;
            collide(sim, i, k);
        }
        for (let i = 0; i <= BALL; i++) {
            if (i === BALL && sim.held >= 0) continue;
            wallList(sim, i, WALLS);
            if (i !== BALL) wallList(sim, i, CAP_LINES);
        }
        if (sim.held >= 0) carryHits(sim);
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
        for (let i = 0; i <= BALL; i++) { if (i === BALL && sim.held >= 0) { carry(sim); continue; } friction(b[i], i, DT); if (b[i].vx || b[i].vy) moving = true; }
        sim.t += DT;
        if (!moving || sim.t > 30 || (sim.goal >= 0 && sim.t - sim.goalT > GOAL_TAIL)) {
            sim.done = true; for (const p of b) { p.vx = 0; p.vy = 0; }
        }
        return sim.done;
    }
    function run(sim) { while (!step(sim)) { /* nada */ } return sim; }

    /** Balón muerto (parado sobre la línea de gol o encajado en un córner, donde no se puede jugar): se saca un poco al campo. */
    function freeBall(b) {
        const o = b[BALL], line = o.x < RB || o.x > W - RB, corner = Math.min(o.x, W - o.x) < 32 && Math.min(o.y, H - o.y) < 32;
        if (!line && !corner) return false;
        const sx = o.x < MID_X ? 1 : -1, x0 = o.x < MID_X ? 0 : W, out = corner && !line, y0 = o.y < MID_Y ? 0 : H, sy = o.y < MID_Y ? 1 : -1;
        const free = (x, y) => x >= RB && x <= W - RB && y >= RB && y <= H - RB && !b.some((p, i) => i < BALL && (p.x - x) ** 2 + (p.y - y) ** 2 < (RC + RB + 1) ** 2);
        const cx = x0 + sx * (out ? 62 : 78), cy = out ? y0 + sy * 62 : o.y;
        for (let r = 0; r < 260; r += 8) for (let k = 0; k < (r ? 16 : 1); k++) {
            const x = cx + sx * Math.cos(k * Math.PI / 8) * r, y = cy + Math.sin(k * Math.PI / 8) * r;
            if (free(x, y)) { o.x = x; o.y = y; return true; }
        }
        return false;
    }

    // ── Reglas ──────────────────────────────────────────────
    /**
     * Aplica una jugada terminada al estado. Devuelve { goal (equipo que marca o −1), own, win, long, bank,
     * pass (n.º de pase de la jugada o 0), limit (era el último), after (pases que llevaba la jugada al lanzar) }.
     * Un pase mantiene el turno, salvo el tercero. Tras un gol se vuelve a alinear y saca quien lo ha recibido.
     */
    function judge(st, sim) {
        const shooter = team(sim.shooter);
        const out = { goal: sim.goal, own: false, win: false, long: false, bank: false, touched: sim.ev.firstTouch >= 0, pass: 0, limit: false, after: st.passes | 0 };
        st.shots++;
        st.passes = 0; st.hold = -1;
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
            if (sim.held < 0) out.freed = freeBall(st.b);
            if (sim.held >= 0) { out.pass = out.after + 1; out.limit = out.pass >= MAX_PASSES; }
            if (out.pass && !out.limit) { st.passes = out.pass; st.hold = sim.held; } else st.turn = 1 - st.turn;
        }
        return out;
    }
    /** Turno perdido por tiempo (online). */
    function skipTurn(st) { st.turn = 1 - st.turn; st.shots++; st.passes = 0; st.hold = -1; }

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
    /** Primer choque de una chapa (o del balón) lanzada en línea recta: { i (cuerpo) | wall, t, x, y } (para la guía). from: sale de ahí; skip: cuerpos que no cuentan. */
    function traceAim(b, i, a, from = null, skip = []) {
        const RC = radius(i), s = from || b[i], dx = Math.cos(a), dy = Math.sin(a);
        let best = { t: Infinity };
        for (let k = 0; k <= BALL; k++) {
            if (k === i || skip.includes(k)) continue;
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
    // sims: tiros que prueba; reply: a cuántos les busca la respuesta del rival (y risk, lo que le pesa); robust: prueba
    // cada tiro bueno con ese error (rad) y se queda con los que aguantan; plan: mira el tiro que deja preparado un pase
    const LEVELS = {
        easy: { err: 0.13, perr: 0.3, sims: 6, think: 0 },
        normal: { err: 0.07, perr: 0.16, sims: 16, think: 1 },
        hard: { err: 0.024, perr: 0.08, sims: 60, think: 1, robust: 0.014, plan: 1 },
        master: { err: 0.004, perr: 0.02, sims: 90, reply: 14, risk: 4500, think: 1, robust: 0.03, plan: 1 }
    };
    /** Velocidad aproximada que necesita la chapa para recorrer d y llegar a «llegada». */
    function powerFor(d, arrive) {
        const f = FR.cap, v = arrive + (f[0] + f[1] * arrive) * 0 + Math.sqrt(arrive * arrive + 2 * (f[0] + f[1] * 400) * d);
        return clamp(Math.pow(clamp((v - MIN_SPEED) / (MAX_SPEED - MIN_SPEED), 0, 1), 1 / CURVE), 0.08, 1);
    }

    /** Fuerza para que la chapa mande el balón (que tiene delante) a unas d unidades y llegue con algo de velocidad. */
    const powerBall = (d) => clamp(Math.pow(clamp((Math.sqrt(2 * (FR.ball[0] + FR.ball[1] * 600) * d) / 1.25 + 120 - MIN_SPEED) / (MAX_SPEED - MIN_SPEED), 0, 1), 1 / CURVE), 0.12, 1);
    /** ¿Tendría la chapa k, con el balón pegado, tiro limpio a la portería que ataca el equipo t? */
    function openGoal(b, k, t) {
        const c = b[k], gx = goalX(t);
        if (Math.abs(gx - c.x) > 760) return false;
        return [GY0 + RB + 16, MID_Y, GY1 - RB - 16].some(y => segClear(b, c.x, c.y, gx, y, [k, BALL], RB));
    }

    /** Lanzamientos candidatos del equipo t (geométricos, sin simular). */
    function candidates(st, t) {
        const b = st.b, ball = b[BALL], out = [];
        const gx = goalX(t), dir = dirOf(t), own = goalX(1 - t);
        const goalPts = [GY0 + RB + 16, MID_Y, GY1 - RB - 16].map(y => ({ x: gx + dir * 10, y, kind: 'goal' }));
        // Sacar el balón hacia las bandas del campo rival (despejes y pases)
        const clearPts = [{ x: MID_X + dir * 330, y: 70 }, { x: MID_X + dir * 330, y: H - 70 }, { x: MID_X + dir * 200, y: MID_Y }].map(p => Object.assign(p, { kind: 'clear' }));
        const hold = st.hold === undefined ? -1 : st.hold, passes = st.passes | 0;
        for (const i of capsOf(t)) {
            const c = b[i];
            // Pases: mandar el balón a un compañero mejor colocado (con el tercero se acaba la jugada: sólo como último recurso)
            const mates = capsOf(t).filter(k => k !== i && k !== hold && (b[k].x - ball.x) * dir > -140)
                .map(k => ({ x: b[k].x, y: b[k].y, kind: 'pass', k, open: openGoal(b, k, t) }));
            if (i === hold) {
                // Balón pegado: sale recto hacia donde se apunta
                for (const tg of goalPts.concat(clearPts, mates)) {
                    const a = Math.atan2(tg.y - c.y, tg.x - c.x), h = heldBall(b, i, a);
                    if (Math.hypot(h.x - c.x - Math.cos(a) * (RC + RB), h.y - c.y - Math.sin(a) * (RC + RB)) > 1) continue;
                    const lane = segClear(b, h.x, h.y, tg.x, tg.y, tg.k === undefined ? [i, BALL] : [i, BALL, tg.k], RB), d = Math.hypot(tg.x - c.x, tg.y - c.y);
                    if (tg.kind === 'pass') { if (lane && d > 90 && passes < MAX_PASSES - 1) out.push({ i, a, p: powerBall(d), ease: tg.open ? 2.4 : 0.9, kind: 'pass' }); }
                    else for (const p of tg.kind === 'goal' ? [0.62, 1] : [powerBall(d)]) out.push({ i, a, p, ease: tg.kind === 'goal' ? (lane ? 4 : 0.7) : 0.8, kind: tg.kind });
                }
                continue;
            }
            for (const tg of goalPts.concat(clearPts, passes < MAX_PASSES - 1 ? mates : [])) {
                const ux0 = tg.x - ball.x, uy0 = tg.y - ball.y, ud = Math.hypot(ux0, uy0) || 1, ux = ux0 / ud, uy = uy0 / ud;
                const gx2 = ball.x - ux * (RC + RB), gy2 = ball.y - uy * (RC + RB);
                const cx = gx2 - c.x, cy = gy2 - c.y, cd = Math.hypot(cx, cy);
                if (cd < 1) continue;
                const cos = (cx * ux + cy * uy) / cd;
                if (cos < 0.35) continue;
                if (!segClear(b, c.x, c.y, gx2, gy2, [i, BALL], RC)) continue;
                const a = Math.atan2(cy, cx);
                const lane = tg.kind === 'clear' || segClear(b, ball.x, ball.y, tg.x, tg.y, tg.k === undefined ? [i, BALL] : [i, BALL, tg.k], RB);
                if (tg.kind === 'pass' && (!lane || cos < 0.6)) continue;
                const base = (tg.kind === 'goal' ? (lane ? 3 : 0.6) : tg.kind === 'pass' ? (tg.open ? 2.2 : 1.1) : 1) * cos * cos * (1 - Math.min(cd, 900) / 1500);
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

    /** Valor de una posición para el equipo t (más alto, mejor). again: vuelve a lanzar él, así que el rival aún no amenaza. */
    function evaluate(b, t, again = false) {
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
        if (again) return s;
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
        const sim = run(createSim(st.b, shot, st.hold));
        if (sim.goal === t) return { v: 10000, sim };
        if (sim.goal === 1 - t) return { v: -12000, sim };
        const again = sim.held >= 0 && (st.passes | 0) + 1 < MAX_PASSES;
        let v = evaluate(sim.b, t, again);
        if (again) v += openGoal(sim.b, sim.held, t) ? 700 : 60;      // un pase vale lo que deja preparado
        if (sim.ev.firstTouch < 0) v -= 60;           // ni se ha tocado el balón
        return { v, sim };
    }

    /** La jugada de la CPU para el equipo que tiene el turno. rand: azar (0–1). Devuelve { i, a, p }. */
    function aiShot(st, level, rand = Math.random) {
        const Lv = LEVELS[level] || LEVELS.normal, t = st.turn, until = Date.now() + 420;   // en un móvil lento, piensa con lo que lleve mirado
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
        if (Lv.robust) {
            scored.sort((x, y) => y.v - x.v);
            for (const c of scored.slice(0, 14)) {
                let v = c.v; const e = [0.4, -0.4, 0.85, -0.85];
                for (const k of e) v += scoreShot(st, { i: c.i, a: c.a + Lv.robust * k, p: clamp(c.p * (1 + 0.05 * k), 0.06, 1) }, t).v;
                c.v = v / (e.length + 1); c.checked = true;
            }
            scored = scored.filter(c => c.checked);
        }
        // Un pase vale si el que lo recibe marca de verdad en el tiro siguiente
        if (Lv.plan) for (const c of scored) {
            if (Date.now() > until) break;
            if (c.sim.held < 0 || (st.passes | 0) + 1 >= MAX_PASSES || c.v > 5000) continue;
            const next = { b: c.sim.b, passes: 0, hold: c.sim.held, turn: t };
            let best = 0;
            for (const o of candidates(next, t).filter(o => o.kind === 'goal').slice(0, 6)) {
                let g = 0; for (const k of [0, 0.7, -0.7]) if (run(createSim(next.b, { i: o.i, a: o.a + Lv.robust * k, p: o.p }, next.hold)).goal === t) g++;
                best = Math.max(best, g / 3); if (best === 1) break;
            }
            c.v += best * 3500;
        }
        // Mira la mejor respuesta del rival a sus mejores opciones: con gol, muy mala
        if (Lv.reply) {
            scored.sort((x, y) => y.v - x.v);
            scored = scored.slice(0, Lv.reply);          // sólo elige entre las que ha mirado
            for (const [n, c] of scored.entries()) {
                if (n > 2 && Date.now() > until) { scored = scored.slice(0, n); break; }
                if (c.v >= 9000 || c.sim.held >= 0 && (st.passes | 0) + 1 < MAX_PASSES) continue;
                const after = { passes: 0, hold: -1, b: c.sim.b.map(p => ({ x: p.x, y: p.y, vx: 0, vy: 0 })), turn: 1 - t };
let risk = 0;
                for (const o of candidates(after, 1 - t).filter(o => o.kind !== 'pass').slice(0, 14)) {
                    let g = 0; for (const k of [0, 0.014, -0.014]) { if (run(createSim(after.b, { i: o.i, a: o.a + k, p: o.p })).goal === 1 - t) g++; else if (!k) break; }
                    risk = Math.max(risk, g / 3); if (risk === 1) break;
                }
                c.v -= risk * Lv.risk;
            }
        }
        scored.sort((x, y) => y.v - x.v);
        return noisy(scored[0], Lv, rand);
    }
    function noisy(c, Lv, rand) {
        return { i: c.i, a: c.a + (rand() * 2 - 1) * Lv.err, p: clamp(c.p * (1 + (rand() * 2 - 1) * Lv.perr), 0.06, 1) };
    }

    Nexus.games.chapasLogic = {
        MAX_PASSES, heldBall, freeBall, openGoal,
        W, H, RC, RB, GW, GD, GY0, GY1, MID_X, MID_Y, CIRCLE, DT, N, BALL, WALLS, LEVELS, MAX_SPEED, MIN_SPEED,
        team, capsOf, dirOf, goalX, formation, newGame, createSim, step, run, judge, skipTurn, segClear, traceAim,
        candidates, evaluate, aiShot, speedOf, powerFor, radius
    };
})();

export const chapasLogic = Nexus.games.chapasLogic;
