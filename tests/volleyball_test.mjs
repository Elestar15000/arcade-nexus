// Vóley playa: saque, golpes, remate, red, tres toques, tanteo y CPU contra CPU.  node tests/volleyball_test.mjs
import { runScript } from '../tools/lib/script.mjs';
const root = new URL('..', import.meta.url).pathname;
const ctx = { Nexus: { games: {} }, Math, JSON, console };
runScript(root + 'src/games/volleyball/logic.js', ctx);
const L = ctx.Nexus.games.volleyballLogic;
let bad = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const DT = 1 / 60, NONE = { l: false, r: false, j: false };
const run = (st, secs, inp = [NONE, NONE], stop = () => false) => { const ev = []; for (let t = 0; t < secs && !stop(st); t += DT) ev.push(...L.step(st, DT, typeof inp === 'function' ? inp(st) : inp)); return ev; };
const live = (o = {}) => { const st = L.newMatch({ target: 11, serve: 0 }); st.phase = 'live'; Object.assign(st.ball, { x: 250, y: 200, vx: 0, vy: 0 }, o.ball); Object.assign(st.p[0], o.p0); Object.assign(st.p[1], o.p1); Object.assign(st, o.st); return st; };

{   // Saque
    const st = L.newMatch({ serve: 0 });
    run(st, 0.5);
    check(st.phase === 'serve' && Math.abs(st.ball.x - st.p[0].x) < 30 && st.ball.y < st.p[0].y - 100, 'la bola espera sobre quien saca');
    const ev = L.step(st, DT, [{ j: true }, NONE]);
    check(st.phase === 'live' && ev.some((e) => e.k === 'toss') && st.p[0].ground && st.ball.vy < 0, 'saltar la lanza al aire (sin despegar aún) y no cuenta como toque');
    const st2 = L.newMatch({ serve: 1 }); run(st2, 10.5);
    check(st2.phase !== 'serve', 'si no saca en 10 s, se lanza sola');
    const st3 = L.newMatch({ serve: 1 }); for (let t = 0; t < 12; t += DT) L.step(st3, DT, [NONE, NONE], { hold: true });
    check(st3.phase === 'serve', 'mientras alguien gira el móvil, el saque espera');
}
{   // Golpes
    const st = live({ ball: { x: 250, y: 260 }, p0: { x: 250 } });
    const ev = run(st, 1, undefined, (s) => s.touches > 0);
    check(ev.some((e) => e.k === 'hit') && st.ball.vy < -500 && Math.abs(st.ball.vx) < 60, 'justo debajo, sube recta');
    const st2 = live({ ball: { x: 285, y: 260 }, p0: { x: 250 } }); run(st2, 1, undefined, (s) => s.touches > 0);
    check(st2.ball.vx > 180, 'por detrás de la bola, sale hacia delante');
}
{   // Remate
    const st = live({ ball: { x: 330, y: 215, vy: 0 }, p0: { x: 285, y: 355, vy: -250, ground: false }, p1: { x: 560 } });
    const ev = run(st, 0.5, [{ r: true }, NONE], (s) => s.touches > 0);
    check(ev.some((e) => e.k === 'smash') && st.ball.vx > 900 && st.ball.vy > 0, 'en el aire, hacia la red y con la bola alta: remate hacia abajo');
    const e2 = run(st, 3, undefined, (s) => s.phase === 'point');
    check(!e2.some((e) => e.k === 'net') && st.score[0] === 1 && st.why === 'smash' && st.stats[0].smashPoints === 1, 'el remate pasa la red y, si nadie llega, es punto de remate');
    let clean = 0, n = 0;
    for (let x = 90; x <= 440; x += 25) for (let y = 160; y <= 270; y += 15) {
        const s = live({ ball: { x, y }, p0: { x: x - 40, y: y + 134, vy: -200, ground: false }, p1: { x: 940 } }); const ev3 = run(s, 1.2, [{ r: true }, NONE], (q) => q.side === 1);
        if (ev3.some((e) => e.k === 'smash')) { n++; if (!ev3.some((e) => e.k === 'net') && s.side === 1) clean++; }
    }
    check(n > 60 && clean / n > 0.97, `ningún remate se queda en la red (${clean}/${n})`);
    const low = live({ ball: { x: 330, y: 330 }, p0: { x: 290, y: 420, vy: -200, ground: false } }); run(low, 0.4, [{ r: true }, NONE], (s) => s.touches > 0);
    check(low.stats[0].touches === 1 && low.stats[0].smashes === 0, 'con la bola por debajo de la cinta no hay remate');
}
{   // Red, mallas y campos
    const st = live({ ball: { x: 380, y: 380, vx: 700, vy: -100 }, p0: { x: 100 } }); run(st, 0.4);
    check(st.ball.x < L.NET_X, 'la bola no atraviesa la red');
    const w = live({ ball: { x: 900, y: 150, vx: 900, vy: -100 }, p1: { x: 600 }, st: { side: 1 } }); const ev = run(w, 0.4);
    check(ev.some((e) => e.k === 'wall') && w.ball.vx < 0, 'las mallas de los lados la devuelven');
    const m = live({ ball: { x: 700, y: -900 } }); run(m, 1, [{ r: true }, { l: true }]);
    check(m.p[0].x < L.NET_X - 50 && m.p[1].x > L.NET_X + 50, 'nadie pasa al campo contrario');
}
{   // Puntos
    const st = live({ ball: { x: 250, y: 400 }, p0: { x: 420 } }); run(st, 1, undefined, (s) => s.phase === 'point');
    check(st.score.join() === '0,1' && st.server === 1, 'si cae en tu arena, punto y saque para el rival');
    run(st, 2); check(st.phase === 'serve' && st.server === 1, 'tras el punto se vuelve a sacar');
    const t4 = live({ ball: { x: 250, y: 260 }, p0: { x: 250 }, st: { touches: 3, last: 0, rally: 3 } }); run(t4, 1, undefined, (s) => s.phase === 'point');
    check(t4.why === 'touches' && t4.score[1] === 1, 'cuarto toque: punto para el rival');
    check(!L.isOver([11, 10], 11) && L.isOver([12, 10], 11) && L.isOver([11, 3], 11) && !L.isOver([10, 3], 11), 'se gana con 2 de ventaja');
}
{   // Fotograma a fotograma, la misma entrada da el mismo partido (base del adelanto online)
    const play = () => { const st = L.newMatch({ serve: 0 }), r = L.rng(9), m = [{}, {}]; for (let i = 0; i < 1800; i++) L.step(st, DT, [L.ai(st, 0, 'hard', m[0], DT, r), L.ai(st, 1, 'hard', m[1], DT, r)]); const { events, ...s } = st; return JSON.stringify(s); };
    check(play() === play(), 'determinista');
    const g = live({ ball: { x: 250, y: 400 }, p0: { x: 420 } }); for (let t = 0; t < 1; t += DT) L.step(g, DT, [NONE, NONE], { remote: true });
    check(g.phase === 'live' && g.score.join() === '0,0', 'la copia del invitado no da puntos por su cuenta');
}
{   // CPU contra CPU
    const lv = ['easy', 'normal', 'hard', 'master'];
    for (let k = 0; k < 3; k++) {
        let wins = 0, done = 0;
        for (let s = 1; s <= 8; s++) {
            const st = L.newMatch({ target: 7, serve: s % 2 }), m = [{}, {}], r = L.rng(s * 131), hi = s % 2;
            for (let t = 0; t < 900 && st.phase !== 'over'; t += DT) L.step(st, DT, [0, 1].map((i) => L.ai(st, i, lv[i === hi ? k + 1 : k], m[i], DT, r)));
            if (st.phase === 'over') { done++; if (st.winner === hi) wins++; }
        }
        check(done >= 7 && wins >= done - 1, `${lv[k + 1]} gana a ${lv[k]} (${wins}/${done})`);
    }
}
console.log('\n' + (bad ? bad + ' FALLOS' : 'TODO OK')); process.exit(bad ? 1 : 0);
