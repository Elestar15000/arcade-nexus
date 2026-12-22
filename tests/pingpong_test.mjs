// Ping pong: física de la bola, reglas (saque, red, botes, tanteo) y CPU.  node tests/pingpong_test.mjs
import { runScript } from '../tools/lib/script.mjs';
const root = new URL('..', import.meta.url).pathname;
const ctx = { Nexus: { games: {} }, Math, JSON, console };
runScript(root + 'src/games/pingpong/logic.js', ctx);
const L = ctx.Nexus.games.pingpongLogic;
let bad = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const run = (st, secs, ctl) => { for (let t = 0; t < secs && st.phase === 'live'; t += 1 / 60) L.step(st, 1 / 60, ctl); };

// Saque legal: bota en el campo propio y luego en el rival
{
    const st = L.newMatch({ seed: 1, server: 0 });
    check(st.phase === 'serve' && st.ball.y < -L.HL, 'la bola empieza en la mano del que saca, tras su línea de fondo');
    L.serve(st, 0, { aim: 0.3, power: 0.5 });
    run(st, 3, {});
    const b = st.events.filter(e => e.t === 'bounce');
    check(b.length >= 2 && b[0].side === 0 && b[1].side === 1, 'el saque bota primero en el campo propio y después en el rival');
    check(st.last && st.last.winner === 0 && st.last.why === 'ace', 'si nadie la devuelve, es punto directo de saque (ace)');
    check(st.stats[0].aces === 1 && st.score[0] === 1, 'se cuentan el punto y el ace');
}

// Los saques de la CPU son legales en todos los niveles
{
    let ok = 0, n = 0;
    for (const lv of Object.keys(L.LEVELS)) for (let s = 1; s <= 40; s++) {
        const st = L.newMatch({ seed: s * 7, server: 1 }); const mem = {};
        for (let t = 0; t < 4 && st.phase === 'serve'; t += 1 / 60) { L.ai(st, 1, lv, mem, 1 / 60); L.step(st, 1 / 60, {}); }
        run(st, 3, {});
        n++; if (st.last && st.last.winner === 1) ok++;
    }
    check(ok / n > 0.97, `los saques de la CPU entran (${ok}/${n})`);
}

// Golpe de una persona: la pala sobre la bola la devuelve al campo rival
{
    let ret = 0, n = 0;
    for (let s = 1; s <= 30; s++) {
        const st = L.newMatch({ seed: s, server: 1 }); const mem = {};
        for (let t = 0; t < 4 && st.phase === 'serve'; t += 1 / 60) { L.ai(st, 1, 'easy', mem, 1 / 60); L.step(st, 1 / 60, {}); }
        const c = L.predictContact(st, 0);
        if (!c) continue;
        n++;
        const ctl = { 0: { pad: { x: c.x, z: c.z, vx: 0, vz: 0.4 } } };
        run(st, 4, ctl);
        const hit = st.events.find(e => e.t === 'hit' && e.p === 0);
        const land = st.events.filter(e => e.t === 'bounce' && e.side === 1);
        if (hit && land.length >= 2) ret++;
    }
    check(n > 25 && ret / n > 0.9, `con la pala centrada en la bola, la devuelve dentro (${ret}/${n})`);
}
{
    const st = L.newMatch({ seed: 3, server: 1 }); const mem = {};
    for (let t = 0; t < 4 && st.phase === 'serve'; t += 1 / 60) { L.ai(st, 1, 'easy', mem, 1 / 60); L.step(st, 1 / 60, {}); }
    const c = L.predictContact(st, 0);
    run(st, 4, { 0: { pad: { x: c.x + 0.6, z: c.z, vx: 0, vz: 0 } } });
    check(st.last && st.last.winner === 1, 'si la pala no llega, el punto es del rival');
}
// Dirección: golpear la bola por su izquierda la manda a la derecha
{
    const side = (off) => {
        const st = L.newMatch({ seed: 11, server: 1 }); const mem = {};
        for (let t = 0; t < 4 && st.phase === 'serve'; t += 1 / 60) { L.ai(st, 1, 'easy', mem, 1 / 60); L.step(st, 1 / 60, {}); }
        const c = L.predictContact(st, 0);
        run(st, 4, { 0: { pad: { x: c.x + off, z: c.z, vx: 0, vz: 0.3 } } });
        const hit = st.events.findIndex(e => e.t === 'hit' && e.p === 0);
        const land = st.events.slice(hit).find(e => e.t === 'bounce');
        return land ? land.x : 0;
    };
    check(side(-0.08) > side(0.08) + 0.3, 'la posición de la pala sobre la bola elige la dirección');
}

// Red: una bola rasa se queda en la red y el punto es del rival
{
    const st = L.newMatch({ seed: 5 }); st.phase = 'live'; st.hitter = 0; st.serving = false; st.rally = 3;
    Object.assign(st.ball, { x: 0, y: -0.2, z: 0.1, vx: 0, vy: 6, vz: 0, spin: 0 });
    run(st, 2, {});
    check(st.events.some(e => e.t === 'net') && st.last.winner === 1 && st.last.why === 'net', 'a la red: punto para el rival');
}
// Fuera: una bola larga sin botar en el campo rival
{
    const st = L.newMatch({ seed: 6 }); st.phase = 'live'; st.hitter = 0; st.serving = false; st.rally = 3;
    Object.assign(st.ball, { x: 0, y: -1, z: 0.4, vx: 0, vy: 12, vz: 1, spin: 0 });
    run(st, 2, {});
    check(st.last.winner === 1 && st.last.why === 'out', 'fuera sin botar: punto para el rival');
}

// Tanteo: a 11 con dos de ventaja, saques de dos en dos y uno a uno desde 10-10
{
    const st = L.newMatch({ seed: 1, server: 0 });
    const seq = []; for (let i = 0; i < 6; i++) { st.score = [Math.floor(i / 2), i - Math.floor(i / 2)]; seq.push(L.serverFor(st)); }
    check(seq.join('') === '001100', `dos saques cada uno (${seq.join('')})`);
    const d = []; for (let i = 0; i < 4; i++) { st.score = [10 + Math.floor(i / 2), 10 + i - Math.floor(i / 2)]; d.push(L.serverFor(st)); }
    check(d[0] !== d[1] && d[1] !== d[2], `desde 10-10, un saque cada uno (${d.join('')})`);
}

// CPU contra CPU: hay peloteos y los niveles se ordenan
{
    const play = (a, b, seed) => {
        const st = L.newMatch({ seed, points: 11, server: seed % 2 }); const ma = {}, mb = {};
        let maxRally = 0;
        for (let t = 0; t < 900 && st.phase !== 'over'; t += 1 / 60) {
            const pa = L.ai(st, 0, a, ma, 1 / 60, mb.pad), pb = L.ai(st, 1, b, mb, 1 / 60, ma.pad);
            L.step(st, 1 / 60, { 0: { hit: pa.hit }, 1: { hit: pb.hit } });
            maxRally = Math.max(maxRally, st.rally);
        }
        return { st, maxRally };
    };
    let wins = 0, rallies = 0, games = 0;
    for (let s = 1; s <= 16; s++) { const r = play('master', 'easy', s); if (r.st.winner === 0) wins++; rallies = Math.max(rallies, r.maxRally); if (r.st.phase === 'over') games++; }
    check(games === 16, 'los partidos terminan');
    check(wins >= 14, `Maestro gana a Fácil casi siempre (${wins}/16)`);
    check(rallies >= 6, `hay peloteos largos (máximo ${rallies} golpes)`);
    let w2 = 0; for (let s = 1; s <= 16; s++) if (play('hard', 'normal', s + 50).st.winner === 0) w2++;
    check(w2 >= 10, `Difícil gana a Normal la mayoría (${w2}/16)`);
}

// Al mejor de 3 juegos
{
    const st = L.newMatch({ seed: 9, games: 3, points: 11 });
    const win = (p) => { st.phase = 'live'; st.hitter = p; st.rally = 2; st.serving = false; st.bounces = [0, 0]; st.bounces[1 - p] = 1;
        Object.assign(st.ball, { x: 0, y: (p === 0 ? 1 : -1) * 1, z: -1, vx: 0, vy: 0, vz: -1 }); run(st, 1, {}); if (st.phase === 'point') L.step(st, 3, {}); };
    for (let i = 0; i < 11; i++) win(0);
    check(st.games[0] === 1 && st.history.length === 1 && st.phase !== 'over', 'un juego ganado no acaba el partido al mejor de 3');
    check(st.stats[0].shutout, 'un 11-0 cuenta como juego en blanco');
    L.step(st, 3, {});
    check(st.score[0] === 0 && st.score[1] === 0, 'el marcador vuelve a 0-0 en el juego siguiente');
    for (let i = 0; i < 11; i++) win(0);
    check(st.phase === 'over' && st.winner === 0, 'dos juegos ganados: partido');
}

if (bad) { console.log(`\nFALLOS: ${bad}`); process.exit(1); }
console.log('\nTODO OK');
