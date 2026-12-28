// Generadores de Sudoku, 2048, Sopa de letras, Acróstico y Conexiones: node tests/puzzles_logic_test.mjs
import { readFileSync } from 'node:fs';
import { asScript, gameStubs } from '../tools/lib/script.mjs';
import vm from 'node:vm';
const ctx = {
    console, Math, Date, Set, Map,
    Nexus: {
        util: { esc: (s) => String(s), formatTime: (s) => String(s), formatNumber: (n) => String(n), dayKey: () => '2026-11-09', shuffle: (a) => a,
            fold: (s) => String(s).toUpperCase().replace(/Ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'Ñ') },
        games: { kit: {}, registry: { register() {} } },
        services: { achievements: { register() {}, counter: () => ({}) } }
    },
    ...gameStubs()
};
ctx.window = ctx;
const load = (f) => vm.runInNewContext(asScript(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')), ctx, { filename: f });
for (const f of ['src/games/shared/puzzle.js', 'src/games/pasapalabra/bank.js', 'src/games/sudoku/game.js', 'src/games/g2048/game.js',
    'src/games/wordsearch/game.js', 'src/games/crossword/bank.js', 'src/games/crossword/logic.js', 'src/games/connections/bank.js', 'src/games/connections/logic.js']) load(f);
const G = ctx.Nexus.games, rng = G.seed.rng;
let bad = 0; const fail = (m) => { console.log('FAIL ' + m); bad++; };
const ok = (c, m) => { if (!c) fail(m); };

// ── Sudoku ──
{
    const S = G.sudokuLogic; let t = Date.now(); const clues = {};
    for (const lv of ['facil', 'medio', 'dificil', 'experto', 'diario']) {
        for (let k = 0; k < 4; k++) {
            const g = S.generate(rng(`sd${lv}${k}`), S.LEVELS[lv]);
            ok(S.countSolutions(g.puzzle, 2) === 1, `sudoku ${lv}: solución única`);
            ok(g.puzzle.every((v, i) => !v || v === g.solution[i]), `sudoku ${lv}: pistas coherentes`);
            for (let i = 0; i < 81; i++) ok(!S.PEERS[i].some(p => g.solution[p] === g.solution[i]), 'sudoku: solución válida');
            clues[lv] = (clues[lv] || 0) + g.clues / 4;
        }
    }
    const a = S.generate(rng('dia'), 28), b = S.generate(rng('dia'), 28);
    ok(a.puzzle.join() === b.puzzle.join(), 'sudoku: misma semilla, mismo sudoku');
    console.log('sudoku: pistas medias', Object.entries(clues).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(' · '), `· ${Date.now() - t} ms`);
}
// ── 2048 ──
{
    const L = G.g2048Logic; let id = 100; const nid = () => id++;
    const T = (rows) => rows.flatMap((row, r) => row.map((v, c) => v ? { id: nid(), v, r, c } : null).filter(Boolean));
    let res = L.slide(T([[2, 2, 2, 2], [0, 0, 0, 0], [4, 0, 4, 8], [0, 0, 0, 0]]), 4, 'left', nid);
    const at = (ts, r, c) => (ts.find(t => t.r === r && t.c === c) || {}).v || 0;
    ok(at(res.tiles, 0, 0) === 4 && at(res.tiles, 0, 1) === 4 && at(res.tiles, 0, 2) === 0, '2048: 2 2 2 2 → 4 4');
    ok(at(res.tiles, 2, 0) === 8 && at(res.tiles, 2, 1) === 8 && res.gained === 16, '2048: 4 _ 4 8 → 8 8 (+16)');
    res = L.slide(T([[2, 0, 0, 0], [2, 0, 0, 0], [4, 0, 0, 0], [4, 0, 0, 0]]), 4, 'down', nid);
    ok(at(res.tiles, 3, 0) === 8 && at(res.tiles, 2, 0) === 4, '2048: hacia abajo');
    res = L.slide(T([[2, 4, 8, 16], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 4, 'left', nid);
    ok(!res.moved, '2048: sin movimiento');
    ok(!L.canMove(T([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]]), 4), '2048: tablero bloqueado');
    ok(L.canMove(T([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 4]]), 4), '2048: aún se puede mover');
    console.log('2048: OK');
}
// ── Sopa de letras ──
{
    const W = G.wordsearchLogic; let n = 0;
    for (const theme of W.THEMES) for (const lv of Object.keys(W.LV)) {
        const g = W.generate(rng(theme.name + lv), lv, theme); n++;
        ok(g.words.length === W.LV[lv].count, `sopa ${theme.name}/${lv}: ${g.words.length} palabras`);
        for (const p of g.words) {
            const str = Array.from({ length: p.w.length }, (_, k) => g.grid[p.r + p.dr * k][p.c + p.dc * k]).join('');
            ok(str === p.w, `sopa: ${p.w} bien colocada`);
            ok(W.LV[lv].dirs.some(([a, b]) => a === p.dr && b === p.dc), `sopa ${lv}: dirección permitida`);
            ok(W.occurrences(g.grid, p.w) === 1, `sopa: ${p.w} aparece una vez`);
        }
    }
    console.log(`sopa: ${n} sopas OK (${W.THEMES.length} temas × 4 niveles)`);
}
// ── Acróstico ──
{
    const X = G.crosswordLogic, B = G.crosswordBank, t = Date.now(), lvs = ['F', 'M', 'D'], gave = {};
    const ph = lvs.flatMap(k => B.phrases[k]), raw = lvs.flatMap(k => B.words[k]);
    ok(new Set(ph.map(p => p.key)).size === ph.length, 'acróstico: frase repetida');
    for (const p of ph) { ok(p.key.length === X.N, `acróstico: «${p.text}» suma ${p.key.length} letras`); ok(p.theme && p.clue, `acróstico: «${p.text}» sin tema o pista`); }
    for (const w of raw) { ok(w.w.length >= 4 && w.w.length <= X.COLS, `acróstico: «${w.label}» tiene ${w.w.length} letras`); ok(w.clue && !B.norm(w.clue).includes(w.w), `acróstico: la definición de «${w.label}» la contiene`); }
    for (const k of lvs) for (const p of B.phrases[k]) for (const ch of p.key) ok((X.INDEX[k][ch] || []).length >= 4, `acróstico ${k}: pocas palabras con «${ch}» en el centro`);
    const seen = new Set(); let n = 0;
    for (const lv of Object.keys(X.LEVELS)) for (let k = 0; k < 150; k++, n++) {
        const p = X.build(rng(`ac${lv}${k}`), lv), full = {};
        ok(p.rows.length === X.N && new Set(p.rows.map(x => x.w)).size === X.N, `acróstico ${lv}: 20 líneas distintas`);
        ok(p.rows.every((x, i) => x.w[X.C - x.o] === p.phrase.key[i] && x.o >= 0 && x.o + x.w.length <= X.COLS), `acróstico ${lv}: la columna forma la frase`);
        const own = Object.keys(X.LEVELS[lv].words); ok(p.rows.every(x => own.some(q => X.POOL[q].some(y => y.w === x.w))), `acróstico ${lv}: palabras de su nivel`);
        ok(X.LEVELS[lv].phrases.includes(p.phrase.id[0]), `acróstico ${lv}: frase de su nivel`);
        ok(p.given.length === (X.LEVELS[lv].given ? X.N : 0) && p.given.every(g => X.answer(p, g) && +g.split(',')[1] !== X.C), `acróstico ${lv}: letras puestas`);
        for (const l of [...p.rows.keys(), 'V']) for (const c of X.lineCells(p, l)) full[c] = X.answer(p, c);
        ok([...p.rows.keys(), 'V'].every(l => X.check(p, full, l) === 'ok'), `acróstico ${lv}: la solución se da por buena`);
        const c0 = X.lineCells(p, 3)[0]; ok(X.check(p, { ...full, [c0]: '?' }, 3) === 'bad' && X.check(p, { ...full, [c0]: '' }, 3) === '', `acróstico ${lv}: detecta fallo y línea a medias`);
        // Letras de regalo: resolviendo en orden, caen en casillas vacías, son las buenas y nunca terminan una línea ni la frase
        { const fill = Object.fromEntries(p.given.map(g => [g, X.answer(p, g)])), fix = new Set(p.given); let tot = 0;
            for (const i of p.rows.keys()) { X.lineCells(p, i).forEach(c => { fill[c] = X.answer(p, c); fix.add(c); }); const g = X.gifts(p, fill, c => fix.has(c), i, X.LEVELS[lv].gifts, rng(`g${k}${i}`)); tot += g.length;
                ok(g.length <= X.LEVELS[lv].gifts && g.every(x => !fill[x.to] && X.answer(p, x.to) === X.answer(p, x.from) && x.from.startsWith(i + ',')), `acróstico ${lv}: regalos correctos`); g.forEach(x => { fill[x.to] = X.answer(p, x.to); fix.add(x.to); });
                ok(p.rows.every((x, j) => j <= i || X.lineCells(p, j).filter(c => !fill[c]).length >= Math.ceil(x.w.length / 2)), `acróstico ${lv}: un regalo no deja una línea casi hecha`); }
            ok(tot >= 12, `acróstico ${lv}: pocos regalos (${tot})`); gave[lv] = (gave[lv] || 0) + tot / 150; }
        ok(X.wordOf(p).length === X.N, 'acróstico: cortes de la frase'); seen.add(p.phrase.id);
    }
    const ids = B.phrases.F.map(p => p.id); ok(X.build(rng('z'), 'facil', ids.slice(1)).phrase.id === ids[0], 'acróstico: evita las frases recientes');
    console.log(`acróstico: ${ph.length} frases (${lvs.map(k => B.phrases[k].length).join('/')}) y ${lvs.reduce((a, k) => a + X.POOL[k].length, 0)} palabras (${lvs.map(k => X.POOL[k].length).join('/')}), ${raw.length} propias · ${n} partidas, ${seen.size} frases vistas · regalos ${Object.entries(gave).map(([a, b]) => `${a} ${b.toFixed(0)}`).join(', ')} · ${Date.now() - t} ms`);
}
// ── Conexiones ──
{
    const X = G.connectionsLogic, B = G.connectionsBank, t = Date.now();
    for (const [lv, n] of [['F', 60], ['M', 80], ['D', 70]]) ok(B.CATS.filter(c => c.lv === lv).length >= n, `conexiones: pocas colecciones de nivel ${lv}`);
    for (const c of B.CATS) {
        ok(c.words.length >= 7, `conexiones: «${c.name}» tiene menos de 7 cartas`);
        ok(new Set(c.keys).size === c.keys.length, `conexiones: «${c.name}» repite carta`);
        ok(!c.ban.some(k => c.keys.includes(k)), `conexiones: «${c.name}» veta una carta suya`);
        ok(c.words.every(w => w === w.trim() && w.length > 1), `conexiones: «${c.name}» tiene una carta mal escrita`);
        if (c.hides) ok(c.words.every(w => c.hides.some(h => B.plain(w).includes(h))), `conexiones: en «${c.name}» alguna palabra no esconde nada`);
        if (c.palindrome) ok(c.words.every(B.isPal), `conexiones: «${c.name}» no son palíndromos`);
        ok(B.CATS.filter(d => B.compatible(c, d)).length > 60, `conexiones: «${c.name}» casi no combina con otras`);
    }
    const seen = new Set();
    for (const lv of Object.keys(X.LEVELS)) for (let k = 0; k < 60; k++) {
        const st = X.deal(rng(lv + k), lv), L = X.LEVELS[lv], all = st.cols.flatMap(c => c.down.concat(c.up)).concat(st.deck);
        ok(st.cards.length === 49 && new Set(all).size === 49, `conexiones ${lv}: 49 cartas, cada una en un sitio`);
        ok(st.groups.length === 7 && st.groups.every((g, i) => st.cards.filter(c => c.g === i).length === 7), `conexiones ${lv}: 7 colecciones de 7`);
        ok(new Set(st.cards.map(c => B.norm(c.w))).size === 49, `conexiones ${lv}: carta repetida`);
        ok(st.groups.every(g => (L.mix[g.id[0]] || 0) > 0), `conexiones ${lv}: colección de otro nivel`);
        if (lv === 'diario') ok(st.groups.every(g => g.id[0] !== 'D'), 'conexiones: el diario sólo usa fácil y medio');
        seen.add(st.groups.map(g => g.id).sort().join());
        // Se gana siguiendo las pistas, sin un solo fallo y sin perder cartas por el camino
        let n = 0;
        while (!X.won(st) && n++ < 1500) {
            const h = X.hint(st); if (!h) break;
            if (h.deck !== undefined) { X.draw(st); continue; }
            ok(X.check(st, h.from, h.to) === 'ok', `conexiones ${lv}: pista imposible`); X.move(st, h.from, h.to);
        }
        ok(X.won(st), `conexiones ${lv}: las pistas no llevan a ganar (${st.done.length}/7)`);
        ok(!st.deck.length && !st.waste.length && st.cols.every(c => !c.up.length && !c.down.length), `conexiones ${lv}: quedan cartas al ganar`);
    }
    // Fallos y falta de espacio
    {
        const cards = []; for (let g = 0; g < 7; g++) for (let i = 0; i < 7; i++) cards.push({ w: `${g}${i}`, g });
        const id = (g, i) => g * 7 + i, st = { cards, groups: [], done: [], waste: [], deck: [], slots: [{ g: 0, ids: [id(0, 0)] }, { g: 1, ids: [id(1, 0)] }, { g: 2, ids: [id(2, 0)] }],
            cols: [3, 4, 5, 6].map((g, k) => ({ up: [id(g, 0)], down: k < 3 ? [1, 2, 3, 4, 5, 6].map(i => id(k, i)) : [] })) };
        ok(X.check(st, { t: 'col', i: 0 }, { t: 'slot', i: 0 }) === 'miss' && X.check(st, { t: 'col', i: 0 }, { t: 'col', i: 1 }) === 'miss', 'conexiones: otro tema es fallo');
        ok(X.stuck(st) && !X.solve(st), 'conexiones: con los huecos llenos y nada que encaje, no queda espacio');
        st.slots[2] = null; ok(!X.stuck(st) && X.check(st, { t: 'col', i: 0 }, { t: 'slot', i: 2 }) === 'ok', 'conexiones: un hueco libre da salida');
        st.cols[3].up = [id(1, 1)]; ok(X.check(st, { t: 'col', i: 3 }, { t: 'slot', i: 2 }) === 'open', 'conexiones: no se abre dos veces el mismo tema');
    }
    ok(JSON.stringify(X.deal(rng('connections:2026-12-27'), 'diario')) === JSON.stringify(X.deal(rng('connections:2026-12-27'), 'diario')), 'conexiones: el diario es igual para todos');
    console.log(`conexiones: ${B.CATS.length} colecciones, ${B.CATS.reduce((a, c) => a + c.words.length, 0)} cartas · 240 partidas, ${seen.size} combinaciones distintas · ${Date.now() - t} ms`);
}
console.log(bad ? `\nRESULT: ${bad} FALLOS` : '\nRESULT: OK'); process.exit(bad ? 1 : 0);
