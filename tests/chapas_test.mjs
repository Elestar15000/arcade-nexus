// Fútbol chapas: alineación, física (choques, paredes, porterías), goles, turnos, fin de partido y CPU.
// node tests/chapas_test.mjs
import { runScript } from '../tools/lib/script.mjs';
const root = new URL('..', import.meta.url).pathname;
const ctx = { Nexus: { games: {} }, Math, JSON, console };
runScript(root + 'src/games/chapas/logic.js', ctx);
const L = ctx.Nexus.games.chapasLogic;
const { W, H, RC, RB, BALL, GY0, GY1, MID_X, MID_Y, CIRCLE } = L;
let bad = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** Campo vacío salvo lo indicado: { índice: [x, y] }. El resto de chapas, apartadas en las esquinas. */
function setup(pos, turn = 0) {
    const st = L.newGame(turn, 3);
    const park = [[40, 40], [110, 40], [180, 40], [250, 40], [320, 40], [W - 40, H - 40], [W - 110, H - 40], [W - 180, H - 40], [W - 250, H - 40], [W - 320, H - 40]];
    st.b.forEach((p, i) => { if (i < BALL) { p.x = park[i][0]; p.y = park[i][1]; } });
    for (const [i, xy] of Object.entries(pos)) { st.b[+i].x = xy[0]; st.b[+i].y = xy[1]; }
    st.turn = turn;
    return st;
}
const overlaps = (b) => { for (let i = 0; i <= BALL; i++) for (let k = i + 1; k <= BALL; k++) if (Math.hypot(b[i].x - b[k].x, b[i].y - b[k].y) < L.radius(i) + L.radius(k) - 0.6) return [i, k]; return null; };

// ── Alineación ──
{
    const st = L.newGame(0, 3), b = st.b;
    check(b.length === 11 && !overlaps(b), 'alineación: 10 chapas y balón sin solaparse');
    check(b.every((p, i) => p.x >= L.radius(i) && p.x <= W - L.radius(i) && p.y >= L.radius(i) && p.y <= H - L.radius(i)), 'alineación: todo dentro del campo');
    check(b[BALL].x === MID_X && b[BALL].y === MID_Y, 'el balón empieza en el centro');
    check(L.capsOf(0).every(i => b[i].x < MID_X) && L.capsOf(1).every(i => b[i].x > MID_X), 'cada equipo en su campo');
    check(Math.hypot(b[4].x - MID_X, b[4].y - MID_Y) < CIRCLE && L.capsOf(1).every(i => Math.hypot(b[i].x - MID_X, b[i].y - MID_Y) >= CIRCLE + RC - 1), 'saca el equipo 0: su delantero dentro del círculo, el rival fuera');
    const st1 = L.newGame(1, 3);
    check(Math.hypot(st1.b[9].x - MID_X, st1.b[9].y - MID_Y) < CIRCLE && st1.turn === 1, 'saca el equipo 1: empieza él con su delantero en el círculo');
}

// ── Gol, marcador y saque ──
{
    const st = setup({ 4: [780, MID_Y], 10: [840, MID_Y] });
    const sim = L.run(L.createSim(st.b, { i: 4, a: 0, p: 0.7 }));
    check(sim.goal === 0, 'tiro recto a portería vacía: gol del equipo 0');
    check(sim.b[BALL].x > W && sim.b[BALL].x < W + L.GD, 'el balón se queda dentro de la red');
    const r = L.judge(st, sim);
    check(r.goal === 0 && !r.own && st.score[0] === 1 && st.score[1] === 0, 'el gol sube al marcador');
    check(st.turn === 1 && st.kick === 1 && st.b[BALL].x === MID_X && Math.hypot(st.b[9].x - MID_X, st.b[9].y - MID_Y) < CIRCLE, 'tras el gol se recoloca y saca quien lo recibe');
}
{
    const st = setup({ 1: [150, MID_Y + 5], 10: [90, MID_Y] });
    const sim = L.run(L.createSim(st.b, { i: 1, a: Math.PI, p: 0.6 }));
    const r = L.judge(st, sim);
    check(r.goal === 1 && r.own && st.score[1] === 1, 'gol en propia puerta: cuenta para el rival');
}
{
    // Balón a la madera: rebota en el poste y no entra
    const bx = 880, by = GY0 - 40, ux0 = W - bx, uy0 = (GY0 + 3) - by, ud = Math.hypot(ux0, uy0), ux = ux0 / ud, uy = uy0 / ud;
    const st = setup({ 4: [bx - ux * (RC + RB + 6), by - uy * (RC + RB + 6)], 10: [bx, by] });
    const sim = L.run(L.createSim(st.b, { i: 4, a: Math.atan2(uy, ux), p: 0.75 }));
    check(sim.goal < 0 && sim.ev.ballWalls > 0, 'balón al poste: rebota y no es gol');
}
{
    const st = setup({ 2: [700, 200], 10: [760, 120] });
    const r = L.judge(st, L.run(L.createSim(st.b, { i: 2, a: 0.3, p: 0.4 })));
    check(r.goal < 0 && st.turn === 1 && st.shots === 1, 'sin gol: el turno pasa al rival');
    check(st.b[2].x !== 700, 'las posiciones se quedan donde paran');
}

// ── Física ──
{
    const st = setup({ 1: [100, MID_Y] });
    const sim = L.run(L.createSim(st.b, { i: 1, a: Math.PI, p: 1 }));
    check(sim.b[1].x >= RC - 0.5, 'una chapa no puede entrar en la portería');
    check(sim.b[1].vx === 0 && sim.ev.walls.length > 0, 'rebota en la línea de gol y se para');
}
{
    const st = setup({ 1: [300, 300], 2: [400, 300] });
    const sim = L.createSim(st.b, { i: 1, a: 0, p: 0.6 });
    let hit = false;
    while (!L.step(sim)) if (!hit && sim.ev.hits.length) { hit = true; check(Math.abs(sim.b[1].vx) < sim.b[2].vx * 0.2, 'choque de frente entre chapas: casi toda la velocidad pasa a la otra'); }
    check(hit, 'las chapas chocan');
}
{
    const st = setup({ 1: [300, 300], 10: [360, 300] });
    const sim = L.createSim(st.b, { i: 1, a: 0, p: 0.5 });
    const v0 = L.speedOf(0.5);
    let done = false;
    while (!L.step(sim)) if (!done && sim.ev.kicks.length) { done = true; check(sim.b[BALL].vx > v0, 'el balón (más ligero) sale más rápido que la chapa que lo golpea'); }
    check(sim.ev.firstTouch === 1, 'se registra quién toca el balón');
}
{
    const st = L.newGame(0, 3);
    const a = L.run(L.createSim(st.b, { i: 4, a: 0.2, p: 0.9 })), b = L.run(L.createSim(st.b, { i: 4, a: 0.2, p: 0.9 }));
    check(JSON.stringify(a.b) === JSON.stringify(b.b), 'la simulación es determinista');
}
{
    // Cientos de tiros al azar: nada sale del campo ni se queda solapado
    const r = rng(42); let out = 0, ov = 0, n = 0, maxT = 0;
    for (let g = 0; g < 6; g++) {
        const st = L.newGame(g % 2, 99);
        for (let k = 0; k < 40; k++) {
            const i = L.capsOf(st.turn)[Math.floor(r() * 5)];
            const sim = L.run(L.createSim(st.b, { i, a: r() * Math.PI * 2, p: r() }));
            maxT = Math.max(maxT, sim.t);
            for (let j = 0; j <= BALL; j++) {
                const p = sim.b[j], rr = L.radius(j), inGoal = j === BALL && p.y > GY0 && p.y < GY1;
                if (p.y < rr - 0.5 || p.y > H - rr + 0.5 || p.x < (inGoal ? -L.GD : 0) + rr - 0.5 || p.x > (inGoal ? W + L.GD : W) - rr + 0.5) out++;
            }
            if (overlaps(sim.b)) ov++;
            L.judge(st, sim); n++;
        }
    }
    check(out === 0, `${n} tiros al azar: nada se sale del campo`);
    check(ov <= 2, `${n} tiros al azar: sin solapes al pararse (${ov})`);
    check(maxT < 30, `cada jugada termina sola (la más larga: ${maxT.toFixed(1)} s)`);
}

// ── Fin de partido ──
{
    const st = setup({ 4: [780, MID_Y], 10: [840, MID_Y] });
    st.score = [2, 1]; st.target = 3;
    const r = L.judge(st, L.run(L.createSim(st.b, { i: 4, a: 0, p: 0.7 })));
    check(r.win && st.over && st.winner === 0 && st.reason === 'goals', 'llegar a los goles pactados gana el partido');
    const s2 = L.newGame(0, 3); L.skipTurn(s2);
    check(s2.turn === 1 && s2.shots === 1, 'perder el turno por tiempo: juega el rival');
}

// ── CPU ──
{
    let goals = 0;
    for (let s = 1; s <= 5; s++) {
        const st = setup({ 2: [700, MID_Y + (s - 3) * 30], 10: [790, MID_Y + (s - 3) * 20], 5: [W - 40, 120] }, 0);
        const sh = L.aiShot(st, 'hard', rng(s));
        if (L.run(L.createSim(st.b, sh)).goal === 0) goals++;
    }
    check(goals >= 4, `Difícil marca a puerta vacía (${goals}/5)`);
}
{
    // Balón junto a la propia portería: la CPU no se lo mete
    let own = 0;
    for (let s = 1; s <= 5; s++) {
        const st = setup({ 5: [W - 60, MID_Y - 60], 6: [W - 200, MID_Y + 40], 7: [W - 260, MID_Y - 120], 10: [W - 110, MID_Y + 10], 4: [W - 330, MID_Y] }, 1);
        const sh = L.aiShot(st, 'normal', rng(s));
        if (L.team(sh.i) !== 1) own += 10;
        if (L.run(L.createSim(st.b, sh)).goal === 0) own++;
    }
    check(own === 0, 'Normal despeja sin meterse gol (y lanza chapas suyas)');
}
function match(a, b, seed) {
    const r = rng(seed), st = L.newGame(seed % 2, 3);
    let n = 0;
    while (!st.over && n < 160) { L.judge(st, L.run(L.createSim(st.b, L.aiShot(st, st.turn === 0 ? a : b, r)))); n++; }
    return st.over ? st.winner : st.score[0] > st.score[1] ? 0 : st.score[1] > st.score[0] ? 1 : -1;
}
for (const [a, b, need] of [['normal', 'easy', 5], ['hard', 'normal', 5]]) {
    let w = 0; for (let s = 1; s <= 6; s++) if (match(a, b, s * 11) === 0) w++;
    check(w >= need, `${a} gana a ${b} (${w}/6)`);
}
{
    const st = L.newGame(0, 3), t0 = Date.now(); L.aiShot(st, 'master');
    check(Date.now() - t0 < 1500, `Maestro decide rápido (${Date.now() - t0} ms)`);
}

console.log(bad ? `\n${bad} FALLOS` : '\nTODO OK');
process.exit(bad ? 1 : 0);
