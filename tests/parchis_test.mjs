// Parchís: casillas, salida con 5, comer y contar 20, seguros, barreras, 6 que vale 7, tres 6, meta exacta, victoria y bots.
// node tests/parchis_test.mjs
import fs from 'node:fs'; import vm from 'node:vm';
const root = new URL('..', import.meta.url).pathname;
const ctx = { Nexus: { games: {} }, Math, JSON, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(root + 'src/games/parchis/logic.js', 'utf8'), ctx);
const L = ctx.Nexus.games.parchisLogic;
let bad = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };

const mk = (size = 4, colors = [0, 1, 2, 3]) => { const st = L.setup(colors.length, null, colors.map(() => 'me'), { size, colors, seed: 7 }); while (st.pause) L.step(st); st.allowForce = true; st.turn = 0; st.log = []; return st; };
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

// ── Auditoría (dic. 2026) ──
{
    const g = L.geo(4);
    // No se puede volver a formar la barrera abierta con un 6 con las mismas fichas en el mismo turno
    { const st = mk(); st.tokens[0] = [10, 10, -1, -1]; st.tokens[1] = [-1, -1, -1, -1]; st.tokens[2] = [-1, -1, -1, -1]; st.tokens[3] = [-1, -1, -1, -1];
      roll(st, 6); const lg1 = L.current(st); move(st, lg1[0].k);
      const moved = st.tokens[0][0] === 16 ? 0 : 1, mate = 1 - moved;
      check(st.turn === 0 && st.phase === 'roll', 'abrir barrera con el 6: se vuelve a tirar');
      roll(st, 6); const lg2 = L.current(st);
      check(!lg2.some(m => m.k === mate && m.to === 16) && lg2.some(m => m.k === moved), 'con el siguiente 6 no se puede volver a formar la misma barrera');
      st.phase = 'roll'; st.pending = null; st.pause = 0; st.turn = 0; st.reform = { s: 0, a: 0, b: 1 }; L.step(Object.assign(st, { pending: 'next', pause: 1 }));
      check(st.reform === null, 'al cambiar de turno se olvida la barrera abierta'); }
    // En el pasillo no hay barreras (pero sólo caben dos por casilla)
    { const st = mk(); st.tokens[0] = [g.E + 2, g.E + 2, g.E, -1];
      roll(st, 4); const lg = L.current(st);
      check(lg.some(m => m.k === 2 && m.to === g.E + 4), 'en el pasillo se pasa por encima de dos fichas propias');
      const st2 = mk(); st2.tokens[0] = [g.E + 4, g.E + 4, g.E, -1]; roll(st2, 4);
      check(!L.current(st2).some(m => m.k === 2), 'en el pasillo no caben tres fichas en la misma casilla'); }
    // Tirada inicial
    { let ok = true;
      for (let seed = 1; seed <= 40; seed++) { const st = L.setup(4, null, ['me', 'bot', 'bot', 'bot'], { size: 4, colors: [0, 1, 2, 3], seed });
        const r = st.opening, last = r[r.length - 1], max = Math.max(...Object.values(last));
        if (!(st.ev.type === 'opening' && last[st.turn] === max && Object.values(last).filter(d => d === max).length === 1 && st.phase === 'wait')) ok = false;
        for (let i = 1; i < r.length; i++) { const prev = r[i - 1], pm = Math.max(...Object.values(prev)); if (Object.keys(r[i]).some(s => prev[s] !== pm)) ok = false; }
        L.step(st); if (st.phase !== 'roll') ok = false; }
      check(ok, 'tirada inicial: empieza quien saca más y sólo los empatados vuelven a tirar'); }
    // Colores repartidos (con uno, enfrente)
    check(JSON.stringify(L.spreadColors(4, 2, 0, () => 0.1)) === '[0,2]' && JSON.stringify(L.spreadColors(4, 2, 1, () => 0.9)) === '[1,3]', 'dos jugadores en el tablero de 4: colores enfrentados');
    check(JSON.stringify(L.spreadColors(6, 3, 1, () => 0.1)) === '[1,3,5]' && JSON.stringify(L.spreadColors(6, 2, 0, () => 0.1)) === '[0,3]', 'tablero de 6: colores repartidos alrededor');
    // Hasta el final
    { const st = L.setup(3, null, ['me', 'me', 'bot'], { size: 4, colors: [0, 1, 2], seed: 3, full: true }); while (st.pause) L.step(st);
      st.allowForce = true; st.turn = 0; st.tokens[0] = [g.FIN, g.FIN, g.FIN, g.FIN - 1];
      roll(st, 1); move(st, 3);
      check(!st.over && st.ranking[0] === 0 && st.winner === 0 && st.turn !== 0, 'hasta el final: quien termina queda 1º y la partida sigue');
      st.turn = 1; st.phase = 'roll'; st.tokens[1] = [g.FIN, g.FIN, g.FIN, g.FIN - 2]; roll(st, 2); move(st, 3);
      check(st.over && st.ranking.join() === '0,1,2' && st.winner === 0, 'hasta el final: se acaba cuando sólo quedan bots y se completa la clasificación');
      const v = L.view(st, 0); check(v.full && v.ranking.length === 3, 'la vista lleva la clasificación');
      let skip = true; const s2 = L.setup(3, null, ['me', 'me', 'me'], { size: 4, colors: [0, 1, 2], seed: 3, full: true }); while (s2.pause) L.step(s2);
      s2.ranking = [1]; s2.turn = 0; s2.pending = 'next'; s2.pause = 1; L.step(s2); if (s2.turn !== 2) skip = false;
      check(skip, 'hasta el final: quien ya ha terminado no tira'); }
}
// ── Dos dados ──
{
    const g = L.geo(4);
    const mk2 = () => { const st = L.setup(4, null, ['me', 'me', 'me', 'me'], { size: 4, colors: [0, 1, 2, 3], seed: 7, dice: 2 }); while (st.pause) L.step(st); st.allowForce = true; st.turn = 0; st.log = []; return st; };
    const roll2 = (st, a, b) => { L.apply(st, st.turn, { type: 'roll', forceDice: [a, b] }); settle(st); };
    const mv = (st, k, d) => { const ok = L.validate(st, st.turn, { type: 'move', k, d }); if (ok) { L.apply(st, st.turn, { type: 'move', k, d }); settle(st); } return ok; };
    const empty = (st) => { for (let s = 1; s < 4; s++) st.tokens[s] = [-1, -1, -1, -1]; };
    // Tirada inicial con dos dados
    { const st = L.setup(4, null, ['me', 'bot', 'bot', 'bot'], { size: 4, seed: 5, dice: 2 }); const last = st.opening[st.opening.length - 1];
      check(Array.isArray(last[st.turn]) && last[st.turn].length === 2 && st.two, 'dos dados: la tirada inicial suma dos dados'); }
    // Cada dado por separado y en el orden que se quiera
    { const st = mk2(); empty(st); st.tokens[0] = [10, 30, -1, -1];
      roll2(st, 3, 4);
      const lg = L.current(st);
      check(st.phase === 'move' && lg.some(m => m.k === 0 && m.d === 3 && m.to === 13) && lg.some(m => m.k === 0 && m.d === 4 && m.to === 14) && lg.some(m => m.k === 1 && m.d === 3), 'dos dados: cada ficha puede usar cualquiera de los dos dados');
      check(mv(st, 0, 4) && st.phase === 'move' && st.left.join() === '3' && st.turn === 0, 'tras usar el 4 queda el 3');
      check(mv(st, 0, 3) && st.tokens[0][0] === 17 && st.turn === 1, 'la misma ficha usa los dos dados (10+4+3) y pasa el turno');
      const v = L.view(st, 1); check(v.two && v.dice === null && Array.isArray(v.left), 'la vista lleva los dados'); }
    // Salir con un 5 (obligatorio) y con la suma 5
    { const st = mk2(); empty(st); st.tokens[0] = [-1, -1, -1, 20];
      roll2(st, 5, 2); const lg = L.current(st);
      check(lg.filter(m => m.d === 5).every(m => m.exit) && lg.some(m => m.d === 5 && m.exit), 'con un 5 se saca ficha (obligatorio con ese dado)');
      const st2 = mk2(); empty(st2); st2.tokens[0] = [-1, -1, -1, 20];
      roll2(st2, 1, 4); const lg2 = L.current(st2);
      check(lg2.length >= 1 && lg2.every(m => m.d === 'sum' && m.exit), 'dos dados que suman 5 (1+4): se saca ficha y es obligatorio');
      mv(st2, lg2[0].k, 'sum');
      check(st2.tokens[0].filter(p => p === 0).length === 1 && st2.turn === 1, 'sacar sumando 5 gasta los dos dados');
      const st3 = mk2(); empty(st3); st3.tokens[0] = [-1, -1, -1, 20];
      roll2(st3, 5, 5); mv(st3, 0, 5); mv(st3, 1, 5);
      check(st3.tokens[0].filter(p => p === 0).length === 2 && st3.turn === 0 && st3.phase === 'roll', 'dobles 5: salen dos fichas y se vuelve a tirar'); }
    // Dobles: vuelve a tirar; tres dobles: la última ficha a casa
    { const st = mk2(); empty(st); st.tokens[0] = [10, 30, 40, 50];
      roll2(st, 2, 2); mv(st, 0, 2); mv(st, 0, 2);
      check(st.turn === 0 && st.phase === 'roll' && st.dbl === 1, 'dobles: se vuelve a tirar');
      roll2(st, 3, 3); mv(st, 1, 3); mv(st, 1, 3);
      roll2(st, 1, 1);
      check(st.tokens[0][1] === -1 && st.turn === 1 && st.stats[0].tripleSix === 1, 'tres dobles seguidos: la última ficha movida vuelve a casa y pierde el turno'); }
    // Dobles con barrera: el primer movimiento la abre
    { const st = mk2(); empty(st); st.tokens[0] = [10, 10, 30, -1];
      roll2(st, 3, 3); const lg = L.current(st);
      check(lg.length && lg.every(m => m.from === 10), 'dobles con barrera: el primer movimiento debe abrirla');
      mv(st, lg[0].k, 3); const lg2 = L.current(st), moved = st.tokens[0][0] === 13 ? 0 : 1;
      check(!lg2.some(m => m.k === 1 - moved && m.to === 13), 'y no se puede volver a formar con el otro dado'); }
    // Sin dobles la barrera no obliga
    { const st = mk2(); empty(st); st.tokens[0] = [10, 10, 30, -1]; roll2(st, 3, 4);
      check(L.current(st).some(m => m.k === 2), 'sin dobles no hay que abrir la barrera'); }
    // El 6 no vale 7
    { const st = mk2(); empty(st); st.tokens[0] = [10, 20, 30, 40]; roll2(st, 6, 1);
      check(L.current(st).some(m => m.k === 0 && m.d === 6 && m.to === 16), 'con dos dados el 6 vale 6 aunque no haya fichas en casa'); }
    // Hay que usar los dos si se puede; si sólo cabe uno, el mayor
    { const st = mk2(); empty(st); st.tokens[0] = [g.FIN - 4, g.FIN, g.FIN, g.FIN];
      roll2(st, 2, 3);
      const lg = L.current(st);
      check(lg.length && lg.every(m => m.d === 3), `sólo cabe un dado (no se pueden los dos): hay que usar el mayor (${lg.map(m => m.d)})`);
      const st2 = mk2(); empty(st2); st2.tokens[0] = [g.FIN - 5, g.FIN, g.FIN, g.FIN];
      roll2(st2, 2, 3);
      check(L.current(st2).length === 2, 'si se pueden usar los dos (2 y 3 hasta la meta), valen ambos órdenes'); }
    // Comer con el primer dado: el premio se cuenta al acabar los dos
    { const st = mk2(); empty(st); st.tokens[0] = [10, 40, -1, -1];
      // ficha rival (rojo) en la casilla común a la que llega la ficha 0 con un 3 (no segura)
      const target = L.square(g, 0, 13); let rp = -1; for (let p = 0; p <= g.E; p++) if (L.square(g, 2, p) === target) rp = p;
      st.tokens[2][0] = rp;
      roll2(st, 3, 1);   // (3 + 2 sumaría 5 y obligaría a sacar ficha)
      check(rp >= 0 && !L.isSafe(target) && mv(st, 0, 3) && st.tokens[2][0] === -1 && st.phase === 'move' && st.bonus.join() === '20', 'comer con el primer dado: el +20 espera a que se use el segundo dado');
      mv(st, 1, 1);
      check(st.phase === 'bonus' && st.steps === 20, 'después del segundo dado se cuenta el +20'); }
    // Partidas completas de bots con dos dados
    { let ok = true;
      for (let seed = 1; seed <= 12 && ok; seed++) {
          const st = L.setup(4, null, ['bot', 'bot', 'bot', 'bot'], { size: seed % 2 ? 4 : 6, colors: seed % 2 ? [0, 1, 2, 3] : [0, 2, 3, 5], seed, dice: 2, level: ['easy', 'normal', 'hard'][seed % 3] });
          let i = 0;
          while (!st.over && i++ < 30000) { if (st.pause || st.pending) { L.step(st); continue; } const s = L.turn(st), a = L.bot(st, s); if (!L.validate(st, s, a)) { ok = false; break; } L.apply(st, s, a); }
          if (!st.over) ok = false;
      }
      check(ok, 'dos dados: 12 partidas de bots (4 y 6 colores, tres niveles) terminan sin jugadas ilegales'); }
}
console.log('\n' + (bad ? bad + ' FALLOS' : 'TODO OK'));
process.exit(bad ? 1 : 0);
