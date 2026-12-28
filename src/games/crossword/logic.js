import { Nexus } from '../../core/namespace.js';
/* ============================================================
   NEXUS ARCADE · games/crossword/logic.js
   Reglas puras de Acróstico: 20 líneas paralelas de hasta 9 casillas y
   una columna central que las cruza todas y esconde una frase.
   Partida: { phrase, rows: [{ w, label, clue, o }] } · o: columna en la
   que empieza la palabra (w[C - o] es siempre la letra de la frase).
   Línea: 0 … 19 (horizontales) o 'V' (la frase). Casilla: «fila,columna».
   ============================================================ */
import { crosswordBank } from './bank.js';
import { pasapalabraBank } from '../pasapalabra/bank.js';
(function () {
    'use strict';
    const N = 20, COLS = 9, C = 4, MIN = 4;
    /* words: líneas de cada nivel · given: letras puestas por línea · theme: líneas resueltas para ver el tema · exact: al fallar señala qué letras ·
       gifts: letras que reparte a otras líneas cada palabra acertada */
    const LEVELS = {
        facil: { phrases: 'F', words: { F: 20 }, given: 1, gifts: 4, theme: 0, exact: true },
        medio: { phrases: 'M', words: { M: 20 }, given: 0, gifts: 3, theme: 0, exact: false },
        dificil: { phrases: 'MD', words: { D: 20 }, given: 0, gifts: 2, theme: 10, exact: false },
        diario: { phrases: 'FM', words: { F: 10, M: 10 }, given: 0, gifts: 3, theme: 0, exact: false }
    };
    const { norm } = crosswordBank;

    /** Palabras de un nivel: las propias y las del Pasapalabra, sin repetir entre niveles. */
    const PP = { F: ['basic'], M: ['medium'], D: ['hard', 'pro'] };
    const POOL = {}, INDEX = {};
    { const seen = new Set();
        for (const lv of ['F', 'M', 'D']) {
            const all = crosswordBank.words[lv].concat(PP[lv].flatMap(k => pasapalabraBank.LEVELS[k].map(q => ({ w: norm(q.a), label: q.a.charAt(0).toUpperCase() + q.a.slice(1), clue: q.d.replace(/\.$/, '') }))));
            POOL[lv] = all.filter(x => x.w.length >= MIN && x.w.length <= COLS && !seen.has(x.w) && !norm(x.clue).includes(x.w) && seen.add(x.w));
            // Por letra: qué palabras la pueden poner en la columna central, y dónde empezarían
            const ix = INDEX[lv] = {};
            for (const x of POOL[lv]) for (let k = 0; k < x.w.length; k++) { const o = C - k; if (o >= 0 && o + x.w.length <= COLS) (ix[x.w[k]] = ix[x.w[k]] || []).push({ x, o }); }
        } }

    /** Crea una partida. avoid: identificadores de frases jugadas hace poco. */
    function build(r, level, avoid = []) {
        const L = LEVELS[level], all = [...L.phrases].flatMap(k => crosswordBank.phrases[k]), fresh = all.filter(p => !avoid.includes(p.id));
        const phrase = r.pick(fresh.length ? fresh : all), inPhrase = phrase.text.split(' ').map(norm);
        const lv = r.shuffle(Object.entries(L.words).flatMap(([k, n]) => Array(n).fill(k)));
        const used = new Set(inPhrase), rows = Array(N);
        // Primero las letras con menos palabras donde elegir
        const order = [...phrase.key].map((ch, i) => ({ ch, i, n: (INDEX[lv[i]][ch] || []).length })).sort((a, b) => a.n - b.n);
        for (const { ch, i } of order) {
            let pool = []; for (const k of [lv[i], ...Object.keys(L.words), 'M', 'F', 'D']) { pool = (INDEX[k][ch] || []).filter(q => !used.has(q.x.w)); if (pool.length) break; }
            // Las largas tienen menos sitios posibles: pesan más para que no salgan sólo palabras cortas
            const wt = pool.map(q => q.x.w.length ** 2); let t = r() * wt.reduce((a, b) => a + b, 0), j = 0; while (j < pool.length - 1 && (t -= wt[j]) > 0) j++;
            const q = pool[j]; used.add(q.x.w); rows[i] = { w: q.x.w, label: q.x.label, clue: q.x.clue, o: q.o };
        }
        const given = [];
        if (L.given) rows.forEach((x, i) => { const ks = [...x.w].map((_, k) => x.o + k).filter(c => c !== C); given.push(i + ',' + (x.o !== C ? x.o : r.pick(ks))); });
        return { phrase: { id: phrase.id, theme: phrase.theme, text: phrase.text, clue: phrase.clue, key: phrase.key }, rows, given };
    }

    const lineCells = (p, line) => (line === 'V' ? p.rows.map((_, i) => i + ',' + C) : [...p.rows[line].w].map((_, k) => line + ',' + (p.rows[line].o + k)));
    const answer = (p, key) => { const [i, c] = key.split(',').map(Number), x = p.rows[i]; return x && x.w[c - x.o]; };
    /** Estado de una línea: 'ok' | 'bad' | '' (sin terminar). */
    function check(p, fill, line) {
        const cells = lineCells(p, line);
        if (cells.some(k => !fill[k])) return '';
        return cells.every(k => fill[k] === answer(p, k)) ? 'ok' : 'bad';
    }
    /**
     * Letras que regala la línea `row` recién acertada: cada una salta a otra línea sin resolver donde esa misma letra es correcta.
     * Una por línea, a casillas vacías, sin pasar de la mitad de la palabra; a la columna de la frase, como mucho una.
     * locked(key): casilla fija. → [{ from, to }]
     */
    function gifts(p, fill, locked, row, n, r) {
        const src = r.shuffle(lineCells(p, row)), used = new Set([row]), out = []; let gold = lineCells(p, 'V').filter(k => !fill[k]).length > 4;
        const room = p.rows.map((x, i) => { const cs = lineCells(p, i), fix = cs.filter(locked).length, empty = cs.filter(k => !fill[k]).length; return empty > 1 && fix < Math.floor(x.w.length / 2) ? 1 / (1 + fix) + (Math.abs(i - row) < 8 ? 0.4 : 0) : 0; });
        for (const from of src) {
            if (out.length >= n) break;
            const ch = answer(p, from), opts = [];
            p.rows.forEach((_, i) => { if (!room[i] || used.has(i)) return; for (const k of lineCells(p, i)) if (!fill[k] && answer(p, k) === ch && (gold || !k.endsWith(',' + C))) opts.push({ i, k, v: room[i] + r() * 0.6 }); });
            if (!opts.length) continue;
            const o = opts.reduce((a, b) => (b.v > a.v ? b : a)); used.add(o.i); if (o.k.endsWith(',' + C)) gold = false;
            out.push({ from, to: o.k });
        }
        return out;
    }
    /** Por cada línea, a qué palabra de la frase pertenece su letra (para los cortes y los colores). */
    const wordOf = (p) => p.phrase.text.split(' ').flatMap((w, i) => Array(norm(w).length).fill(i));

    Nexus.games.crosswordLogic = { N, COLS, C, LEVELS, POOL, INDEX, build, lineCells, answer, check, gifts, wordOf };
})();
export const crosswordLogic = Nexus.games.crosswordLogic;
