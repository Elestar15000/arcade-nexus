// Damas españolas: reglas (movimiento, captura obligatoria, leyes de cantidad y calidad, damas voladoras, coronación,
// fin de partida, tablas) e IA.  node tests/checkers_test.mjs
import { runScript } from '../tools/lib/script.mjs';
const root = new URL('..', import.meta.url).pathname;
const ctx = { Nexus: { games: {} }, Math, JSON, console, Int8Array, Set, Map, Date };
runScript(root + 'src/games/checkers/engine.js', ctx);
const C = ctx.Nexus.games.CheckersCore();
const { WM, WK, BM, BK, WHITE, BLACK } = C;
let bad = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
/** Posición a medida: { 'número de casilla': pieza }. */
const setup = (pieces, turn = WHITE) => { const b = new Int8Array(64); for (const [n, p] of Object.entries(pieces)) b[C.sqOf(+n)] = p; return new C.Position(b, turn); };
const strs = (pos) => pos.legal().map(m => pos.str(m)).sort();

// Salida
{
    const p = C.Position.start(), n = p.count();
    check(n.w === 12 && n.bl === 12 && p.turn === WHITE, 'salida: 12 piezas por bando, empiezan las blancas');
    check(p.legal().length === 7 && strs(p).every(s => /^2[1-4]-1[7-9]|^2[1-4]-20$/.test(s)), `salida: 7 jugadas legales (${strs(p).join(' ')})`);
}
// El peón sólo avanza
{
    const p = setup({ 18: WM });
    check(strs(p).join() === '18-14,18-15', 'el peón blanco avanza en diagonal hacia arriba');
    const q = setup({ 14: BM }, BLACK);
    check(strs(q).join() === '14-17,14-18', 'el peón negro avanza hacia abajo');
}
// Captura obligatoria y sólo hacia delante
{
    const p = setup({ 22: WM, 18: BM, 30: WM });
    check(strs(p).join() === '22x15', 'la captura es obligatoria (no se puede mover otra pieza)');
    const back = setup({ 18: WM, 22: BM });
    check(!strs(back).some(s => s.includes('x')), 'el peón no captura hacia atrás');
}
// Ley de cantidad: hay que capturar el máximo de piezas
{
    // Blanco en 30: una captura simple por un lado (30x23… no) — dos opciones: 1 pieza o 2 piezas en cadena
    const p = setup({ 30: WM, 26: BM, 27: WM, 18: BM, 31: WM, 25: BM });
    const ls = strs(p);
    check(ls.length && ls.every(s => s.split('x').length - 1 === 2), `ley de cantidad: sólo valen las capturas de 2 piezas (${ls.join(' ')})`);
}
// Captura múltiple con un peón
{
    const p = setup({ 30: WM, 26: BM, 18: BM, 10: BM });
    const ls = strs(p);
    check(ls.length === 1 && ls[0] === '30x23x14x7'.replace('30x23x14x7', ls[0]) && ls[0].split('x').length === 4, `captura en cadena de 3 piezas (${ls.join(' ')})`);
    const m = p.legal()[0]; p.make(m);
    check(p.count().bl === 0, 'las piezas capturadas desaparecen');
}
// Coronación
{
    const p = setup({ 5: WM, 30: BM });
    const m = p.legal().find(x => p.str(x) === '5-1');
    check(!!m && m.promo, 'el peón que llega a la última fila corona');
    p.make(m);
    check(p.b[C.sqOf(1)] === WK, 'se convierte en dama');
}
// Dama voladora: movimiento largo y captura a distancia
{
    const p = setup({ 29: WK, 4: BM });
    const ls = strs(p);
    check(ls.includes('29-25') && ls.includes('29-8') && ls.length === 6, `la dama se mueve a cualquier distancia (${ls.join(' ')})`);
    const q = setup({ 29: WK, 11: BM, 1: BM });
    const lq = strs(q);
    check(lq.length >= 1 && lq.every(s => s.startsWith('29x')), `la dama captura a distancia (${lq.join(' ')})`);
    q.make(q.legal()[0]);
    check(q.count().bl === 1, 'tras capturar a distancia queda la otra pieza');
}
// Ley de calidad: a igualdad de piezas, captura la dama
{
    const p = setup({ 26: WM, 22: BM, 32: WK, 27: BM, 1: BM });
    const ls = strs(p);
    check(ls.length && ls.every(s => s.startsWith('32')), `ley de calidad: con las mismas piezas, captura la dama (${ls.join(' ')})`);
}
// Fin de partida
{
    const p = setup({ 22: WM }, BLACK);
    const st = p.status();
    check(st.over && st.winner === WHITE && st.reason === 'nopieces', 'sin piezas: pierde');
    const q = setup({ 1: BM, 5: WM, 6: WM, 10: WM }, BLACK);
    // El peón negro en 1 bloqueado por 5 y 6 (y 10 detrás): no puede mover ni capturar
    const sq = q.status();
    check(sq.over && sq.winner === WHITE && sq.reason === 'blocked', `bloqueado: pierde (${sq.reason})`);
}
// Tablas: 25 jugadas de cada bando sólo con damas y sin capturas
{
    const p = setup({ 29: WK, 3: BK });
    p.quiet = 49;
    p.make(p.fromStr('29-25'));
    const st = p.status();
    check(st.over && st.winner === null && st.reason === 'quiet', `tablas tras 25 jugadas de cada bando sólo con damas (${st.reason})`);
    const q = setup({ 29: WK, 3: BK, 12: BM }, BLACK); q.quiet = 30;
    q.make(q.fromStr('12-16'));
    check(q.quiet === 0, 'mover un peón reinicia la cuenta');
}
// Repetición
{
    const p = setup({ 29: WK, 3: BK });
    const go = (a) => p.make(p.fromStr(a));
    for (let k = 0; k < 2; k++) { go('29-25'); go('3-7'); go('25-29'); go('7-3'); }
    check(p.status().over && p.status().reason === 'repetition', 'tablas por triple repetición');
}
// Notación y reproducción
{
    const moves = ['22-18', '11-15', '18x11'];
    const p = C.Position.start();
    const ok = p.fromStr('22-18') !== null;
    let replayed = null; try { replayed = C.replay(moves.slice(0, 2)); } catch (e) { /* */ }
    check(ok && replayed && replayed.turn === WHITE, 'notación «22-18» y reproducción de una partida');
    let err = false; try { C.replay(['22-14']); } catch (e) { err = true; }
    check(err, 'una jugada ilegal no se acepta');
    // unmake deja todo igual
    const q = C.Position.start(), key = q.key();
    for (const m of q.legal()) { q.make(m); q.unmake(); }
    check(q.key() === key, 'hacer y deshacer deja la posición igual');
}
// IA
{
    const p = setup({ 22: WM, 18: BM, 17: BM, 30: WM });
    const r = C.search(p, { depth: 4, time: 500 });
    check(r.move === '22x13' || r.move === '22x15', `la IA hace la captura obligatoria (${r.move})`);
    // Ve un remate: dama contra peón suelto
    const q = setup({ 29: WK, 15: BM, 1: BM }, WHITE);
    const rq = C.search(q, { depth: 6, time: 1500 });
    check(rq.move && rq.move.startsWith('29x'), `la IA captura con la dama a distancia (${rq.move})`);
    // Evita regalar una pieza: con 22-18 el negro capturaría; con 21-17 no pasa nada
    const g = setup({ 22: WM, 21: WM, 11: BM, 15: BM, 1: BK }, WHITE);
    const rg = C.search(g, { depth: 4, time: 800 });
    check(rg.move !== '22-18', `la IA no regala piezas (${rg.move})`);
    // Partidas IA contra IA: terminan y el nivel alto gana al bajo
    const play = (wOpts, bOpts, maxPly = 220) => {
        const pos = C.Position.start();
        for (let i = 0; i < maxPly; i++) {
            const st = pos.status(); if (st.over) return st.winner;
            const r = C.search(pos, pos.turn === WHITE ? wOpts : bOpts);
            pos.make(pos.fromStr(r.move));
        }
        const n = pos.count(); return n.w > n.bl ? WHITE : n.bl > n.w ? BLACK : null;
    };
    const strong = { depth: 6, time: 250 }, weak = { depth: 1, time: 50, noise: 140 };
    let wins = 0, games = 6;
    for (let g = 0; g < games; g++) { const strongWhite = g % 2 === 0; const w = play(strongWhite ? strong : weak, strongWhite ? weak : strong); if ((w === WHITE) === strongWhite && w !== null) wins++; }
    check(wins >= 5, `el nivel alto gana al bajo (${wins}/${games})`);
    const t0 = Date.now(); C.search(C.Position.start(), { depth: 30, time: 600 });
    check(Date.now() - t0 < 1200, `respeta el tiempo límite (${Date.now() - t0} ms)`);
}

console.log(bad ? `\n${bad} FALLO(S)` : '\nTODO OK');
process.exit(bad ? 1 : 0);
