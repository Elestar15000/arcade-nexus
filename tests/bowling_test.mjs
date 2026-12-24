// Bolos: puntuación oficial, hoja (X / -), décimo cuadro, turnos, splits, física (canal, bolsa, choque de frente,
// determinismo, nada se escapa) y CPU por niveles.   node tests/bowling_test.mjs
import { runScript } from '../tools/lib/script.mjs';
const root = new URL('..', import.meta.url).pathname;
const ctx = { Nexus: { games: {} }, Math, JSON, console };
runScript(root + 'src/games/bowling/logic.js', ctx);
const L = ctx.Nexus.games.bowlingLogic;
let bad = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ── Puntuación ──
const F = (...fr) => fr;
check(L.score(Array.from({ length: 9 }, () => [10]).concat([[10, 10, 10]])).total === 300, 'partida perfecta: 300');
check(L.score(Array.from({ length: 9 }, () => [5, 5]).concat([[5, 5, 5]])).total === 150, 'todo semiplenos de 5: 150');
check(L.score(Array.from({ length: 10 }, () => [9, 0])).total === 90, 'todo 9 y fallo: 90');
const game = F([10], [7, 3], [9, 0], [10], [0, 8], [8, 2], [0, 6], [10], [10], [10, 8, 1]);
check(L.score(game).total === 167 && L.score(game).totals[0] === 20 && L.score(game).totals[3] === 66, 'partida de ejemplo: 167 (20, 39, 48, 66…)');
check(L.score([[10], [10]]).totals[0] === null && L.score([[10], [10], [4, 2]]).totals[0] === 24, 'el pleno espera a las dos bolas siguientes');
check(L.marks([10], 0).join() === 'X' && L.marks([7, 3], 1).join() === '7,/' && L.marks([0, 0], 2).join() === '-,-', 'hoja: X, / y -');
check(L.marks([10, 10, 10], 9).join() === 'X,X,X' && L.marks([10, 3, 7], 9).join() === 'X,3,/' && L.marks([9, 1, 10], 9).join() === '9,/,X' && L.marks([10, 10, 4], 9).join() === 'X,X,4', 'décimo cuadro: X X X · X 3 / · 9 / X · X X 4');

// ── Desarrollo de la partida ──
const sim = (pins, knock) => ({ pins: pins.map((p, i) => ({ ...p, gone: !p.up, down: p.up && knock.includes(i + 1) })) });
{
    const st = L.newGame(2);
    let r = L.applyRoll(st, sim(st.pins, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
    check(r.strike && r.frameDone && st.cur === 1 && st.frame === 0 && L.countUp(st.pins) === 10, 'pleno: cuadro hecho, pasa al siguiente jugador con bolos nuevos');
    r = L.applyRoll(st, sim(st.pins, [1, 2, 3, 4, 5, 6, 8, 9]));
    check(!r.frameDone && L.countUp(st.pins) === 2 && r.split && st.splitNow, '8 bolos dejando el 7 y el 10: split, segunda bola');
    r = L.applyRoll(st, sim(st.pins, [7, 10]));
    check(r.spare && r.frameDone && st.cur === 0 && st.frame === 1, 'semipleno y vuelve el primer jugador, cuadro 2');
    // Décimo cuadro con pleno: tres bolas
    const t = L.newGame(1);
    t.frames[0] = Array.from({ length: 9 }, () => [10]); t.frame = 9;
    for (let k = 0; k < 3; k++) r = L.applyRoll(t, sim(t.pins, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
    check(r.over && t.over && L.score(t.frames[0]).total === 300, 'décimo cuadro: tres plenos y fin (300)');
    const u = L.newGame(1); u.frames[0] = Array.from({ length: 9 }, () => [0, 0]); u.frame = 9;
    L.applyRoll(u, sim(u.pins, [1, 2, 3])); r = L.applyRoll(u, sim(u.pins, [4]));
    check(r.over && u.frames[0][9].length === 2, 'décimo cuadro sin pleno ni semipleno: sólo dos bolas');
}
check(L.isSplit(L.fullRack().map((p, i) => ({ ...p, up: i === 6 || i === 9 }))) && L.isSplit(L.fullRack().map((p, i) => ({ ...p, up: i === 3 || i === 5 }))), 'splits: 7-10 y 4-6');
check(!L.isSplit(L.fullRack().map((p, i) => ({ ...p, up: i === 1 || i === 2 }))) && !L.isSplit(L.fullRack().map((p, i) => ({ ...p, up: i === 0 || i === 6 || i === 9 }))), 'no son split: 2-3 (juntos) ni con el bolo 1 en pie');

// ── Física ──
const knocked = (th, pins = L.fullRack()) => L.countUp(pins) - L.countUp(L.standingAfter(L.run(L.createSim(pins, th))));
{
    const s = L.run(L.createSim(L.fullRack(), { x: 0.4, a: 0.03, v: 8, s: 0 }));
    check(s.ev.gutterAt >= 0 && L.countUp(L.standingAfter(s)) === 10, 'bola al canal: no toca ningún bolo');
    check(knocked({ x: 0, a: 0, v: 8.5, s: 0 }) < 10, 'de frente al bolo 1 no es pleno (queda algún bolo)');
    let strikes = 0;
    for (const tx of [0.055, 0.06, 0.065]) { const a = L.aimAngle(-0.1, tx, L.HEAD_Y, 9, 0.6); if (knocked({ x: -0.1, a, v: 9, s: 0.6 }) === 10) strikes++; }
    check(strikes >= 2, `bien metida en la bolsa con efecto: pleno (${strikes}/3)`);
    const a = L.run(L.createSim(L.fullRack(), { x: 0.1, a: -0.004, v: 9, s: -0.5 })), b = L.run(L.createSim(L.fullRack(), { x: 0.1, a: -0.004, v: 9, s: -0.5 }));
    check(JSON.stringify(a.pins) === JSON.stringify(b.pins), 'la simulación es determinista');
    const p0 = L.pathX({ x: 0, a: 0, v: 8.5, s: 0.8 }, L.HEAD_Y), p1 = L.pathX({ x: 0, a: 0, v: 8.5, s: -0.8 }, L.HEAD_Y), pm = L.pathX({ x: 0, a: 0, v: 8.5, s: 0 }, L.OIL);
    check(p0 > 0.15 && p1 < -0.15 && Math.abs(pm) < 1e-9, `el efecto engancha en el tramo seco (${p0.toFixed(2)} / ${p1.toFixed(2)}) y recta en el aceite`);
    const r = rng(9); let out = 0, maxT = 0;
    for (let k = 0; k < 120; k++) {
        const s2 = L.run(L.createSim(L.fullRack(), { x: (r() - 0.5) * 0.8, a: (r() - 0.5) * 0.06, v: 6 + r() * 4, s: r() * 2 - 1 }));
        maxT = Math.max(maxT, s2.t);
        for (const p of s2.pins) if (!p.gone && (Math.abs(p.x) > L.WALL + 1e-6 || p.y < L.HEAD_Y - 3)) out++;
    }
    check(out === 0 && maxT < 9, `120 tiradas al azar: ningún bolo se escapa y todas terminan (${maxT.toFixed(1)} s)`);
}

// ── CPU ──
function cpuGame(level, seed) { const r = rng(seed), st = L.newGame(1); while (!st.over) L.applyRoll(st, L.run(L.createSim(st.pins, L.aiThrow(st.pins, level, r)))); return L.score(st.frames[0]).total; }
const avg = (lv) => { let t = 0; for (let s = 1; s <= 3; s++) t += cpuGame(lv, s * 13); return t / 3; };
const ae = avg('easy'), am = avg('master');
check(am > ae + 30, `Maestro (${am.toFixed(0)}) hace muchos más puntos que Fácil (${ae.toFixed(0)})`);
check(ae > 60 && am > 170, 'Fácil no es un desastre y Maestro pasa de 170 de media');
{
    // Semipleno: con sólo el 10 en pie, Difícil lo tira casi siempre
    let ok = 0;
    for (let s = 1; s <= 5; s++) { const pins = L.fullRack().map((p, i) => ({ ...p, up: i === 9 })); if (knocked(L.aiThrow(pins, 'hard', rng(s)), pins) === 1) ok++; }
    check(ok >= 4, `Difícil convierte el bolo 10 solo (${ok}/5)`);
}
console.log(bad ? `\n${bad} FALLOS` : '\nTODO OK');
process.exit(bad ? 1 : 0);
