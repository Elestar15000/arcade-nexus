// Parchís: casillas, salida con 5, comer y contar 20, seguros, barreras, 6 que vale 7, tres 6, meta exacta, victoria y bots.
// node tests/parchis_test.mjs
import fs from 'node:fs'; import vm from 'node:vm';
const root = new URL('..', import.meta.url).pathname;
const ctx = { Nexus: { games: {} }, Math, JSON, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(root + 'src/games/parchis/logic.js', 'utf8'), ctx);
const L = ctx.Nexus.games.parchisLogic;
let bad = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };

const mk = (size = 4, colors = [0, 1, 2, 3]) => { const st = L.setup(colors.length, null, colors.map(() => 'me'), { size, colors, seed: 7 }); st.allowForce = true; st.turn = 0; st.log = []; return st; };
const settle = (st) => { let n = 0; while (st.pause && n++ < 50) L.step(st); };
const roll = (st, d) => { const s = st.turn; check.quiet = true; L.apply(st, s, { type: 'roll', forceDie: d }); settle(st); };
const move = (st, k) => { const ok = L.validate(st, st.turn, { type: 'move', k }); if (ok) { L.apply(st, st.turn, { type: 'move', k }); settle(st); } return ok; };

// Tablero
{
    const g4 = L.geo(4), g6 = L.geo(6);
    check(g4.track === 68 && g4.FIN === 71 && g6.track === 102 && g6.FIN === 105, 'recorrido de 68 (4 colores) y de 102 (6 colores), pasillo de 7 y meta');
    check([0, 1, 2, 3].map(L.exitSq).join() === '5,22,39,56', 'salidas en 5, 22, 39 y 56');
    check(L.square(g4, 0, g4.E) === 68 && L.square(g4, 1, g4.E) === 17 && L.square(g4, 2, g4.E) === 34 && L.square(g4, 3, g4.E) === 51, 'entradas al pasillo en 68, 17, 34 y 51');
    const safe4 = []; for (let s = 1; s <= 68; s++) if (L.isSafe(s)) safe4.push(s);
    check(safe4.join() === '5,12,17,22,29,34,39,46,51,56,63,68', '12 seguros en el tablero de 4: ' + safe4.join());
    let safe6 = 0; for (let s = 1; s <= 102; s++) if (L.isSafe(s)) safe6++;
    check(safe6 === 18 && L.exitSq(5) === 90 && L.square(g6, 5, g6.E) === 85, 'tablero de 6: 18 seguros, el naranja sale en 90 y entra por 85');
}

// Salida con 5 (obligatoria)
{
    const st = mk();
    roll(st, 3);
    check(st.phase === 'roll' && st.turn === 1, 'sin fichas fuera, un 3 no mueve y pasa el turno');
    st.turn = 0; st.tokens[0] = [-1, -1, -1, 10];
    roll(st, 5);
    const lg = L.current(st);
    check(st.phase === 'move' && lg.length === 1 && lg[0].exit, 'con un 5 y fichas en casa, sacar es obligatorio');
    move(st, lg[0].k);
    check(st.tokens[0].filter(p => p === 0).length === 1 && st.turn === 1, 'el 5 saca una ficha a la salida (casilla 5)');
}

// Comer y contar 20; seguros
{
    const st = mk();
    st.tokens[0] = [10, -1, -1, -1];                         // casilla 15
    st.tokens[1] = [-1, -1, -1, -1]; st.tokens[2] = [-1, -1, -1, -1];
    // ficha roja en la 18
    const g = L.geo(4); let pb = 0; while (L.square(g, 2, pb) !== 18) pb++;
    st.tokens[2][0] = pb;
    roll(st, 3);
    check(L.current(st).some(m => m.cap), 'caer en una casilla normal con una ficha rival es comer');
    move(st, 0);
    check(st.tokens[2][0] === -1 && st.phase === 'bonus' && st.steps === 20, 'la ficha comida vuelve a casa y se cuentan 20');
    move(st, 0);
    check(st.tokens[0][0] === 33 && st.turn === 1, 'el premio de 20 se cuenta con una ficha');
    // Seguro: no se come
    const s2 = mk(); s2.tokens[0] = [5, -1, -1, -1];             // casilla 10
    let pr = 0; while (L.square(g, 2, pr) !== 12) pr++;
    s2.tokens[2][0] = pr;
    roll(s2, 2);
    check(!L.current(s2).some(m => m.cap), 'en un seguro (12) no se come');
    move(s2, 0);
    check(s2.tokens[2][0] === pr && s2.tokens[0][0] === 7, 'en el seguro conviven dos fichas de distinto color');
}

// Barreras
{
    const g = L.geo(4);
    const st = mk(); st.tokens[0] = [2, -1, -1, -1];          // casilla 7
    let pb = 0; while (L.square(g, 1, pb) !== 9) pb++;
    st.tokens[1] = [pb, pb, -1, -1];                          // barrera azul en la 9
    roll(st, 4);
    check(st.turn === 1 && st.tokens[0][0] === 2, 'nadie cruza una barrera (la ficha no puede mover y pasa el turno)');
    const s2 = mk(); s2.tokens[0] = [8, 8, 20, -1];
    s2.sixes = 0; roll(s2, 6);
    const lg = L.current(s2);
    check(lg.length >= 1 && lg.every(m => m.from === 8), 'con un 6 hay que abrir la barrera propia');
}

// 6 que vale 7, repetir y tres 6
{
    const st = mk(); st.tokens[0] = [0, 10, 20, 30];
    roll(st, 6);
    check(st.steps === 7, 'sin fichas en casa, el 6 vale 7');
    move(st, 3);
    check(st.tokens[0][3] === 37 && st.turn === 0 && st.phase === 'roll', 'tras un 6 se vuelve a tirar');
    roll(st, 6); move(st, 2);
    roll(st, 6);
    check(st.tokens[0][2] === -1 && st.turn === 1 && st.stats[0].tripleSix === 1, 'tres 6 seguidos: la última ficha movida vuelve a casa y se pasa el turno');
}

// Meta exacta y premio de 10; victoria
{
    const g = L.geo(4);
    const st = mk(); st.tokens[0] = [g.FIN - 3, g.FIN, g.FIN, g.FIN - 20];
    roll(st, 4);
    check(!L.current(st).some(m => m.k === 0), 'a la meta se llega con la cuenta exacta');
    move(st, 3);
    st.turn = 0; roll(st, 3);
    move(st, 0);
    check(st.tokens[0][0] === g.FIN && st.phase === 'bonus' && st.steps === 10, 'llegar a la meta: se cuentan 10');
    move(st, 3);
    st.tokens[0][3] = g.FIN - 2; st.turn = 0; st.phase = 'roll'; st.sixes = 0;
    roll(st, 2); move(st, 3);
    check(st.over && st.winner === 0 && st.phase === 'over', 'con las cuatro fichas en la meta se gana');
}

// Comer en la salida al sacar
{
    const g = L.geo(4);
    const st = mk(); st.tokens[0] = [-1, -1, -1, -1];
    let pb = 0; while (L.square(g, 1, pb) !== 5) pb++;
    let pr = 0; while (L.square(g, 2, pr) !== 5) pr++;
    st.tokens[1][0] = pb; st.tokens[2][0] = pr; st.at[1][0] = 1; st.at[2][0] = 2;
    roll(st, 5);
    const m = L.current(st)[0];
    check(m && m.exit && m.cap && m.cap.s === 2, 'salida ocupada por dos fichas rivales: al sacar se come la última que llegó');
}

// Bots: partidas completas y niveles
{
    const play = (size, n, levels, seed) => {
        const colors = Array.from({ length: n }, (_, i) => Math.floor(i * size / n));
        const st = L.setup(n, null, colors.map(() => 'bot'), { size, colors, seed });
        let acts = 0;
        while (!st.over && acts < 30000) { if (st.pause) { L.step(st); continue; } const t = L.turn(st); st.level = levels[t]; const a = L.bot(st, t); if (!L.validate(st, t, a)) return null; L.apply(st, t, a); acts++; }
        return st;
    };
    let ok = true, caps = 0;
    for (let s = 1; s <= 10; s++) { const a = play(4, 4, ['normal', 'normal', 'normal', 'normal'], s), b = play(6, 6, Array(6).fill('normal'), s);
        if (!a || !b || !a.over || !b.over) ok = false; else caps += a.stats.reduce((x, y) => x + y.captures, 0); }
    check(ok, 'los bots juegan partidas completas de 4 y de 6 sin jugadas ilegales');
    check(caps > 50, `en las partidas se come (${caps} fichas en 10 partidas de 4)`);
    let w = 0; for (let s = 1; s <= 120; s++) { const st = play(4, 2, s % 2 ? ['hard', 'easy'] : ['easy', 'hard'], s); if (st.winner === (s % 2 ? 0 : 1)) w++; }
    check(w >= 84, `Difícil gana a Fácil (${w}/120)`);
}

console.log('\n' + (bad ? bad + ' FALLOS' : 'TODO OK'));
process.exit(bad ? 1 : 0);
