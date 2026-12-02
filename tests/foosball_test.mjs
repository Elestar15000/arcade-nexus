// Futbolín (Tsunami): barras, física, goles, saques y CPU.  node tests/foosball_test.mjs
import fs from 'node:fs'; import vm from 'node:vm';
const root = new URL('..', import.meta.url).pathname;
const ctx = { Nexus: { games: {} }, Math, JSON, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(root + 'src/games/foosball/logic.js', 'utf8'), ctx);
const L = ctx.Nexus.games.foosballLogic;
let bad = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const idle = { y: L.H / 2, kick: false, raise: false };

// Alineación Tsunami
const st0 = L.newMatch({ target: 5, seed: 1 });
const per = (t, role) => st0.bars.filter(b => b.team === t && b.role === role).reduce((s, b) => s + b.bases.length, 0);
check([0, 1].every(t => per(t, 'keeper') === 1 && per(t, 'defense') === 2 && per(t, 'mid') === 5 && per(t, 'attack') === 3), 'cada equipo: portero, 2 defensas, 5 medios y 3 delanteros');
check(st0.bars.length === 8 && st0.bars.every((b, i) => i === 0 || b.x > st0.bars[i - 1].x), '8 barras ordenadas a lo largo del campo');
check(st0.bars.every(b => b.bases.every(y => y - b.range >= -L.FOOT_HY && y + b.range <= L.H + L.FOOT_HY)), 'ninguna figura sale del campo');
check(st0.bars.every(b => b.bases.length === 1 || b.bases.every((y, k) => k === 0 || y - b.bases[k - 1] <= b.range * 2 + 2 * (L.FOOT_HY + L.R))), 'las figuras de cada barra cubren todo el ancho');

// Barras: siguen la altura pedida
{
    const st = L.newMatch({ seed: 2 });
    for (let i = 0; i < 60; i++) L.control(st, 0, { y: 120, speed: 2600 }, 1 / 60);
    const keeper = st.bars[0];
    check(Math.abs(L.figY(keeper, 0) - Math.max(120, L.H / 2 - keeper.range)) < 0.5, 'el portero va hasta su tope');
    const mid = st.bars.find(b => b.team === 0 && b.role === 'mid');
    check(mid.bases.some((_, k) => Math.abs(L.figY(mid, k) - 120) < 0.5), 'los medios ponen una figura en la altura pedida');
}

// Chut: cargar y soltar → la bola sale fuerte hacia delante
{
    const st = L.newMatch({ seed: 3 }); st.phase = 'live';
    const bar = st.bars.find(b => b.team === 0 && b.role === 'attack');
    st.ball.x = bar.x + 18; st.ball.y = L.figY(bar, 1); st.ball.vx = 0; st.ball.vy = 0;
    const inp = { y: L.figY(bar, 1), kick: true, speed: 2600 };
    for (let i = 0; i < 30; i++) L.step(st, 1 / 60, [inp, idle]);
    check(st.teams[0].phase === 'charge' && st.teams[0].theta < -0.5, 'mantener: la figura carga hacia atrás');
    inp.kick = false;
    let maxV = 0; for (let i = 0; i < 12; i++) { L.step(st, 1 / 60, [inp, idle]); maxV = Math.max(maxV, st.ball.vx); }
    check(maxV > 900, `soltar: chut fuerte hacia la portería rival (${maxV | 0} u/s)`);
    check(st.stats[0].shots === 1 && st.stats[0].maxShot > 900, 'se cuentan el chut y su velocidad');
}

// Gol directo del delantero
{
    const st = L.newMatch({ target: 3, seed: 4 }); st.phase = 'live';
    const keeper = st.bars.find(b => b.team === 1 && b.role === 'keeper');
    const bar = st.bars.find(b => b.team === 0 && b.role === 'attack');
    let goal = null;
    // El portero rival se aparta arriba y el delantero chuta por abajo de la portería
    const y = L.GY1 - 22;
    st.ball.x = bar.x + 18; st.ball.y = y;
    const inp = { y, kick: true, speed: 2600 };
    for (let i = 0; i < 28; i++) L.step(st, 1 / 60, [inp, { y: 60, speed: 2600 }]);
    inp.kick = false;
    for (let i = 0; i < 120 && !goal; i++) { L.step(st, 1 / 60, [inp, { y: 60, speed: 2600 }]); goal = st.events.find(e => e.k === 'goal'); }
    check(!!goal && goal.team === 0 && st.score[0] === 1, 'el chut entra: gol del equipo 0');
    check(goal && !goal.own && goal.role === 'attack', 'el gol se atribuye a la delantera');
    check(st.phase === 'goal' && st.serveTo === 1, 'tras el gol saca quien lo recibe');
    for (let i = 0; i < 200; i++) L.step(st, 1 / 60, [idle, idle]);
    check(st.phase === 'live' && Math.sign(st.ball.vx) === 1 && Math.abs(st.ball.x - L.W / 2) < 120, 'saque: la bola cae en el centro y rueda hacia los medios de quien saca');
    void keeper;
}

// Fin del partido
{
    const st = L.newMatch({ target: 2, seed: 5 }); st.phase = 'live';
    st.score = [1, 0]; st.ball.x = L.W + 6; st.ball.y = L.H / 2; st.ball.vx = 400; st.ball.vy = 0;
    L.step(st, 1 / 60, [idle, idle]);
    check(st.phase === 'over' && st.winner === 0 && st.score[0] === 2, 'al llegar a los goles pedidos, se acaba el partido');
}

// Bandas: la bola nunca sale del campo
{
    const st = L.newMatch({ seed: 6 }); st.phase = 'live';
    let out = false;
    for (let n = 0; n < 40; n++) {
        st.ball.x = 200 + (n * 97) % 600; st.ball.y = 40 + (n * 61) % 480; const a = n * 2.1;
        st.ball.vx = Math.cos(a) * 1700; st.ball.vy = Math.sin(a) * 1700;
        for (let i = 0; i < 90; i++) {
            L.step(st, 1 / 60, [idle, idle]);
            const b = st.ball; if (st.phase !== 'live') break;
            if (b.y < L.R - 1 || b.y > L.H - L.R + 1 || ((b.x < -1 || b.x > L.W + 1) && (b.y < L.GY0 || b.y > L.GY1))) out = true;
        }
        st.phase = 'live';
    }
    check(!out, 'la bola rebota en las bandas y sólo sale por las porterías');
}

// Levantar las figuras: la bola pasa por debajo
{
    const st = L.newMatch({ seed: 7 }); st.phase = 'live';
    const mid = st.bars.find(b => b.team === 0 && b.role === 'mid');
    const y = L.figY(mid, 2);
    for (let i = 0; i < 30; i++) L.control(st, 0, { y, raise: true, speed: 2600 }, 1 / 60);
    st.ball.x = mid.x + 60; st.ball.y = y; st.ball.vx = -900; st.ball.vy = 0;
    for (let i = 0; i < 10; i++) L.step(st, 1 / 60, [{ y, raise: true }, idle]);
    check(st.ball.x < mid.x - 20, 'con las figuras levantadas la bola pasa por debajo');
}

// Bola muerta → saque neutral
{
    const st = L.newMatch({ seed: 8 }); st.phase = 'live';
    st.ball.x = 250; st.ball.y = 22; st.ball.vx = 0; st.ball.vy = 0;
    let dead = false;
    for (let i = 0; i < 60 * 9 && !dead; i++) { L.step(st, 1 / 60, [{ y: 400 }, { y: 400 }]); dead = st.events.some(e => e.k === 'dead'); }
    check(dead || st.ball.y > 30, 'la bola parada fuera de alcance vuelve al juego (rampa o saque neutral)');
}

// Determinismo (mismas entradas y semilla → mismo partido)
{
    const run = () => { const st = L.newMatch({ seed: 9 }); const m = [{}, {}], r = L.rng(3);
        for (let i = 0; i < 60 * 20; i++) L.step(st, 1 / 60, [L.ai(st, 0, 'normal', m[0], 1 / 60, r), L.ai(st, 1, 'hard', m[1], 1 / 60, r)]);
        return JSON.stringify([st.ball, st.score]); };
    check(run() === run(), 'simulación determinista');
}

// CPU: niveles ordenados
{
    const play = (a, b, seed) => {
        const st = L.newMatch({ target: 3, seed }); const m = [{}, {}], r = L.rng(seed * 7 + 1);
        let t = 0; while (st.phase !== 'over' && t < 400) { L.step(st, 1 / 60, [L.ai(st, 0, a, m[0], 1 / 60, r), L.ai(st, 1, b, m[1], 1 / 60, r)]); t += 1 / 60; }
        return st;
    };
    let wins = 0, goals = 0, played = 0;
    for (let s = 1; s <= 4; s++) {
        const st = play('master', 'easy', s); played++; goals += st.score[0] + st.score[1]; if (st.score[0] > st.score[1]) wins++;
        const st2 = play('easy', 'master', s + 10); played++; goals += st2.score[0] + st2.score[1]; if (st2.score[1] > st2.score[0]) wins++;
    }
    check(wins >= 6, `Maestro gana a Fácil (${wins}/${played})`);
    check(goals / played >= 2, `hay goles (${(goals / played).toFixed(1)} por partido)`);
}

// ── Una barra cada vez y barras levantadas que se quedan así ──
{
    const st = L.newMatch({ target: 5, seed: 4 }); st.phase = 'live';
    const own = st.bars.filter(b => b.team === 0), mid = own.find(b => b.role === 'mid'), atk = own.find(b => b.role === 'attack'), def = own.find(b => b.role === 'defense');
    const run = (inp, n = 120) => { for (let i = 0; i < n; i++) L.control(st, 0, inp, 1 / 120); };
    const before = own.map(b => b.off);
    run({ y: 120, kick: false, raise: false, bar: mid.i });
    check(Math.abs(mid.off - before[own.indexOf(mid)]) > 1 && own.filter(b => b !== mid).every((b, j) => b.off === before[own.indexOf(b)]), 'sólo se mueve la barra activa (los medios); las demás se quedan quietas');
    check(L.activeBar(st, 0, { x: atk.x + 10 }) === atk.i && L.activeBar(st, 0, { x: def.x - 5 }) === def.i, 'la barra activa es la propia que está bajo el ratón');
    // Cambiar de barra no mueve la anterior
    const midOff = mid.off;
    run({ y: 440, kick: false, raise: false, bar: atk.i });
    check(mid.off === midOff && Math.abs(atk.off) > 1, 'al pasar a los delanteros, los medios no se mueven');
    // Levantar los medios y pasar a otra barra: siguen levantados
    run({ y: 440, kick: false, raise: true, bar: mid.i }, 2); run({ y: 440, kick: false, raise: false, bar: mid.i }, 60);
    check(mid.lock && mid.theta > 1.2, 'levantar: los medios quedan levantados');
    run({ y: 300, kick: false, raise: false, bar: def.i }, 120);
    check(mid.lock && mid.theta > 1.2 && def.theta < 0.2, 'al pasar a las defensas, los medios siguen levantados y las defensas, abajo');
    // Chutar con la barra activa: sólo gira esa
    run({ y: 300, kick: true, raise: false, bar: def.i }, 40);
    check(def.phase === 'charge' && atk.phase === 'idle' && mid.lock, 'chutar: sólo carga la barra activa');
    run({ y: 300, kick: false, raise: false, bar: def.i }, 3);
    check(def.phase === 'swing' || def.phase === 'recover', 'al soltar, golpea la barra activa');
    // Bajar la barra levantada al volver a ella
    run({ y: 300, kick: false, raise: true, bar: mid.i }, 2); run({ y: 300, kick: false, raise: false, bar: mid.i }, 60);
    check(!mid.lock && Math.abs(mid.theta) < 0.2, 'volver a pulsar levantar con los medios los baja');
    // Cargar y cambiar de barra: la anterior no chuta sola
    const shots = st.stats[0].shots;
    run({ y: 300, kick: true, raise: false, bar: atk.i }, 30); run({ y: 300, kick: true, raise: false, bar: def.i }, 2); run({ y: 300, kick: false, raise: false, bar: def.i }, 40);
    check(atk.phase === 'idle' || Math.abs(atk.theta) < 0.3, 'si cambias de barra mientras cargas, la anterior vuelve sin chutar');
    void shots;
    // La CPU (sin barra) mueve y chuta con todas a la vez, como antes
    const c = L.newMatch({ target: 5, seed: 2 }); c.phase = 'live';
    for (let i = 0; i < 120; i++) L.control(c, 1, { y: 100, kick: true, raise: false }, 1 / 120);
    const cb = c.bars.filter(b => b.team === 1);
    check(cb.every(b => b.phase === 'charge') && cb.every(b => Math.abs(b.off) > 1 || b.role === 'mid'), 'la CPU sigue moviendo y cargando todas sus barras a la vez');
}

console.log('\n' + (bad ? bad + ' FALLOS' : 'TODO OK'));
process.exit(bad ? 1 : 0);
