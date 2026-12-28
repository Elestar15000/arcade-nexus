/* ============================================================
   NEXUS ARCADE · games/crossword/game.js
   Acróstico: 20 líneas paralelas con su definición y una columna que
   las cruza y esconde una frase. Cada línea se comprueba al acabar de
   escribirla; si está bien, queda fija. Fácil, medio, difícil y diario.
   Las reglas están en logic.js y las frases y palabras en bank.js.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
import { arcade, definePlugin } from '../sdk.js';
import { crosswordLogic } from './logic.js';
import { PuzzleGame, seed } from '../shared/puzzle.js';
export default (function () {
    'use strict';
    const { esc, formatTime, formatNumber } = Nexus.util;
    const L = crosswordLogic, { N, C, COLS } = L;
    const DATA_V = 2;           // versión de la partida guardada (la 1 era el crucigrama)
    const COLORS = 7, INLINE = 620;     // desde este ancho, la definición va al lado de cada línea

    const MODES = [
        { id: 'facil', label: 'Fácil', emoji: '🟢', desc: 'Palabras sencillas y una letra puesta por línea' },
        { id: 'medio', label: 'Medio', emoji: '🟡', desc: 'Cultura general' },
        { id: 'dificil', label: 'Difícil', emoji: '🔴', desc: 'Palabras cultas y el tema oculto hasta la mitad' },
        { id: 'diario', label: 'Diario', emoji: '📅', desc: 'El mismo para todos', daily: true }
    ];
    const BASE = { facil: 800, medio: 1500, dificil: 2500, diario: 1800 };
    const KEYS = ['QWERTYUIOP', 'ASDFGHJKLÑ', 'ZXCVBNM'];

    class Acrostic extends PuzzleGame {
        constructor(root) {
            super(root, {
                id: 'crossword', name: 'Acróstico', emoji: '✏️', accent: '#a78bfa', modes: MODES,
                tagline: 'Resuelve las 20 líneas y descubre la frase que las cruza.',
                pills: [{ id: 'done', icon: '🧩', init: `0/${N}`, title: 'Líneas resueltas' }, { id: 'misses', icon: '❌', init: '0', title: 'Fallos' }],
                help: ['Cada línea tiene su definición. Al escribir la última letra <b>se comprueba sola</b>: si está bien, queda fija; si no, se marca en rojo.',
                    'Cada palabra acertada <b>regala letras</b> a otras líneas: caen donde encajan y ya no se pueden cambiar.',
                    'La <b>columna dorada</b> cruza las 20 líneas y, leída de arriba abajo, forma una frase. Su color cambia con cada palabra.',
                    '¿Ya la has visto? Pulsa <b>Frase</b> (o toca dos veces una casilla dorada) y escríbela en vertical: cuantas más líneas te falten, más puntos.',
                    'Para corregir una línea en rojo, vuelve a escribirla o toca la letra que quieras cambiar.',
                    '<b>Letra</b> y <b>Línea</b> te dan la solución, pero restan puntos. Se escribe sin tildes; la Ñ cuenta como letra.']
            });
            this.bindGame();
            this.showMenu();
        }

        // ── Plantilla ───────────────────────────────────────
        layout() {
            return {
                main: `<div class="acr-top">
                        <button type="button" class="acr-ic" data-nav-open data-top="nav" aria-label="Navegación" title="Navegación">☰</button>
                        <div class="acr-info"><b data-v="mode">–</b><span data-v="time">0:00</span></div>
                        <div class="acr-count"><small>Líneas</small><b data-v="done">0/${N}</b></div>
                        <button type="button" class="acr-ic acr-ic-main" data-top="pause" aria-label="Pausa" title="Pausa">⏸️</button>
                    </div>
                    <div class="acr-strip acr-phrase"></div>
                    <div class="acr-scroll" id="acr-scroll"><div class="acr-rows"></div></div>
                    <div class="acr-panel">
                        <div class="acr-cluebar"><button type="button" class="acr-nav" data-nav="-1" aria-label="Línea anterior">‹</button><div class="acr-clue" aria-live="polite"></div><button type="button" class="acr-nav" data-nav="1" aria-label="Línea siguiente">›</button></div>
                        <div class="acr-tools"><button type="button" data-t="phrase"><span aria-hidden="true">↕</span>Frase</button><button type="button" data-t="letter"><span aria-hidden="true">🔡</span>Letra</button><button type="button" data-t="word"><span aria-hidden="true">🧾</span>Línea</button></div>
                        <div class="acr-kbd">${KEYS.map(row => `<div>${row.split('').map(k => `<button type="button" data-k="${k}">${k}</button>`).join('')}${row === 'ZXCVBNM' ? '<button type="button" data-k="DEL" class="del" aria-label="Borrar">⌫</button>' : ''}</div>`).join('')}</div>
                    </div>`,
                side: `<div class="ax-card acr-side-phrase"><h3>Frase oculta</h3><div class="acr-phrase stack"></div></div>
                    <div class="ax-card acr-stats"><div><small>Líneas</small><b data-v="done">0/${N}</b></div><div><small>Fallos</small><b data-v="misses">0</b></div><div><small>Ayudas</small><b data-v="reveals">0</b></div></div>`
            };
        }
        pill(id, v) { super.pill(id, v); this.put(id, v); }
        put(id, v) { this.$$(`[data-v="${id}"]`).forEach(e => { if (e.textContent !== String(v)) e.textContent = v; }); }
        savedRun() { const r = super.savedRun(); return r && r.data.v === DATA_V && L.LEVELS[r.mode] ? r : null; }
        showMenu() {
            super.showMenu();
            const logo = this.$('.pz-logo');
            if (logo) logo.insertAdjacentHTML('beforebegin', `<div class="acr-hero" aria-hidden="true">${[['LUNA', 2], ['PIANO', 1], ['RELOJ', 3]].map(([w, k], i) => `<div style="--s:${3 - k}">${[...w].map((c, j) => `<i class="${j === k ? 'g' : ''}">${c}</i>`).join('')}</div>`).join('')}</div>`);
        }
        menuExtra() { return '<div class="acr-exit"><button type="button" class="btn btn-ghost" data-nav-open>☰ Navegación</button><a class="btn btn-ghost" href="#/library">🗂️ Biblioteca</a></div>'; }

        // ── Partida ─────────────────────────────────────────
        newGame(mode, r, daily) {
            const s = this.saves(), recent = daily ? [] : s.recent || [];
            this.p = L.build(r, mode.id, recent);
            if (!daily) s.recent = recent.concat(this.p.phrase.id).slice(-30);
            this.fill = {}; this.p.given.forEach(k => { this.fill[k] = L.answer(this.p, k); });
            this.revealed = []; this.gifts = []; this.bad = []; this.misses = 0; this.reveals = 0; this.early = 0;
            this.setup(); this.select(0);
        }
        serialize() { return { v: DATA_V, p: this.p, f: this.fill, rv: this.revealed, g: this.gifts, b: this.bad, m: this.misses, rc: this.reveals, e: this.early, l: this.line, c: this.cur }; }
        restore(d) {
            this.p = d.p; this.fill = d.f; this.revealed = d.rv; this.gifts = d.g || []; this.bad = d.b; this.misses = d.m; this.reveals = d.rc; this.early = d.e;
            this.setup(); this.line = d.l; this.cur = d.c; this.fresh = true;
            this.later(() => this.reveal(true), 60);
        }

        /** Crea las líneas y la frase una sola vez; render() sólo cambia clases y letras. */
        setup() {
            const p = this.p, W = L.wordOf(p);
            this.words = W;
            this.$('.acr-rows').innerHTML = p.rows.map((x, i) => `<div class="acr-row${i && W[i] !== W[i - 1] ? ' cut' : ''}${i < N - 1 && W[i] === W[i + 1] ? ' join' : ''}" data-i="${i}" style="--wc:var(--k${W[i] % COLORS})">
                <div class="acr-line">${[...x.w].map((_, k) => `<button type="button" class="acr-c${x.o + k === C ? ' g' : ''}" data-k="${i},${x.o + k}" style="grid-column:${x.o + k + 1};--n:${k}" tabindex="-1">${k ? '' : `<sup>${i + 1}</sup>`}<b></b></button>`).join('')}</div>
                <p class="acr-rclue"><span>${esc(x.clue)}</span><small></small></p></div>`).join('');
            const words = p.phrase.text.split(' ').map((_, w) => W.map((q, i) => (q === w ? i : -1)).filter(i => i >= 0));
            this.$$('.acr-phrase').forEach(e => { e.innerHTML = `<small class="acr-theme"></small><div class="acr-words">${words.map((is, w) => `<span style="--wc:var(--k${w % COLORS});--l:${is.length}">${is.map(i => `<i data-p="${i}"></i>`).join('')}</span>`).join('')}</div>`; });
            this.cells = new Map(this.$$('.acr-c').map(e => [e.dataset.k, e]));
            this.rows = this.$$('.acr-row');
            this.$('#acr-scroll').scrollTop = 0;
            this.measure();
        }
        measure() {
            const S = this.$('#acr-scroll'), W = S.clientWidth - 12, H = S.clientHeight; if (W < 60 || !H) return;
            const inline = W >= INLINE, w = inline ? Math.min(W * 0.55, W - 230) : W;
            const cs = Math.floor(Math.max(24, Math.min((w - (COLS - 1) * 4) / COLS, inline ? 50 : 62, H / (inline ? 6 : 4.6))));
            S.style.setProperty('--cs', cs + 'px'); S.classList.toggle('inline', inline); this.fitClue();
        }

        /** Las definiciones muy largas encogen la letra lo justo para caber enteras. */
        fitClue() { const q = this.$('.acr-clue'); q.style.fontSize = ''; let f = parseFloat(getComputedStyle(q).fontSize); while (f > 10 && q.lastElementChild && q.lastElementChild.offsetHeight > q.clientHeight - 8) q.style.fontSize = (f -= 0.5) + 'px'; }

        // ── Estado de las líneas ────────────────────────────
        done(line) { return L.check(this.p, this.fill, line) === 'ok'; }
        linesAt(key) { const [i, c] = key.split(',').map(Number); return c === C ? [i, 'V'] : [i]; }
        locked(key) { return this.p.given.includes(key) || this.revealed.includes(key) || this.gifts.includes(key) || this.linesAt(key).some(l => this.done(l)); }
        nDone() { return this.p.rows.reduce((n, _, i) => n + this.done(i), 0); }
        firstEmpty(line) { const cs = L.lineCells(this.p, line); return cs.find(k => !this.fill[k]) || cs.find(k => !this.locked(k)) || cs[0]; }
        /** Elige una línea (0 … 19 o 'V'); key: la casilla tocada, si la hay. */
        select(line, key) {
            if (key && this.locked(key) && !this.done(line)) key = null;       // las letras fijas no se eligen
            this.line = line; this.cur = key || this.firstEmpty(line); this.fresh = !key;
            this.render(); this.reveal();
        }
        /** Desplaza las líneas para que la actual quede a la vista, con alguna de alrededor. */
        reveal(now) {
            const S = this.$('#acr-scroll'), e = this.rows[+this.cur.split(',')[0]]; if (!e) return;
            const top = e.offsetTop, h = e.offsetHeight, m = Math.min(h * 1.25, (S.clientHeight - h) / 2), y = S.scrollTop;
            const to = top - m < y ? top - m : top + h + m > y + S.clientHeight ? top + h + m - S.clientHeight : y;
            this.scrollEnd = Math.max(0, Math.min(to, S.scrollHeight - S.clientHeight));
            if (to !== y) S.scrollTo({ top: to, behavior: now === true || document.documentElement.dataset.motion === 'reduced' ? 'auto' : 'smooth' });
        }
        /** Línea sin resolver siguiente (d = 1) o anterior (−1). */
        nextLine(d) {
            const from = this.line === 'V' ? +this.cur.split(',')[0] - (d > 0 ? 1 : 0) : this.line;
            for (let k = 1; k <= N; k++) { const i = (from + d * k + N * 2) % N; if (!this.done(i)) { this.select(i); return; } }
        }
        toggleV(key) {
            if (this.line === 'V') { this.select(+this.cur.split(',')[0]); return; }
            if (this.done('V')) { this.toast('La frase ya está resuelta'); return; }
            this.select('V', key);
        }

        // ── Entrada ─────────────────────────────────────────
        bindGame() {
            const on = (q, fn) => this.$$(q).forEach(e => e.addEventListener('click', (ev) => { if (this.state === 'playing') fn(ev); }));
            on('.acr-rows', (e) => {
                const c = e.target.closest('.acr-c'), r = e.target.closest('.acr-row'); if (!r) return;
                arcade.audio.play('click');
                if (!c) { this.select(+r.dataset.i); return; }
                const k = c.dataset.k, gold = this.linesAt(k).length > 1;
                if (gold && (k === this.cur || this.line === 'V')) { if (k === this.cur) this.toggleV(k); else this.select('V', k); } else this.select(+r.dataset.i, k);
            });
            on('.acr-phrase', (e) => { const i = e.target.closest('[data-p]'); if (this.done('V')) { if (i) this.select(+i.dataset.p); return; } this.select('V', i ? `${i.dataset.p},${C}` : undefined); });
            on('.acr-kbd', (e) => { const b = e.target.closest('[data-k]'); if (b) this.key(b.dataset.k); });
            on('.acr-nav', (e) => this.nextLine(+e.target.closest('.acr-nav').dataset.nav));
            on('.acr-clue', () => this.reveal());
            on('.acr-tools', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; if (b.dataset.t === 'phrase') { arcade.audio.play('click'); this.toggleV(); } else this.help(b.dataset.t); });
            this.$('.acr-top').addEventListener('click', (e) => { const b = e.target.closest('[data-top]'); if (b && this.state === 'playing') this.pause(); });
            this.onKey = (e) => {
                if (this.state !== 'playing' || !this.overlay.hidden || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,textarea') || document.querySelector('.modal-overlay.active')) return;
                const k = e.key;
                if (/^[a-zñ]$/i.test(k)) this.key(k.toUpperCase());
                else if (k === 'Backspace') this.key('DEL');
                else if (k === 'Tab' || k === 'Enter') this.nextLine(e.shiftKey ? -1 : 1);
                else if (k === ' ') this.toggleV();
                else if (k.startsWith('Arrow')) this.arrow(k.slice(5));
                else return;
                e.preventDefault();
            };
            document.addEventListener('keydown', this.onKey);
            if (window.ResizeObserver) { this.ro = new ResizeObserver(() => { if (!this.p) return; this.measure(); this.reveal(true); }); this.ro.observe(this.$('#acr-scroll')); }
        }
        arrow(d) {
            const [i, c] = this.cur.split(',').map(Number), V = this.line === 'V', d1 = d === 'Up' || d === 'Left' ? -1 : 1, free = (k) => !this.locked(k);
            if (d === 'Up' || d === 'Down') {
                let j = i + d1; if (V) while (j >= 0 && j < N && !free(`${j},${C}`)) j += d1;
                if (j >= 0 && j < N) { if (V) this.select('V', `${j},${C}`); else this.select(j); }
                return;
            }
            const x = this.p.rows[i], in_ = (q) => q >= x.o && q < x.o + x.w.length; let n = c + d1; while (in_(n) && !free(`${i},${n}`)) n += d1;
            if (in_(n)) this.select(i, `${i},${n}`);
        }

        key(k) {
            const { line } = this; if (this.done(line)) return;
            const cells = L.lineCells(this.p, line);
            // Línea en rojo: al escribir encima se borra lo que estaba mal y se empieza de nuevo
            if (k !== 'DEL' && this.fresh && this.bad.includes(line)) {
                cells.forEach(c => { if (!this.locked(c) && (!this.lv.exact || this.fill[c] !== L.answer(this.p, c))) delete this.fill[c]; });
                this.clean(cells); this.cur = this.firstEmpty(line);
            }
            let at = cells.indexOf(this.cur);
            if (k === 'DEL') {
                const free = (j) => j >= 0 && !this.locked(cells[j]);
                if (!(free(at) && this.fill[cells[at]])) { let j = at - 1; while (j >= 0 && !(free(j) && this.fill[cells[j]])) j--; if (j < 0) return; at = j; }
                delete this.fill[cells[at]]; this.clean([cells[at]]); this.cur = cells[at]; this.fresh = false;
                arcade.audio.play('click'); this.render(); this.reveal(); this.saveRun(); return;
            }
            if (this.locked(this.cur)) { const j = cells.findIndex((c, q) => q > at && !this.locked(c)); this.cur = j >= 0 ? cells[j] : this.firstEmpty(line); at = cells.indexOf(this.cur); if (this.locked(this.cur)) return; }
            this.fill[this.cur] = k; this.clean([this.cur]);
            const key = this.cur;
            this.cur = cells.slice(at + 1).find(c => !this.fill[c]) || cells.find(c => !this.fill[c]) || key;
            this.settle([key], line);
        }
        /** Quita la marca de error de las líneas que pasan por esas casillas. */
        clean(keys) { const t = new Set(keys.flatMap(k => this.linesAt(k))); this.bad = this.bad.filter(l => !t.has(l)); }
        get lv() { return L.LEVELS[this.mode.id]; }

        /** Comprueba las líneas que se acaban de completar. */
        settle(keys, active, bought) {
            const lines = [...new Set(keys.flatMap(k => this.linesAt(k)))], res = lines.map(l => [l, L.check(this.p, this.fill, l)]);
            const ok = res.filter(x => x[1] === 'ok').map(x => x[0]), bad = res.filter(x => x[1] === 'bad').map(x => x[0]);
            bad.forEach(l => { if (!this.bad.includes(l)) this.bad.push(l); });
            if (bad.includes(active)) { this.misses++; this.fresh = true; }
            const n = this.nDone(), guess = ok.includes('V') && active === 'V' && !this.wasV; if (guess && !this.revealedAll()) this.early = N - n;
            const fly = bought ? [] : ok.filter(l => l !== 'V' && n < N).flatMap(l => this.give(l));
            this.render();
            bad.forEach(l => this.anim(l, 'shake', 460)); ok.forEach(l => this.anim(l, 'pop', 900));
            if (n === N) { this.win(); return; }
            this.saveRun();
            if (guess) { arcade.audio.play('win'); this.banner(this.p.phrase.text); }
            else if (ok.length) arcade.audio.play('correct'); else if (bad.includes(active)) { arcade.audio.play('error'); this.toast(this.lv.exact ? 'Hay letras que no son' : 'No es esa respuesta'); } else arcade.audio.play('click');
            if (ok.includes(active)) { if (active === 'V') this.select(this.p.rows.findIndex((_, i) => !this.done(i))); else this.nextLine(1); } else this.reveal();
            this.launch(fly);
        }
        /** Letras de regalo de una línea acertada: quedan puestas y fijas. */
        give(line) {
            const g = L.gifts(this.p, this.fill, (k) => this.locked(k), line, this.lv.gifts, seed.rng(`${this.p.phrase.id}:${line}`));
            g.forEach(({ to }) => { this.fill[to] = L.answer(this.p, to); this.gifts.push(to); });
            return g;
        }
        /** Cada letra vuela de su casilla a la nueva, que no se ve hasta que aterriza. Fuera de la vista, sale por el borde. */
        launch(list) {
            if (!list.length) return;
            const land = (e, first) => { e.classList.remove('wait'); e.classList.add('gift'); if (first) arcade.audio.play('orbCollect'); this.later(() => e.classList.remove('gift'), 900); };
            if (document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches) { list.forEach(({ to }, i) => land(this.cells.get(to), !i)); return; }
            const B = this.$('.pz-body'), S = this.$('#acr-scroll'), b = B.getBoundingClientRect(), v = S.getBoundingClientRect(), dy = this.scrollEnd - S.scrollTop;
            list.forEach(({ from, to }, i) => {
                const f = this.cells.get(from).getBoundingClientRect(), e = this.cells.get(to), t = e.getBoundingClientRect(), y = t.top - dy, out = y < v.top - 4 || y > v.bottom - t.height + 4;
                const x0 = f.left - b.left, y0 = f.top - b.top, x1 = t.left - b.left, y1 = Math.max(v.top - t.height / 2, Math.min(v.bottom - t.height / 2, y)) - b.top, up = Math.min(y0, y1) - f.height * (0.9 + i * 0.25);
                const q = document.createElement('div'); q.className = 'acr-fly'; q.style.cssText = `width:${f.width}px;height:${f.height}px;font-size:${f.width * 0.6}px`; q.textContent = L.answer(this.p, to); B.appendChild(q); e.classList.add('wait');
                const at = (x, yy, s, r, o = 1) => ({ transform: `translate(${x}px,${yy}px) scale(${s}) rotate(${r}deg)`, opacity: o }), k = (u) => (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * up + u * u * y1;
                const frames = [at(x0, y0, 0.7, 0, 0), ...[0.12, 0.3, 0.5, 0.7, 0.88].map(u => at(x0 + (x1 - x0) * u, k(u), 1 + 0.35 * Math.sin(Math.PI * u), (i % 2 ? 16 : -16) * Math.sin(Math.PI * u))), at(x1, y1, 1, 0, out ? 0 : 1)];
                q.animate(frames, { duration: 720, delay: 160 + i * 130, easing: 'cubic-bezier(.4,.1,.5,1)', fill: 'both' });
                this.later(() => { q.remove(); land(e, !i); if (!out) this.spark(x1 + t.width / 2, y1 + t.height / 2, t.width); }, 880 + i * 130);
            });
        }
        /** Rombos que saltan al caer una letra. */
        spark(x, y, w) {
            const b = document.createElement('div'); b.className = 'acr-spark'; b.style.cssText = `left:${x}px;top:${y}px`; b.innerHTML = Array.from({ length: 8 }, (_, i) => `<i style="--a:${i * 45 + 20}deg;--r:${Math.round(w * (i % 2 ? 0.95 : 1.25))}px"></i>`).join('');
            this.$('.pz-body').appendChild(b); this.later(() => b.remove(), 700);
        }
        revealedAll() { return this.p.rows.every((_, i) => this.revealed.includes(i + ',' + C)); }
        anim(line, cls, ms) { L.lineCells(this.p, line).forEach((k, i) => { const e = this.cells.get(k); e.style.setProperty('--d', i * 35 + 'ms'); e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); this.later(() => e.classList.remove(cls), ms + i * 35); }); }
        banner(text) {
            const b = document.createElement('div'); b.className = 'acr-banner'; b.innerHTML = `<small>¡Frase descubierta!</small><b>${esc(text)}</b>`;
            this.$('.pz-body').appendChild(b); this.later(() => b.remove(), 2200);
        }

        help(t) {
            const { line } = this; if (this.done(line)) return;
            const wrong = (k) => this.fill[k] !== L.answer(this.p, k);
            const cells = L.lineCells(this.p, line), keys = t === 'word' ? cells.filter(wrong) : [wrong(this.cur) ? this.cur : cells.find(wrong)];
            this.clean(keys);
            keys.forEach(k => { this.fill[k] = L.answer(this.p, k); this.revealed.push(k); }); this.reveals += keys.length;
            this.cur = this.firstEmpty(line); this.fresh = true;
            arcade.audio.play('powerActivate'); this.settle(keys, line, t === 'word');
        }

        // ── Pintado ─────────────────────────────────────────
        render() {
            const { p } = this; if (!p) return;
            const act = new Set(L.lineCells(p, this.line)), V = this.done('V'), ok = p.rows.map((_, i) => this.done(i)), n = ok.filter(Boolean).length;
            const bad = new Set(this.bad.flatMap(l => L.lineCells(p, l).filter(k => !this.locked(k) && (!this.lv.exact || this.fill[k] !== L.answer(p, k)))));
            for (const [k, e] of this.cells) {
                const [i, c] = k.split(',').map(Number), ch = this.fill[k] || '', fix = p.given.includes(k) || this.revealed.includes(k) || this.gifts.includes(k);
                const cls = { ok: ok[i], sure: c === C && V, on: act.has(k), cur: k === this.cur && !ok[i], bad: bad.has(k), fix, rev: this.revealed.includes(k) };
                for (const q in cls) e.classList.toggle(q, !!cls[q]);
                const b = e.lastElementChild; if (b.textContent !== ch) b.textContent = ch;
                e.setAttribute('aria-label', `Línea ${i + 1}, ${ch || 'vacía'}`);
            }
            this.rows.forEach((e, i) => {
                e.classList.toggle('ok', ok[i]); e.classList.toggle('on', this.line === i); e.classList.toggle('bad', this.bad.includes(i));
                const s = e.querySelector('small'), x = p.rows[i], t = ok[i] ? x.label : this.size(x); if (s.textContent !== t) s.textContent = t;
            });
            this.$('.acr-rows').classList.toggle('vertical', this.line === 'V');
            this.$$('[data-p]').forEach(e => { const i = +e.dataset.p, k = i + ',' + C, ch = this.fill[k] || ''; if (e.textContent !== ch) e.textContent = ch; e.className = `${ok[i] || V ? 'ok' : bad.has(k) ? 'bad' : ''}${this.line === 'V' && k === this.cur ? ' cur' : ''}`; });
            const theme = n >= this.lv.theme || V ? p.phrase.theme : `Tema oculto: faltan ${this.lv.theme - n} líneas`;
            this.$$('.acr-theme').forEach(e => { e.textContent = V ? `${p.phrase.theme} · resuelta` : theme; });
            const x = this.line === 'V' ? null : p.rows[this.line], known = n >= this.lv.theme || V;
            const html = x ? `<b>${this.line + 1}</b><span>${esc(x.clue)} <small>${ok[this.line] ? esc(x.label) : this.size(x)}</small></span>`
                : `<b>↓</b><span>${known ? `${esc(p.phrase.theme)}: ${esc(p.phrase.clue)}` : 'Escribe la frase de la columna dorada'} <small>${p.phrase.text.split(' ').length} palabras</small></span>`;
            const q = this.$('.acr-clue'); if (q._h !== html) { q._h = html; q.innerHTML = html; this.fitClue(); } q.classList.toggle('v', !x);
            this.$('[data-t=phrase]').classList.toggle('on', this.line === 'V'); this.$('[data-t=phrase]').setAttribute('aria-pressed', this.line === 'V');
            this.$$('.acr-tools button').forEach(b => { b.disabled = b.dataset.t === 'phrase' ? V : this.done(this.line); });
            this.wasV = V;
            this.pill('done', `${n}/${N}`); this.pill('misses', this.misses); this.put('reveals', this.reveals); this.put('mode', this.mode.label); this.put('time', formatTime(this.elapsed));
        }
        /** «5 letras», o «5 + 4 letras» si son dos palabras. */
        size(x) { const w = x.label.split(/[ -]/).map(s => [...s].length); return `${w.join(' + ')} letras`; }

        // ── Final ───────────────────────────────────────────
        summary() { const { phrase: f } = this.p; return `<div class="acr-sum"><small>${esc(f.theme)}</small><p>${f.text.split(' ').map((w, i) => `<span style="--wc:var(--k${i % COLORS})">${esc(w)}</span>`).join(' ')}</p></div>`; }
        extra() { return { reveals: this.reveals, misses: this.misses, early: this.early, lines: this.nDone() }; }
        win() {
            const score = Math.max(100, BASE[this.mode.id] + Math.max(0, 1500 - this.elapsed) + this.early * 40 - this.reveals * 40 - this.misses * 25);
            this.finish({ won: true, score, emoji: '✏️', title: '¡FRASE COMPLETA!', label: formatTime(this.elapsed), delay: 1300, html: this.summary(), extra: this.extra(),
                stats: [{ label: 'Puntos', value: formatNumber(score) }, { label: 'Tiempo', value: formatTime(this.elapsed) }, { label: 'Fallos', value: String(this.misses) }, { label: 'Letras reveladas', value: String(this.reveals) }],
                updateExtra: (x) => { x.words = (x.words || 0) + N; } });
        }
        onGiveUp() {
            const n = this.nDone();
            this.finish({ won: false, score: 0, emoji: '✏️', title: 'TE HAS RENDIDO', html: this.summary(), extra: this.extra(), stats: [{ label: 'Líneas', value: `${n}/${N}` }, { label: 'Tiempo', value: formatTime(this.elapsed) }, { label: 'Fallos', value: String(this.misses) }],
                updateExtra: (x) => { x.words = (x.words || 0) + n; } });
        }
        onDestroy() { document.removeEventListener('keydown', this.onKey); if (this.ro) this.ro.disconnect(); }
    }

    const plugin = definePlugin({ crossword: (root) => new Acrostic(root) });
    return plugin;
})();
