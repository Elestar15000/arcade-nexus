/* ============================================================
   NEXUS ARCADE · games/pingpong/logic.js
   Tenis de mesa en 3D: física de la bola, reglas y CPU. Sin nada
   de pantalla (se prueba en Node: tests/pingpong_test.mjs).

   Unidades reales (metros, segundos). Mesa reglamentaria de
   2,74 × 1,525 m con la red (15,25 cm) en y = 0. El jugador 0
   está en el lado y < 0 (el de la cámara) y el 1 en y > 0.
   x: a lo ancho · y: a lo largo · z: altura sobre la mesa.

   Cada golpe se decide al llegar la bola al «punto de contacto»
   del que recibe (la bola ya ha botado en su campo: al cruzar la
   línea de fondo o, si es corta, en lo alto del bote). Si la pala
   está ahí, la bola sale hacia un punto del campo rival que se
   calcula con la pala: su posición sobre la bola (dirección), su
   velocidad (potencia y efecto) y la calidad del contacto. Los
   golpes malos fallan solos: a la red o fuera.
   Reglas: partidas a 11 con 2 de ventaja, dos saques cada uno
   (uno a uno desde 10-10), el saque bota primero en el campo
   propio y, si toca la red y entra, se repite (let).
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
(function () {
    'use strict';

    const TL = 2.74, TW = 1.525, HL = TL / 2, HW = TW / 2;
    const NET_H = 0.1525, NET_OUT = 0.1525;           // altura de la red y lo que sobresale por cada lado
    const R = 0.02, G = 9.81, SPIN_G = 3.2;            // radio de la bola · gravedad · efecto (Magnus, vertical)
    const DT = 1 / 240;
    const BOUNCE = 0.86;                               // restitución en la mesa
    const FLOOR = -0.76;                               // suelo (bajo la mesa)
    const CONTACT_Y = 1.42;                            // donde se golpea una bola larga (algo detrás de la línea de fondo)
    const REACH = 0.17;                                // alcance de la pala alrededor de su centro (pala + brazo)

    const LEVELS = {
        easy:   { speed: 1.5, react: 0.34, err: 0.28, power: 0.25, aim: 0.25, miss: 0.16, serve: 0.2, fault: 0.17 },
        normal: { speed: 2.3, react: 0.22, err: 0.17, power: 0.45, aim: 0.5, miss: 0.08, serve: 0.45, fault: 0.11 },
        hard:   { speed: 3.2, react: 0.14, err: 0.1, power: 0.65, aim: 0.75, miss: 0.04, serve: 0.7, fault: 0.075 },
        master: { speed: 4.4, react: 0.08, err: 0.055, power: 0.82, aim: 0.92, miss: 0.015, serve: 0.9, fault: 0.05 }
    };

    // ── Azar con semilla ───────────────────────────────────
    function rng(seed) {
        let s = seed >>> 0 || 1;
        return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    }
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const sideOf = (y) => (y < 0 ? 0 : 1);
    const dirOf = (p) => (p === 0 ? 1 : -1);          // hacia dónde va la bola que golpea p

    // ── Partido ────────────────────────────────────────────
    /** opts: { points: 11, games: 1 (al mejor de), seed, server } */
    function newMatch(opts = {}) {
        const st = {
            points: opts.points || 11, bestOf: opts.games || 1,
            score: [0, 0], games: [0, 0], history: [],
            firstServer: opts.server === 1 ? 1 : 0, server: opts.server === 1 ? 1 : 0,
            phase: 'serve',                    // serve · live · point · over
            ball: { x: 0, y: -HL - 0.2, z: 0.3, vx: 0, vy: 0, vz: 0, spin: 0, side: 0 },
            hitter: -1, bounces: [0, 0], serving: false, serveBounce: false, rally: 0,
            timer: 0, winner: -1, last: null, events: [],
            stats: [newStats(), newStats()],
            rand: rng(opts.seed || 1)
        };
        placeServe(st);
        return st;
    }
    function newStats() { return { points: 0, aces: 0, smashes: 0, winners: 0, errors: 0, maxRally: 0, maxDeficit: 0, shutout: false, comeback: false }; }

    /** Pone la bola en la mano del que saca. */
    function placeServe(st) {
        const s = st.server, b = st.ball;
        Object.assign(b, { x: s === 0 ? 0.25 : -0.25, y: -dirOf(s) * (HL + 0.12), z: 0.22, vx: 0, vy: 0, vz: 0, spin: 0 });
        st.phase = 'serve'; st.hitter = -1; st.bounces = [0, 0]; st.serving = false; st.serveBounce = false; st.rally = 0; st.timer = 0;
        st.contact = null;
    }

    /** Quién saca según el marcador: dos saques cada uno; desde 10-10 (o el equivalente), uno. */
    function serverFor(st) {
        const total = st.score[0] + st.score[1], base = (st.points - 1) * 2;
        const turns = total < base ? Math.floor(total / 2) : (st.points - 1) + (total - base);
        const gameFirst = (st.firstServer + st.games[0] + st.games[1]) % 2;     // en cada juego empieza sacando el otro
        return (gameFirst + turns) % 2;
    }

    // ── Trayectorias ───────────────────────────────────────
    const gEff = (spin) => G + spin * SPIN_G;
    /**
     * Velocidad para ir de la bola a (tx, ty) en la mesa en un tiempo T, con el efecto dado.
     * Devuelve { vx, vy, vz } (vz para llegar a la altura de la bola, R).
     */
    function solve(b, tx, ty, T, spin) {
        const g = gEff(spin);
        return { vx: (tx - b.x) / T, vy: (ty - b.y) / T, vz: (R - b.z + 0.5 * g * T * T) / T };
    }
    /** Altura de la bola al pasar por la red (y = 0) con esa velocidad, o null si no la cruza. */
    function zAtNet(b, v, spin) {
        if (Math.sign(v.vy) === Math.sign(b.y) || v.vy === 0) return null;
        const t = -b.y / v.vy;
        return b.z + v.vz * t - 0.5 * gEff(spin) * t * t;
    }
    /** Ajusta T para que la bola pase por encima de la red con un margen. */
    function solveClear(b, tx, ty, T, spin, margin) {
        let v = solve(b, tx, ty, T, spin);
        for (let k = 0; k < 14; k++) {
            const zn = zAtNet(b, v, spin);
            if (zn === null || zn >= NET_H + R + margin) break;
            T *= 1.08; v = solve(b, tx, ty, T, spin);
        }
        return v;
    }

    // ── Golpes ─────────────────────────────────────────────
    /**
     * Golpea la bola el jugador p con una «intención» ya decidida.
     * shot: { tx, ty, T, spin, err } (err: imprecisión 0..1 → desvío del objetivo y de la altura)
     */
    function strike(st, p, shot) {
        const b = st.ball, r = st.rand, d = dirOf(p);
        const e = shot.err || 0, n = () => (r() + r() + r() - 1.5) / 1.5;      // normal aproximada en [-1, 1]
        const tx = shot.tx + n() * e * 1.0;
        const ty = d * Math.abs(shot.ty + n() * e * 0.75);
        const spin = clamp(shot.spin, -1, 1);
        const v = solveClear(b, tx, ty, shot.T, spin, 0.02 + (1 - e) * 0.03);
        // Golpe malo: la altura se va (a la red o largo)
        v.vz += n() * e * 1.7;
        if (shot.fault === 'net') v.vz -= 1.4 + r() * 0.8;
        else if (shot.fault === 'long') { v.vy *= 1.35; v.vz += 0.6; }
        else if (shot.fault === 'wide') v.vx += Math.sign(v.vx || 1) * (1.6 + r());
        b.vx = v.vx; b.vy = v.vy; b.vz = v.vz; b.spin = spin;
        st.hitter = p; st.bounces = [0, 0]; st.contact = null;
        st.rally++;
        st.events.push({ t: 'hit', p, power: clamp(Math.hypot(v.vx, v.vy) / 14, 0, 1), smash: !!shot.smash, x: b.x, y: b.y, z: b.z });
        if (shot.smash) st.stats[p].smashes++;
        st.lastSmash = !!shot.smash;
    }

    /**
     * Golpe de una persona a partir de su pala. pad: { x, z, vx, vz } (posición y velocidad de la pala, en m y m/s).
     * Devuelve false si la pala no llega a la bola.
     */
    function humanHit(st, p, pad) {
        const b = st.ball;
        const dx = b.x - pad.x, dz = b.z - pad.z, dist = Math.hypot(dx, dz);
        if (dist > REACH) return false;
        const q = 1 - dist / REACH;                                     // calidad del contacto (1 = en el centro)
        const sp = Math.hypot(pad.vx, pad.vz);
        const power = clamp(sp / 4.5, 0, 1);
        const high = b.z > 0.28;
        const smash = high && power > 0.62 && pad.vz < -0.4;
        // Dirección: donde está la pala respecto a la bola (golpear por la derecha la manda a la izquierda) y su barrido
        const tx = clamp(dx * 4.2 + pad.vx * 0.22 + b.x * 0.25, -HW * 1.35, HW * 1.35);
        const ty = 0.45 + power * 0.8 + (smash ? 0.05 : 0);
        const T = smash ? 0.3 : 0.98 - power * 0.5;
        const spin = clamp(pad.vz * 0.45, -1, 1) * (smash ? 0.3 : 1);
        strike(st, p, { tx, ty, T, spin, smash, err: clamp((1 - q) * 0.75 + power * 0.18 + (smash && b.z < 0.4 ? 0.2 : 0), 0, 1) });
        return true;
    }

    /** Saque: tx = hacia dónde (−1..1), power 0..1, spin −1..1 (cortado / liftado). */
    function serve(st, p, opts = {}) {
        if (st.phase !== 'serve' || st.server !== p) return false;
        const b = st.ball, d = dirOf(p), r = st.rand;
        const power = clamp(opts.power === undefined ? 0.4 : opts.power, 0, 1);
        const aim = clamp(opts.aim || 0, -1, 1);
        // Primer bote en el campo propio, cerca de la red si es corto
        const b1 = { x: b.x * 0.6 + aim * 0.15, y: -d * (0.42 + power * 0.35) };
        const T1 = 0.42 - power * 0.12;
        const v = solve(b, b1.x, b1.y, T1, 0);
        b.vx = v.vx; b.vy = v.vy; b.vz = v.vz; b.spin = clamp(opts.spin || 0, -1, 1);
        // Segundo bote (campo rival): se calcula al botar en el propio
        st.serveTarget = { x: clamp(aim * HW * 0.85 + (r() - 0.5) * 0.06, -HW + 0.05, HW - 0.05), y: d * (0.55 + power * 0.65), T: 0.62 - power * 0.26 };
        st.phase = 'live'; st.serving = true; st.serveBounce = false; st.netTouch = false; st.hitter = p; st.bounces = [0, 0]; st.rally = 1;
        st.events.push({ t: 'serve', p });
        return true;
    }

    // ── Paso de la física ──────────────────────────────────
    /** Avanza dt segundos. inputs[p]: { pad: {x, z, vx, vz} } para personas (lo usa la propia lógica al llegar la bola). */
    function step(st, dt, ctl = {}) {
        if (st.phase === 'point') {
            st.timer -= dt;
            if (st.timer <= 0) nextPoint(st);
            return;
        }
        if (st.phase !== 'live') return;
        let left = Math.min(dt, 0.1);
        while (left > 1e-9 && st.phase === 'live') {
            const h = Math.min(DT, left); left -= h;
            sub(st, h, ctl);
        }
    }

    function sub(st, h, ctl) {
        const b = st.ball;
        const prev = { x: b.x, y: b.y, z: b.z };
        b.vz -= gEff(b.spin) * h;
        const drag = 1 - 0.06 * h;
        b.vx *= drag; b.vy *= drag;
        b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
        b.spin *= 1 - 0.15 * h;

        // Red: cruza y = 0 por debajo del borde → se queda en el campo del que golpeó
        if (Math.sign(prev.y) !== Math.sign(b.y) && prev.y !== 0) {
            const t = prev.y / (prev.y - b.y), zx = prev.z + (b.z - prev.z) * t, xx = prev.x + (b.x - prev.x) * t;
            if (zx < NET_H + R && zx > -0.02 && Math.abs(xx) < HW + NET_OUT) {
                b.y = Math.sign(prev.y) * (R + 0.002); b.vy *= -0.18; b.vx *= 0.4; b.vz = Math.min(b.vz, 0) * 0.3;
                st.events.push({ t: 'net', x: b.x, z: zx });
                st.netTouch = true;
                if (!st.serving) return point(st, 1 - st.hitter, 'net');
            } else if (zx < NET_H + R + 0.03 && Math.abs(xx) < HW + NET_OUT) {
                st.netTouch = true; st.events.push({ t: 'netcord', x: xx, z: zx });          // roza la red y pasa
            }
        }

        // Mesa
        if (b.z <= R && b.vz < 0 && Math.abs(b.x) <= HW + R * 0.5 && Math.abs(b.y) <= HL + R * 0.5 && prev.z >= R - 0.03) {
            b.z = R; b.vz = -b.vz * BOUNCE;
            // El efecto cambia la salida del bote: liftado corre más, cortado frena
            const k = 1 + 0.16 * b.spin;
            b.vx *= 0.97; b.vy *= k; b.spin *= 0.55;
            const s = sideOf(b.y);
            st.events.push({ t: 'bounce', x: b.x, y: b.y, side: s });
            if (onBounce(st, s)) return;
        }

        // Momento de golpear para el que recibe
        const recv = st.serving && !st.serveBounce ? -1 : 1 - st.hitter;
        if (recv >= 0 && st.bounces[recv] === 1 && !st.contact) {
            const toward = dirOf(recv) * b.vy < 0;                  // va hacia el fondo de recv
            const pastLine = Math.abs(b.y) >= CONTACT_Y && sideOf(b.y) === recv;
            const apex = b.vz <= 0 && prev.z > b.z && sideOf(b.y) === recv && Math.abs(b.y) < CONTACT_Y && willDoubleBounce(st);
            if ((toward && pastLine) || apex) {
                st.contact = { p: recv, x: b.x, y: b.y, z: b.z };
                const c = ctl[recv];
                if (c && c.hit) { if (!c.hit(st, recv)) st.contact.missed = true; }
                else if (c && c.pad) { if (!humanHit(st, recv, c.pad)) st.contact.missed = true; }
                else st.contact.missed = true;
                if (st.contact && st.contact.missed) st.events.push({ t: 'miss', p: recv });
            }
        }

        // Fuera: suelo o muy lejos
        if (b.z < FLOOR || Math.abs(b.y) > HL + 2.2 || Math.abs(b.x) > HW + 2) {
            const recv2 = 1 - st.hitter;
            if (st.bounces[recv2] >= 1) return point(st, st.hitter, st.contact && st.contact.missed ? 'missed' : 'winner');
            return point(st, recv2, 'out');
        }
    }

    /** ¿Botará otra vez en su campo antes de llegar a la línea de contacto? */
    function willDoubleBounce(st) {
        const b = st.ball, g = gEff(b.spin);
        // tiempo hasta caer otra vez a la mesa (desde el punto alto, vz <= 0)
        const t = (b.vz + Math.sqrt(Math.max(0, b.vz * b.vz + 2 * g * (b.z - R)))) / g;
        return Math.abs(b.y + b.vy * t) < CONTACT_Y;
    }

    /** Bote en la mesa del lado s. Devuelve true si acaba el punto. */
    function onBounce(st, s) {
        if (st.serving && !st.serveBounce) {
            if (s !== st.hitter) return point(st, 1 - st.hitter, 'serve');       // el saque tiene que botar primero en el campo propio
            st.serveBounce = true;
            const t = st.serveTarget, b = st.ball;
            const v = solveClear(b, t.x, t.y, t.T, b.spin, 0.012);
            b.vx = v.vx; b.vy = v.vy; b.vz = v.vz;
            st.netTouch = false;
            return false;
        }
        if (s === st.hitter) return point(st, 1 - st.hitter, st.serving ? 'serve' : 'own');
        // Bote en el campo del que recibe
        if (st.serving && st.netTouch) { st.events.push({ t: 'let' }); placeServe(st); return true; }      // let: se repite
        st.bounces[s]++;
        if (st.bounces[s] >= 2) return point(st, st.hitter, 'winner');
        st.serving = false;
        return false;
    }

    function point(st, w, why) {
        const l = 1 - w, s = st.stats;
        if ((why === 'winner' || why === 'missed') && st.rally <= 1) why = 'ace';
        st.score[w]++;
        s[w].points++;
        if (why === 'ace') s[w].aces++;
        if (why === 'winner' || why === 'ace') s[w].winners++;
        if (['net', 'out', 'own', 'serve'].includes(why)) s[l].errors++;
        s[0].maxRally = s[1].maxRally = Math.max(s[0].maxRally, st.rally);
        s[l].maxDeficit = Math.max(s[l].maxDeficit, st.score[w] - st.score[l]);
        st.last = { winner: w, why, rally: st.rally, smash: st.events.some(e => e.t === 'hit' && e.smash && e.p === w) };
        st.events.push({ t: 'point', w, why });
        st.phase = 'point'; st.timer = 1.3; st.serving = false; st.contact = null;
        // ¿Fin del juego?
        const [a, b] = st.score;
        if (Math.max(a, b) >= st.points && Math.abs(a - b) >= 2) {
            const gw = a > b ? 0 : 1;
            st.games[gw]++;
            if (Math.min(a, b) === 0) s[gw].shutout = true;
            if (s[gw].maxDeficit >= 5) s[gw].comeback = true;
            st.history.push([a, b]);
            st.events.push({ t: 'game', w: gw, score: [a, b] });
            s[0].maxDeficit = s[1].maxDeficit = 0;
            if (st.games[gw] > st.bestOf / 2) { st.winner = gw; st.phase = 'over'; st.events.push({ t: 'over', w: gw }); return true; }
            st.gameEnd = true; st.timer = 2.2;
        }
        return true;
    }

    function nextPoint(st) {
        if (st.gameEnd) { st.score = [0, 0]; st.gameEnd = false; }
        st.server = serverFor(st);
        placeServe(st);
    }

    // ── Predicción (para la CPU y para dibujar la pala) ─────
    /**
     * Simula la bola sin golpes hasta el punto de contacto de p (o hasta que acaba).
     * → { x, y, z, t } o null si no llegará a ese punto (ya botó dos veces, va fuera, a la red…).
     */
    function predictContact(st, p, maxT = 3) {
        if (st.phase !== 'live') return null;
        const sim = {
            ...st, ball: { ...st.ball }, bounces: st.bounces.slice(), events: [], stats: [newStats(), newStats()],
            score: st.score.slice(), games: st.games.slice(), history: [], serveTarget: st.serveTarget && { ...st.serveTarget },
            rand: rng(7), contact: null
        };
        let t = 0, found = null;
        const probe = { [p]: { hit: (s) => { found = { x: s.ball.x, y: s.ball.y, z: s.ball.z, t }; return false; } } };
        while (t < maxT && sim.phase === 'live' && !found) { sub(sim, DT, probe); t += DT; }
        return found;
    }

    // ── CPU ────────────────────────────────────────────────
    /**
     * Mueve la pala de la CPU (jugador p) y decide su golpe. mem: memoria propia entre fotogramas.
     * Devuelve { x, z } (posición de la pala) y deja en ctl[p].hit la función que golpea al llegar la bola.
     */
    function ai(st, p, level, mem, dt, foe) {
        const L = LEVELS[level] || LEVELS.normal, r = st.rand;
        if (!mem.pad) mem.pad = { x: 0, z: 0.25 };
        mem.t = (mem.t || 0) + dt;
        // Objetivo: el punto de contacto (recalculado con algo de retraso, según el nivel)
        if (st.phase === 'live' && st.hitter !== p) {
            if (!mem.plan || mem.planFor !== st.rally) {
                mem.wait = (mem.wait || 0) + dt;
                if (mem.wait >= L.react) {
                    const c = predictContact(st, p);
                    mem.plan = c ? { x: c.x + (r() - 0.5) * L.err * 0.25, z: c.z + (r() - 0.5) * L.err * 0.2 } : null;
                    mem.planFor = st.rally; mem.wait = 0;
                    mem.flub = r() < L.miss;
                }
            }
        } else if (st.phase === 'serve' && st.server === p) mem.plan = { x: st.ball.x - 0.03, z: st.ball.z };
        else { mem.plan = { x: 0, z: 0.3 }; mem.planFor = -1; }
        const tgt = mem.plan || { x: 0, z: 0.3 };
        const pad = mem.pad, max = L.speed * dt;
        const dx = tgt.x - pad.x, dz = tgt.z - pad.z, dd = Math.hypot(dx, dz);
        if (dd > 1e-6) { const k = Math.min(1, max / dd); pad.x += dx * k; pad.z += dz * k; }
        pad.x = clamp(pad.x, -HW - 0.6, HW + 0.6); pad.z = clamp(pad.z, -0.05, 1.1);
        // El golpe, cuando llegue la bola
        const hit = (s) => {
            const b = s.ball;
            if (mem.flub || Math.hypot(b.x - pad.x, b.z - pad.z) > REACH) return false;
            const high = b.z > 0.3, smash = high && r() < L.power * 0.9;
            // Apunta lejos de la pala rival y, en los mejores niveles, a las esquinas
            const away = foe && typeof foe.x === 'number' ? -Math.sign(foe.x || (r() - 0.5)) : (r() < 0.5 ? -1 : 1);
            const tx = clamp(away * HW * (0.25 + L.aim * 0.6) * (r() * 0.6 + 0.4) + (r() - 0.5) * 0.3, -HW * 0.95, HW * 0.95);
            const power = clamp(L.power * (0.6 + r() * 0.5) + (high ? 0.2 : 0), 0, 1);
            const ty = 0.5 + power * 0.72;
            // Fallo no forzado: más probable con bolas rápidas o remates
            const inSp = Math.hypot(b.vx, b.vy), pf = L.fault * (0.55 + inSp / 9 + (s.lastSmash ? 0.8 : 0) + power * 0.4);
            const fault = r() < pf ? ['net', 'long', 'wide'][Math.floor(r() * 3)] : null;
            strike(s, p, { fault, tx, ty, T: smash ? 0.34 : 0.98 - power * 0.48, spin: (r() - 0.35) * 0.9, smash, err: clamp(L.err * (0.6 + r() * 0.8) + (smash ? 0.05 : 0), 0, 1) });
            return true;
        };
        // Saque de la CPU
        if (st.phase === 'serve' && st.server === p) {
            mem.serveT = (mem.serveT || 0) + dt;
            if (mem.serveT > 0.9 + r() * 0.5) {
                mem.serveT = 0;
                serve(st, p, { aim: (r() - 0.5) * 2 * (0.4 + L.serve * 0.6), power: 0.2 + r() * L.serve * 0.7, spin: (r() - 0.5) * 1.4 });
            }
        } else mem.serveT = 0;
        return { x: pad.x, z: pad.z, hit };
    }

    Nexus.games.pingpongLogic = {
        TL, TW, HL, HW, NET_H, NET_OUT, R, G, DT, FLOOR, CONTACT_Y, REACH, LEVELS,
        rng, newMatch, placeServe, serverFor, serve, step, point, nextPoint, strike, humanHit, predictContact, ai, solve, dirOf, sideOf
    };
})();

export const pingpongLogic = Nexus.games.pingpongLogic;
