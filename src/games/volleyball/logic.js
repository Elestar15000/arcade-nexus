/* ============================================================
   NEXUS ARCADE · games/volleyball/logic.js
   Vóley playa 1 contra 1, visto de lado. Sin nada de pantalla
   (se prueba en Node: tests/volleyball_test.mjs).

   Pista de 1000 × 562 unidades (y hacia abajo): la arena está en
   GROUND, la red en el centro. El equipo 0 juega a la izquierda y
   el 1 a la derecha. El sitio de un jugador es el de sus PIES (x, y).

   Golpeo: la bola sale siempre a la misma velocidad en la dirección
   que va del cuerpo a la bola (según dónde la toques sale más alta o
   más tendida); moverse hacia un lado la empuja hacia ese lado. En
   el aire, empujando hacia la red y con la bola más alta que la
   cinta, es un REMATE: rápido y hacia abajo.
   Reglas: hasta 3 toques por campo, punto si la bola toca la arena
   del rival, con 2 de ventaja; saca quien gana el punto. Las mallas
   de los lados devuelven la bola (no hay «fuera»).

   step(st, dt, [mando0, mando1]) con mando = { l, r, j } (izquierda,
   derecha y saltar en coordenadas de la pista). st.events: lo que ha
   pasado en este paso (sonidos y efectos).
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
(function () {
    'use strict';

    const W = 1000, H = 562, GROUND = 488;
    const NET_X = W / 2, NET_TOP = 292, NET_HW = 5;      // cinta de la red y su medio grosor
    const BALL_R = 29;
    const BODY_R = 51, BODY_UP = 65;                     // cuerpo de Nexito: círculo con el centro a 65 de los pies
    const REACH = BALL_R + BODY_R;
    const DT = 1 / 240;
    const SPEED = 365, ACC = 3400, AIR_ACC = 2300;       // jugador
    const JUMP = 735, GRAV = 1780;
    const BGRAV = 800, HIT = 675, SMASH = 1080, VMAX = 1180;
    const PUSH = 0.36, KICK = 0.2;                       // cuánto empujan la carrera y la fuerza que traía la bola
    const TOUCHES = 3, TOUCH_GAP = 0.2;                  // toques por campo y tiempo mínimo entre dos
    const SERVE_AUTO = 10, POINT_PAUSE = 1.7;
    const TARGETS = [7, 11, 15];

    /** Niveles de la CPU: retraso de reacción (s), error al calcular (u), rapidez, remates y colocación. */
    const LEVELS = {
        easy: { react: 0.34, err: 46, speed: 0.72, smash: 0, place: 0 },
        normal: { react: 0.2, err: 27, speed: 0.86, smash: 0.35, place: 0.3 },
        hard: { react: 0.1, err: 12, speed: 0.97, smash: 0.8, place: 0.75 },
        master: { react: 0.03, err: 4, speed: 1, smash: 1, place: 1 }
    };

    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const dirOf = (side) => (side === 0 ? 1 : -1);       // hacia la red
    const sideOf = (x) => (x < NET_X ? 0 : 1);
    const MINX = BODY_R - 6, NEAR = BODY_R + NET_HW + 2;
    /** Límites de los pies de cada jugador en su campo. */
    const bounds = (side) => (side === 0 ? [MINX, NET_X - NEAR] : [NET_X + NEAR, W - MINX]);

    /** Generador con semilla (mulberry32). */
    function rng(seed) {
        let a = seed >>> 0;
        return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }

    const newPlayer = (side) => ({ x: side === 0 ? 210 : 790, y: GROUND, vx: 0, vy: 0, ground: true, held: false, cool: 0 });
    const newStats = () => ({ touches: 0, smashes: 0, smashPoints: 0, aces: 0, faults: 0, maxDeficit: 0 });

    function newMatch({ target = 11, serve = 0 } = {}) {
        const st = {
            target, phase: 'serve', timer: 0, time: 0, server: serve ? 1 : 0, score: [0, 0], winner: null,
            p: [newPlayer(0), newPlayer(1)],
            ball: { x: 0, y: 0, vx: 0, vy: 0, a: 0, spin: 0 },
            touches: 0, side: serve ? 1 : 0, last: null, rally: 0, bestRally: 0, crossed: false, smash: false,
            stats: [newStats(), newStats()], events: []
        };
        placeServe(st, st.server);
        return st;
    }

    /** Deja la bola en las manos del que saca. */
    function placeServe(st, server) {
        st.phase = 'serve'; st.timer = 0; st.server = server;
        st.touches = 0; st.side = server; st.last = null; st.rally = 0; st.crossed = false; st.smash = false;
        for (const p of st.p) p.held = true;             // hay que soltar y volver a pulsar para sacar
        holdBall(st);
    }
    function holdBall(st) {
        const p = st.p[st.server], b = st.ball, d = dirOf(st.server);
        b.x = p.x + d * 20; b.y = p.y - BODY_UP - REACH + 5; b.vx = b.vy = 0; b.spin = 0;
    }

    /** Un punto del partido (con 2 de ventaja). */
    const isOver = (score, target) => Math.max(...score) >= target && Math.abs(score[0] - score[1]) >= 2;

    /** La bola va un poco más deprisa cuanto más dura el peloteo. */
    const pace = (st) => 1 + Math.min(0.6, Math.max(0, st.rally - 6) * 0.012);

    function movePlayer(p, side, inp, dt, k = 1) {
        const want = ((inp.r ? 1 : 0) - (inp.l ? 1 : 0)) * SPEED * k;
        const a = (p.ground ? ACC : AIR_ACC) * dt;
        p.vx += clamp(want - p.vx, -a, a);
        let ev = null;
        if (inp.j && !p.held && p.ground) { p.vy = -JUMP; p.ground = false; p.held = true; ev = 'jump'; }
        if (!inp.j) p.held = false;
        if (!p.ground) {
            p.vy += GRAV * dt;
            p.y += p.vy * dt;
            if (p.y >= GROUND) { p.y = GROUND; p.vy = 0; p.ground = true; ev = 'land'; }
        }
        const [x0, x1] = bounds(side);
        p.x += p.vx * dt;
        if (p.x < x0) { p.x = x0; p.vx = Math.max(0, p.vx); }
        if (p.x > x1) { p.x = x1; p.vx = Math.min(0, p.vx); }
        if (p.cool > 0) p.cool -= dt;
        return ev;
    }

    /** ¿Remataría este jugador una bola en (bx, by)? */
    const canSmash = (p, side, inp, by) => !p.ground && GROUND - p.y > 45 && (side === 0 ? inp.r : inp.l) && by < NET_TOP - 6;

    /** Velocidad con la que sale la bola al tocarla en (bx, by). */
    function hitVel(p, side, inp, bx, by, ivx = 0) {
        const d = dirOf(side);
        if (canSmash(p, side, inp, by) && (bx - p.x) * d > -34) {
            // Remate: hacia abajo, lo más picado que deja la cinta. Con la bola más adelantada sale más picado.
            const gap = Math.max(12, (NET_X - bx) * d);
            const room = NET_TOP - BALL_R - NET_HW - 13 - by;                       // lo que puede bajar hasta la red
            const t = gap / SMASH;
            const free = (room - 0.5 * BGRAV * t * t) / gap;                       // pendiente máxima que pasa la red
            const want = 0.22 + 0.55 * clamp(((bx - p.x) * d + 20) / 80, 0, 1);
            const m = Math.min(want, free);
            const n = Math.hypot(1, m);
            return { vx: d * SMASH / n, vy: SMASH * m / n, smash: true };
        }
        let nx = bx - p.x, ny = by - (p.y - BODY_UP);
        const n = Math.hypot(nx, ny) || 1; nx /= n; ny /= n;
        ny = Math.min(ny, -0.42);                        // siempre hacia arriba (de cara se levanta)
        const q = Math.hypot(nx, ny); nx /= q; ny /= q;
        // Una bola que viene muy fuerte (un remate) empuja hacia atrás: hay que recibirla bien colocado
        const push = Math.abs(ivx) > 500 ? ivx * KICK : 0;
        return { vx: nx * HIT + p.vx * PUSH + push, vy: ny * HIT + Math.min(0, p.vy) * 0.12, smash: false };
    }

    /** Red: cinta redonda arriba y pared debajo. Devuelve true si ha tocado. */
    function hitNet(b) {
        const dx = b.x - NET_X;
        if (b.y < NET_TOP) {
            const dy = b.y - NET_TOP, d = Math.hypot(dx, dy), m = BALL_R + NET_HW;
            if (d >= m) return false;
            const nx = d ? dx / d : 0, ny = d ? dy / d : -1, vn = b.vx * nx + b.vy * ny;
            b.x = NET_X + nx * m; b.y = NET_TOP + ny * m;
            if (vn < 0) { b.vx -= 1.62 * vn * nx; b.vy -= 1.62 * vn * ny; }
            if (Math.abs(b.vx) < 24) b.vx = 24 * (dx < 0 ? -1 : 1);                // que no se quede bailando en la cinta
            return true;
        }
        const m = BALL_R + NET_HW;
        if (Math.abs(dx) >= m) return false;
        const s = dx < 0 ? -1 : 1;
        b.x = NET_X + s * m;
        if (b.vx * s < 0) b.vx = -b.vx * 0.45;
        return true;
    }
    function hitWalls(b) {
        if (b.x < BALL_R && b.vx < 0) { b.x = BALL_R; b.vx = -b.vx * 0.82; return true; }
        if (b.x > W - BALL_R && b.vx > 0) { b.x = W - BALL_R; b.vx = -b.vx * 0.82; return true; }
        return false;
    }

    function award(st, winner, why) {
        const loser = 1 - winner;
        st.score[winner]++;
        const s = st.stats;
        s[loser].maxDeficit = Math.max(s[loser].maxDeficit, st.score[winner] - st.score[loser]);
        let how = why;
        if (why === 'ground' && st.last === winner) {
            if (st.smash) { how = 'smash'; s[winner].smashPoints++; }
            else if (st.rally <= 1) { how = 'ace'; s[winner].aces++; }
        }
        if (why === 'touches') s[loser].faults++;
        st.bestRally = Math.max(st.bestRally, st.rally);
        st.phase = 'point'; st.timer = POINT_PAUSE; st.server = winner; st.why = how; st.pointTo = winner;
        st.events.push({ k: 'point', side: winner, why: how, x: st.ball.x, y: st.ball.y, rally: st.rally });
    }

    /**
     * Avanza el partido. opts.remote: es la copia del invitado online (predice jugadores y bola, pero los puntos y los
     * cambios de fase los manda el anfitrión).
     */
    function step(st, dt, inputs, opts = {}) {
        st.events = [];
        let left = Math.min(dt, 0.05);
        while (left > 1e-6) { const h = Math.min(DT, left); left -= h; tick(st, h, inputs, opts); }
        return st.events;
    }
    function tick(st, dt, inputs, opts) {
        if (st.phase === 'over') return;
        st.time += dt;
        for (let i = 0; i < 2; i++) {
            const inp = inputs[i] || {}, p = st.p[i];
            const serving = st.phase === 'serve' && st.server === i;
            if (serving && inp.j && !p.held && !opts.remote) { p.held = true; toss(st); }
            // El que saca no salta con la bola en las manos: la primera pulsación la lanza al aire
            const ev = movePlayer(p, i, serving && st.phase === 'serve' ? { l: inp.l, r: inp.r, j: false } : inp, dt, inp.k || 1);
            if (serving && st.phase === 'serve') p.held = !!inp.j && (p.held || opts.remote);
            if (ev) st.events.push({ k: ev, side: i, x: p.x, y: p.y });
        }
        if (st.phase === 'serve') {
            holdBall(st);
            if (opts.remote) return;
            if (!opts.hold) st.timer += dt;
            if (st.timer >= SERVE_AUTO) toss(st);
            return;
        }
        const b = st.ball;
        if (st.phase === 'point') {
            // La bola rueda por la arena mientras se celebra
            b.vy += BGRAV * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.spin * dt;
            if (b.y > GROUND - BALL_R) { b.y = GROUND - BALL_R; b.vy *= -0.42; b.vx *= 0.7; b.spin *= 0.7; if (Math.abs(b.vy) < 30) b.vy = 0; }
            hitWalls(b); hitNet(b);
            if (opts.remote) return;
            st.timer -= dt;
            if (st.timer <= 0) {
                if (isOver(st.score, st.target)) { st.phase = 'over'; st.winner = st.score[0] > st.score[1] ? 0 : 1; st.events.push({ k: 'over', side: st.winner }); }
                else { placeServe(st, st.server); st.events.push({ k: 'serve', side: st.server }); }
            }
            return;
        }
        // Bola en juego
        const bt = dt * pace(st);
        b.vy += BGRAV * bt;
        b.x += b.vx * bt; b.y += b.vy * bt; b.a += b.spin * bt;
        if (hitWalls(b)) st.events.push({ k: 'wall', x: b.x, y: b.y });
        const bx0 = b.vx;
        if (hitNet(b) && Math.abs(bx0 - b.vx) > 20) st.events.push({ k: 'net', x: b.x, y: b.y });
        const s = sideOf(b.x);
        if (s !== st.side) { st.side = s; st.touches = 0; st.crossed = true; }

        for (let i = 0; i < 2; i++) {
            const p = st.p[i];
            if (p.cool > 0 || s !== i) continue;
            const dx = b.x - p.x, dy = b.y - (p.y - BODY_UP);
            if (dx * dx + dy * dy > REACH * REACH) continue;
            p.cool = TOUCH_GAP;
            if (st.touches >= TOUCHES) { if (!opts.remote) { award(st, 1 - i, 'touches'); return; } continue; }
            const inp = inputs[i] || {}, v = hitVel(p, i, inp, b.x, b.y, b.vx);
            const k = Math.min(1, VMAX / Math.hypot(v.vx, v.vy));
            b.vx = v.vx * k; b.vy = v.vy * k; b.spin = b.vx / BALL_R * (v.smash ? 1 : 0.45);
            // Fuera del cuerpo, para que no lo atraviese
            const d = Math.hypot(dx, dy) || 1;
            if (!v.smash && dy < 0) { b.x = p.x + dx / d * REACH; b.y = p.y - BODY_UP + dy / d * REACH; }
            st.touches++; st.rally++; st.last = i; st.smash = v.smash;
            st.stats[i].touches++; if (v.smash) st.stats[i].smashes++;
            st.events.push({ k: v.smash ? 'smash' : 'hit', side: i, x: b.x - dx / d * BALL_R, y: b.y - dy / d * BALL_R, n: st.touches });
        }
        if (b.y > GROUND - BALL_R) {
            b.y = GROUND - BALL_R; b.vy = -Math.abs(b.vy) * 0.42; b.vx *= 0.6;
            if (!opts.remote) { st.events.push({ k: 'sand', x: b.x, y: GROUND }); award(st, 1 - s, 'ground'); }
        }
    }
    /** Lanza la bola al aire para sacar (el lanzamiento no cuenta como toque). */
    function toss(st) {
        const b = st.ball, d = dirOf(st.server);
        holdBall(st);
        b.vx = d * 14; b.vy = -545; b.spin = d * 3;
        st.p[st.server].cool = 0.4;
        st.phase = 'live'; st.touches = 0;
        st.events.push({ k: 'toss', side: st.server, x: b.x, y: b.y });
    }

    /**
     * Recorrido previsto de la bola sin que nadie la toque: hasta que baje a la altura y (o toque la arena).
     * Devuelve { x, y, t, side } (t en segundos reales).
     */
    function predict(st, y = GROUND - BALL_R, maxT = 4) {
        const b = { x: st.ball.x, y: st.ball.y, vx: st.ball.vx, vy: st.ball.vy }, h = 1 / 120, k = pace(st);
        let t = 0;
        while (t < maxT) {
            b.vy += BGRAV * h; b.x += b.vx * h; b.y += b.vy * h; t += h;
            hitWalls(b); hitNet(b);
            if (b.vy > 0 && b.y >= y) break;
        }
        return { x: b.x, y: b.y, t: t / k, side: sideOf(b.x) };
    }

    // ── CPU ─────────────────────────────────────────────────
    const FOOT_HIT = GROUND - BODY_UP - REACH + 6;       // altura de la bola al tocarla de pie
    const AIR_T = 0.3;                                   // salto → altura de remate
    const AIR_UP = JUMP * AIR_T - 0.5 * GRAV * AIR_T * AIR_T;
    const AIR_HIT = GROUND - AIR_UP - BODY_UP - REACH * 0.72;

    /** Altura de la bola al tocarla de pie con el cuerpo a `off` de ella. */
    const contactY = (off) => GROUND - BODY_UP - Math.sqrt(Math.max(0, REACH * REACH - off * off));
    /** Dónde caería una bola golpeada de pie con el cuerpo a `off` de ella (push: empuje extra que traía); clear: si pasa la red. */
    function shot(bx, off, push = 0) {
        const y0 = contactY(off), vx = off / REACH * HIT + push, vy = -HIT * Math.sqrt(1 - (off / REACH) ** 2);
        const t = (-vy + Math.sqrt(vy * vy + 2 * BGRAV * (FOOT_HIT - y0 + 1e-6 > 0 ? FOOT_HIT - y0 : 0))) / BGRAV;
        const tn = vx ? (NET_X - bx) / vx : -1;
        const yn = y0 + vy * tn + 0.5 * BGRAV * tn * tn;
        return { x: bx + vx * t, crosses: tn > 0 && tn < t, clear: yn < NET_TOP - BALL_R - 16 };
    }
    /** Separación con la que golpear de pie para que la bola llegue cerca de `goal` (over: tiene que pasar la red). */
    function offsetTo(bx, goal, over, push) {
        let best = null, bd = 1e9;
        for (let off = -66; off <= 66; off += 2) {
            const s = shot(bx, off, push);
            if (over ? !(s.crosses && s.clear) : s.crosses) continue;
            const e = Math.abs(s.x - goal);
            if (e < bd) { bd = e; best = off; }
        }
        return best;
    }

    /** Mando de la CPU para este fotograma. mem: su memoria; rand: generador. */
    function ai(st, side, level, mem, dt, rand = Math.random) {
        const L = LEVELS[level] || LEVELS.normal, p = st.p[side], foe = st.p[1 - side], b = st.ball, d = dirOf(side);
        const out = { l: false, r: false, j: false, k: L.speed };
        const go = (x, tol = 5) => { const e = x - p.x; if (e > tol) out.r = true; else if (e < -tol) out.l = true; return Math.abs(e) <= tol; };
        const home = NET_X - d * 265;
        if (st.phase === 'serve') {
            mem.key = null;
            if (st.server !== side) { go(home, 14); return out; }
            if (mem.serveAt == null || st.timer < 0.05) { mem.serveAt = 0.7 + rand() * 0.8; mem.serveX = NET_X - d * (300 + rand() * 110); }
            go(mem.serveX, 10);
            if (st.timer > mem.serveAt) { out.j = true; mem.serveAt = null; }
            return out;
        }
        if (st.phase !== 'live') { mem.key = null; go(home, 16); return out; }

        // Cada golpe es una situación nueva: se tarda en leerla y se calcula con algo de error
        const key = st.rally + ':' + st.side + ':' + (st.last === null ? 'x' : st.last);
        if (mem.key !== key) {
            mem.key = key; mem.wait = L.react * (0.7 + rand() * 0.6); mem.err = (rand() + rand() - 1) * L.err;
            mem.smash = rand() < L.smash; mem.place = rand() < L.place; mem.aim = rand(); mem.jumped = false;
        }
        mem.wait -= dt;
        if (mem.wait > 0) { if (!p.ground) { out.l = p.vx < 0; out.r = p.vx > 0; } return out; }

        const land = predict(st, FOOT_HIT);
        if (land.side !== side) { mem.jumped = false; go(home, 14); return out; }

        // Adónde mandarla: lejos del rival si sabe colocar; si no, por el centro de su campo
        const f0 = NET_X + d * 110, f1 = NET_X + d * 440;
        const far = Math.abs(foe.x - f0) > Math.abs(foe.x - f1) ? f0 : f1;
        const goal = mem.place ? far : NET_X + d * (180 + mem.aim * 190);

        // Remate: con la bola alta y cerca de la red, saltar para encontrarla arriba
        const serving = st.rally === 0;
        const air = predict(st, AIR_HIT);
        const near = (NET_X - air.x) * d;
        if (mem.jumped && !p.ground) {
            // Ya en el aire: hacia la red, salvo que se haya pasado de largo
            const past = (p.x - b.x) * d > 26;
            out.r = d > 0 ? !past : past; out.l = !out.r;
            return out;
        }
        const last = st.touches >= TOUCHES - 1;
        if (mem.smash && b.y < AIR_HIT + 10 && air.side === side && near > 40 && near < (serving ? 460 : 330) && air.t > 0.05) {
            const tx = clamp(air.x - d * (34 + 78 * L.speed) + mem.err * 0.5, bounds(side)[0], bounds(side)[1]);
            go(tx, 6);
            if (p.ground && air.t <= AIR_T + 0.02 && Math.abs(p.x - tx) < 40) { out.j = true; mem.jumped = true; }
            return out;
        }
        // De pie: pasarla ya, o prepararse el remate cerca de la red
        const set = !last && !serving && (mem.smash || st.touches === 0 && (NET_X - land.x) * d > 300);
        const setX = NET_X - d * 135;
        const push = Math.abs(b.vx) > 500 ? b.vx * KICK : 0;
        let off = set ? offsetTo(land.x, setX, false, push) : offsetTo(land.x, goal, true, push);
        // Desde ahí no llega al otro lado: acercarla a la red (o, si es el último toque, lo más tendida que pase)
        if (off === null) off = last ? d * 58 : (offsetTo(land.x, setX, false, push) || d * 30);
        go(land.x - off + mem.err * (last ? 0.5 : 1), 4);
        return out;
    }

    Nexus.games.volleyballLogic = {
        W, H, GROUND, NET_X, NET_TOP, NET_HW, BALL_R, BODY_R, BODY_UP, REACH, TOUCHES, TARGETS, LEVELS, SPEED, JUMP,
        rng, newMatch, placeServe, step, movePlayer, toss, predict, ai, isOver, pace, dirOf, sideOf, bounds
    };
})();

export const volleyballLogic = Nexus.games.volleyballLogic;
