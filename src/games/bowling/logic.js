/* ============================================================
   NEXUS ARCADE · games/bowling/logic.js
   Bolos (10 bolos): física, puntuación y CPU, sin nada de pantalla
   (se prueba en Node: tests/bowling_test.mjs).

   Pista reglamentaria en metros, vista desde arriba: x a lo ancho
   (0 en el centro, la pista mide 1,054 m), y a lo largo desde la
   línea de falta (0) hasta el bolo 1 (18,29 m). Canales a los lados.
   Bola de radio 0,109 m y 6,5 kg; bolos de 0,06 m de radio (en pie)
   y 1,5 kg, en triángulo con 30,48 cm entre centros.
   Lanzamiento: { x (sitio en la línea de falta), a (ángulo, rad),
   v (m/s), s (efecto −1…1: la bola derrapa en el aceite y engancha
   en los últimos metros hacia ese lado) }.
   Paso fijo de 1/400 s (determinista: los dos navegadores simulan
   lo mismo en las partidas online).
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
(function () {
    'use strict';

    const LANE_HW = 0.527, GUTTER = 0.235, WALL = LANE_HW + GUTTER + 0.05;   // media pista, canal y tabla lateral
    const HEAD_Y = 18.29, ROW = 0.264, GAP = 0.3048;
    const PIT_Y = HEAD_Y + 3 * ROW + 0.55;                    // final del suelo de bolos: detrás, el foso
    const OIL = 12.2;                                          // hasta aquí la bola derrapa (aceite); luego engancha
    const R_BALL = 0.109, R_PIN = 0.06, R_DOWN = 0.07, PIN_H = 0.381;
    const M_BALL = 6.5, M_PIN = 2.4;                           // (masa «efectiva» del bolo: la bola se desvía como en la realidad)
    const DT = 1 / 400;
    const V_MIN = 5.5, V_MAX = 10.5;
    const HOOK = 1.35;                                         // aceleración lateral (m/s²) con efecto máximo
    const KNOCK = 0.32;                                        // un bolo que sale a más de esto (m/s) cae
    const E_BALL_PIN = 0.55, E_PIN_PIN = 0.6, E_WALL = 0.45;
    const DEC_PIN = 2.6, DEC_BALL = 0.06;

    /** Sitio de los 10 bolos (índice 0 = bolo 1). */
    const SPOTS = [];
    for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) SPOTS.push({ x: (i - r / 2) * GAP, y: HEAD_Y + r * ROW });
    /** Vecinos en el triángulo (para saber si lo que queda en pie es un «split»). */
    const ADJ = SPOTS.map((a) => SPOTS.map((b, j) => j).filter((j) => { const b = SPOTS[j]; const d = Math.hypot(a.x - b.x, a.y - b.y); return d > 0.01 && d < GAP + 0.01; }));

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const fullRack = () => SPOTS.map((p) => ({ x: p.x, y: p.y, up: true }));

    // ── Simulación de un lanzamiento ────────────────────────
    /** pins: [{ x, y, up }] (los que no están, up = false y fuera) · th: lanzamiento. */
    function createSim(pins, th) {
        const v = clamp(+th.v || 8, V_MIN, V_MAX), a = clamp(+th.a || 0, -0.12, 0.12);
        const ball = { x: clamp(+th.x || 0, -LANE_HW + R_BALL, LANE_HW - R_BALL), y: 0, vx: v * Math.sin(a), vy: v * Math.cos(a), gutter: false, spin: clamp(+th.s || 0, -1, 1), roll: 0 };
        const P = pins.map((p, i) => ({ id: i, x: p.x, y: p.y, vx: 0, vy: 0, up: !!p.up, gone: !p.up, down: false, fell: 0, dir: 0, tilt: 0, wob: 0 }));
        return { ball, pins: P, t: 0, done: false, ev: { hits: [], pinHits: [], walls: [], firstHit: -1, gutterAt: -1, fallAt: [] } };
    }
    const rPin = (p) => (p.down ? R_DOWN : R_PIN);
    function pinActive(p) { return !p.gone; }

    function knockDown(sim, p, vx, vy) {
        if (p.down) return;
        p.down = true; p.fell = sim.t; p.dir = Math.atan2(vy, vx);
        sim.ev.fallAt.push({ id: p.id, t: sim.t });
    }

    function step(sim) {
        if (sim.done) return true;
        const b = sim.ball, P = sim.pins;
        // ── Bola ──
        if (b.y < PIT_Y + 1.5) {
            if (!b.gutter) {
                if (b.y > OIL && b.spin) b.vx += HOOK * b.spin * DT * Math.min(1, (b.y - OIL) / 1.5);
                const sp = Math.hypot(b.vx, b.vy), k = Math.max(0, sp - DEC_BALL * DT) / (sp || 1);
                b.vx *= k; b.vy *= k;
            }
            b.x += b.vx * DT; b.y += b.vy * DT;
            b.roll += Math.hypot(b.vx, b.vy) * DT / R_BALL;
            // Al canal: ya no toca nada y rueda recta hasta el foso
            if (!b.gutter && b.y < HEAD_Y + 3 * ROW + 0.2 && Math.abs(b.x) > LANE_HW) {
                b.gutter = true; b.x = Math.sign(b.x) * (LANE_HW + GUTTER / 2); b.vx = 0; sim.ev.gutterAt = sim.t;
            }
            if (!b.gutter && Math.abs(b.x) > WALL - R_BALL) { b.x = Math.sign(b.x) * (WALL - R_BALL); b.vx = -b.vx * 0.3; }
        }
        // ── Bolos ──
        for (const p of P) {
            if (!pinActive(p) || (!p.vx && !p.vy)) continue;
            p.x += p.vx * DT; p.y += p.vy * DT;
            const sp = Math.hypot(p.vx, p.vy), dec = (p.down ? DEC_PIN : DEC_PIN * 2.2) * DT;
            if (sp <= dec) { p.vx = 0; p.vy = 0; } else { const k = (sp - dec) / sp; p.vx *= k; p.vy *= k; }
            // Tablas laterales (los bolos rebotan y vuelven a la pista) y foso
            if (Math.abs(p.x) > WALL - rPin(p)) { p.x = Math.sign(p.x) * (WALL - rPin(p)); p.vx = -p.vx * E_WALL; sim.ev.walls.push(Math.min(1, sp / 4)); knockDown(sim, p, p.vx, p.vy); }
            if (p.y > PIT_Y) { p.gone = true; knockDown(sim, p, p.vx, p.vy); }
            if (Math.abs(p.x) > LANE_HW + 0.02 && p.y < PIT_Y) knockDown(sim, p, p.vx, p.vy);
        }
        // ── Choques ──
        if (!b.gutter) for (const p of P) {
            if (!pinActive(p)) continue;
            const dx = p.x - b.x, dy = p.y - b.y, min = R_BALL + rPin(p), d2 = dx * dx + dy * dy;
            if (d2 >= min * min) continue;
            const d = Math.sqrt(d2) || 1e-6, nx = dx / d, ny = dy / d, over = min - d;
            p.x += nx * over; p.y += ny * over;
            const rel = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny;
            if (rel <= 0) continue;
            const j = (1 + E_BALL_PIN) * rel / (1 / M_BALL + 1 / M_PIN);
            b.vx -= j * nx / M_BALL; b.vy -= j * ny / M_BALL;
            p.vx += j * nx / M_PIN; p.vy += j * ny / M_PIN;
            if (sim.ev.firstHit < 0) sim.ev.firstHit = p.id;
            sim.ev.hits.push(Math.min(1, rel / 9));
            if (Math.hypot(p.vx, p.vy) > KNOCK) knockDown(sim, p, p.vx, p.vy);
        }
        for (let i = 0; i < P.length; i++) {
            const a = P[i]; if (!pinActive(a)) continue;
            for (let k = i + 1; k < P.length; k++) {
                const c = P[k]; if (!pinActive(c)) continue;
                const dx = c.x - a.x, dy = c.y - a.y, min = rPin(a) + rPin(c), d2 = dx * dx + dy * dy;
                if (d2 >= min * min) continue;
                const d = Math.sqrt(d2) || 1e-6, nx = dx / d, ny = dy / d, over = (min - d) / 2;
                a.x -= nx * over; a.y -= ny * over; c.x += nx * over; c.y += ny * over;
                const rel = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
                if (rel <= 0) continue;
                const j = (1 + E_PIN_PIN) * rel / 2;
                a.vx -= j * nx; a.vy -= j * ny; c.vx += j * nx; c.vy += j * ny;
                sim.ev.pinHits.push(Math.min(1, rel / 5));
                // Un bolo que va cayendo tumba al que toca; uno en pie que sale empujado, también
                // Un bolo cae si sale despedido con fuerza (los que ruedan ya caídos tumban a otros si van rápido)
                if (Math.hypot(a.vx, a.vy) > KNOCK) knockDown(sim, a, a.vx, a.vy);
                if (Math.hypot(c.vx, c.vy) > KNOCK) knockDown(sim, c, c.vx, c.vy);
            }
        }
        // Los que caen se inclinan del todo en 0,3 s
        for (const p of P) if (p.down && p.tilt < 1) p.tilt = Math.min(1, (sim.t - p.fell) / 0.3);
        sim.t += DT;
        const still = P.every((p) => !pinActive(p) || (!p.vx && !p.vy && (!p.down || p.tilt >= 1)));
        if ((b.y > PIT_Y + 1.2 && still) || sim.t > 9) {
            sim.done = true;
            for (const p of P) { p.vx = 0; p.vy = 0; if (p.down) p.tilt = 1; }
        }
        return sim.done;
    }
    function run(sim) { while (!step(sim)) { /* nada */ } return sim; }
    /** Bolos que siguen en pie tras la tirada (los derribados se retiran: la máquina barre la madera muerta). */
    const standingAfter = (sim) => sim.pins.map((p) => ({ x: p.x, y: p.y, up: !p.gone && !p.down }));
    const countUp = (pins) => pins.filter((p) => p.up).length;

    /** ¿Split? Tras la primera bola: el 1 caído y lo que queda en pie, en grupos separados. */
    function isSplit(pins) {
        const up = pins.map((p, i) => (p.up ? i : -1)).filter((i) => i >= 0);
        if (pins[0].up || up.length < 2) return false;
        const seen = new Set([up[0]]), todo = [up[0]], set = new Set(up);
        while (todo.length) { const i = todo.pop(); for (const j of ADJ[i]) if (set.has(j) && !seen.has(j)) { seen.add(j); todo.push(j); } }
        return seen.size < up.length;
    }

    // ── Partida y puntuación ────────────────────────────────
    /** players: número de jugadores (1–4). Cada uno tira un cuadro entero y pasa al siguiente. */
    function newGame(players = 1) {
        return { n: clamp(players | 0, 1, 4), frames: Array.from({ length: clamp(players | 0, 1, 4) }, () => []), cur: 0, frame: 0, roll: 0, pins: fullRack(), over: false, rolls: 0, splitNow: false };
    }
    /** Puntuación de una lista de cuadros [[r1, r2, r3?], …]: { totals (acumulado por cuadro o null), total }. */
    function score(frames) {
        const flat = frames.flat(), totals = [];
        let i = 0, sum = 0;
        for (let f = 0; f < 10 && f < frames.length; f++) {
            const fr = frames[f];
            if (f < 9) {
                if (fr[0] === 10) { const a = flat[i + 1], b = flat[i + 2]; if (a === undefined || b === undefined) { totals.push(null); i += 1; continue; } sum += 10 + a + b; i += 1; }
                else if (fr.length < 2) { totals.push(null); break; }
                else if (fr[0] + fr[1] === 10) { const a = flat[i + 2]; if (a === undefined) { totals.push(null); i += 2; continue; } sum += 10 + a; i += 2; }
                else { sum += fr[0] + fr[1]; i += 2; }
            } else {
                const need = fr[0] === 10 || (fr[0] + (fr[1] || 0) === 10 && fr.length >= 2) ? 3 : 2;
                if (fr.length < need) { totals.push(null); break; }
                sum += fr.reduce((n, x) => n + x, 0);
            }
            totals.push(sum);
        }
        let last = 0; for (const t of totals) if (t !== null) last = t;
        return { totals, total: last };
    }
    /** Lo que se apunta en la hoja: 'X', '/', '-' o la cifra, por tirada de un cuadro. */
    function marks(fr, f) {
        const out = [];
        for (let k = 0; k < fr.length; k++) {
            const v = fr[k];
            if (f < 9) out.push(k === 0 ? (v === 10 ? 'X' : v ? String(v) : '-') : (fr[0] + v === 10 ? '/' : v ? String(v) : '-'));
            else {
                // Décimo cuadro: tras pleno o semipleno hay bolos nuevos
                const fresh = k === 0 || (k === 1 && fr[0] === 10) || (k === 2 && (fr[1] === 10 || (fr[0] !== 10 && fr[0] + fr[1] === 10) || (fr[0] === 10 && fr[1] === 10)));
                const spare = !fresh && ((k === 1 && fr[0] + v === 10) || (k === 2 && fr[0] === 10 && fr[1] !== 10 && fr[1] + v === 10));
                out.push(fresh && v === 10 ? 'X' : spare ? '/' : v ? String(v) : '-');
            }
        }
        return out;
    }
    /** Bolos en pie antes de la tirada actual ¿son un bastidor nuevo? */
    const freshRack = (st) => countUp(st.pins) === 10 && st.pins.every((p, i) => p.up && Math.abs(p.x - SPOTS[i].x) < 1e-6 && Math.abs(p.y - SPOTS[i].y) < 1e-6);

    /**
     * Apunta una tirada (sim terminada). Devuelve { knocked, strike, spare, split, frameDone, next, over }.
     * Reglas: 2 bolas por cuadro (pleno: sólo 1); en el décimo, con pleno o semipleno hay 3 bolas y bolos nuevos.
     */
    function applyRoll(st, sim) {
        const before = countUp(st.pins), after = standingAfter(sim), knocked = before - countUp(after);
        const fr = st.frames[st.cur][st.frame] || (st.frames[st.cur][st.frame] = []);
        fr.push(knocked);
        st.rolls++;
        const out = { knocked, strike: false, spare: false, split: false, frameDone: false, over: false, player: st.cur, frame: st.frame };
        const tenth = st.frame === 9;
        const wasFresh = before === 10;
        if (wasFresh && knocked === 10) out.strike = true;
        else if (!wasFresh && countUp(after) === 0) out.spare = true;
        if (wasFresh && !out.strike) out.split = isSplit(after);
        st.splitNow = out.split;
        st.pins = after;
        if (!tenth) {
            if (out.strike || fr.length === 2) out.frameDone = true;
        } else {
            const bonus = fr[0] === 10 || (fr.length >= 2 && fr[0] + fr[1] === 10);
            if (fr.length === 3 || (fr.length === 2 && !bonus)) out.frameDone = true;
            else if (out.strike || out.spare) st.pins = fullRack();
        }
        if (out.frameDone) {
            st.pins = fullRack(); st.splitNow = false;
            st.cur++;
            if (st.cur >= st.n) { st.cur = 0; st.frame++; }
            if (st.frame >= 10) { st.over = true; out.over = true; }
        }
        st.roll = (st.frames[st.cur][st.frame] || []).length;
        return out;
    }
    /** Clasificación: [{ p, total }] de mayor a menor. */
    function standings(st) { return st.frames.map((f, p) => ({ p, total: score(f).total })).sort((a, b) => b.total - a.total || a.p - b.p); }

    // ── CPU ─────────────────────────────────────────────────
    /** Dónde va la bola sin bolos: x al llegar a la altura y (para apuntar y para la guía). */
    function pathX(th, y) {
        const sim = createSim([], th);
        while (sim.ball.y < y && sim.t < 6 && !sim.ball.gutter) step(sim);
        return sim.ball.gutter ? null : sim.ball.x;
    }
    /** Recorrido de la bola sin bolos (puntos { x, y } cada ~0,5 m) hasta maxY. */
    function path(th, maxY = PIT_Y) {
        const sim = createSim([], th), pts = [{ x: sim.ball.x, y: 0 }];
        let next = 0.5;
        while (sim.ball.y < maxY && sim.t < 6) { step(sim); if (sim.ball.y >= next) { pts.push({ x: sim.ball.x, y: sim.ball.y, gutter: sim.ball.gutter }); next += 0.5; } if (sim.ball.gutter) break; }
        return pts;
    }
    /** Ángulo para que la bola llegue a (tx, ty) saliendo de x0 con velocidad v y efecto s. */
    function aimAngle(x0, tx, ty, v, s) {
        let a = Math.atan2(tx - x0, ty);
        for (let k = 0; k < 3; k++) { const x = pathX({ x: x0, a, v, s }, ty); if (x === null) break; a += Math.atan2(tx - x, ty) * 0.95; }
        return clamp(a, -0.12, 0.12);
    }
    const LEVELS = {
        easy: { ex: 0.07, ea: 0.011, ev: 0.7, es: 0.3, sims: 6 },
        normal: { ex: 0.035, ea: 0.0055, ev: 0.4, es: 0.15, sims: 14 },
        hard: { ex: 0.014, ea: 0.0022, ev: 0.18, es: 0.06, sims: 26 },
        master: { ex: 0.006, ea: 0.0009, ev: 0.08, es: 0.025, sims: 40 }
    };
    /** Tirada de la CPU para los bolos en pie. hand: 1 = diestro (engancha a la izquierda), −1 = zurdo. */
    function aiThrow(pins, level, rand = Math.random, hand = 1) {
        const Lv = LEVELS[level] || LEVELS.normal, up = pins.map((p, i) => ({ ...p, i })).filter((p) => p.up);
        if (!up.length) return { x: 0, a: 0, v: 8, s: 0 };
        const cands = [];
        const full = up.length === 10;
        // Objetivos: la «bolsa» (entre el 1 y el 3) con pleno; si no, cada bolo y los huecos entre dos
        const targets = [];
        if (full) for (const off of [0.045, 0.055, 0.065, 0.075, 0.085]) targets.push({ x: hand * off, y: HEAD_Y - 0.02 });
        else {
            for (const p of up) for (const off of [-0.07, 0, 0.07]) targets.push({ x: p.x + off, y: p.y - 0.05 });
            for (let i = 0; i < up.length; i++) for (let k = i + 1; k < up.length; k++) if (Math.hypot(up[i].x - up[k].x, up[i].y - up[k].y) < 0.65) targets.push({ x: (up[i].x + up[k].x) / 2, y: Math.min(up[i].y, up[k].y) - 0.05 });
        }
        const spins = full ? [0.75 * hand, 0.55 * hand, 0.35 * hand] : [0, 0.4 * hand];
        for (const t of targets) for (const s of spins) for (const v of full ? [8.6, 9.2] : [8.8]) {
            const x0 = clamp(-hand * (Math.abs(s) * 0.18) + t.x * 0.35, -0.42, 0.42);
            cands.push({ x: x0, a: aimAngle(x0, t.x, t.y, v, s), v, s });
        }
        // Se prueban (con un poco de error, como lo tiraría) y se elige la que más tira de media
        const pick = cands.length > Lv.sims ? cands.filter((_, i) => i % Math.ceil(cands.length / Lv.sims) === 0) : cands;
        let best = pick[0], bestScore = -1;
        for (const c of pick) {
            let sc = 0;
            for (const da of [0, Lv.ea * 0.8, -Lv.ea * 0.8]) sc += 10 - countUp(standingAfter(run(createSim(pins, { ...c, a: c.a + da }))));
            if (sc > bestScore) { bestScore = sc; best = c; }
        }
        const n = (e) => (rand() * 2 - 1) * e;
        return { x: clamp(best.x + n(Lv.ex), -LANE_HW + R_BALL, LANE_HW - R_BALL), a: clamp(best.a + n(Lv.ea), -0.12, 0.12), v: clamp(best.v + n(Lv.ev), V_MIN, V_MAX), s: clamp(best.s + n(Lv.es), -1, 1) };
    }

    Nexus.games.bowlingLogic = {
        LANE_HW, GUTTER, WALL, HEAD_Y, PIT_Y, OIL, R_BALL, R_PIN, R_DOWN, PIN_H, DT, V_MIN, V_MAX, SPOTS, LEVELS,
        fullRack, createSim, step, run, standingAfter, countUp, isSplit, newGame, score, marks, freshRack, applyRoll, standings,
        pathX, path, aimAngle, aiThrow, clamp
    };
})();

export const bowlingLogic = Nexus.games.bowlingLogic;
