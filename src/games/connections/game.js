/* ============================================================
   NEXUS ARCADE · games/connections/game.js
   Conexiones: un solitario de temas. 49 cartas de 7 colecciones
   secretas, repartidas en montones y un mazo. Se agrupan por tema en
   los huecos; con 7, la colección se descarta. Fácil, medio, difícil y
   diario. Las reglas están en logic.js y las colecciones en bank.js.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
import { arcade, definePlugin } from '../sdk.js';
import { connectionsLogic } from './logic.js';
import { PuzzleGame } from '../shared/puzzle.js';
export default (function () {
    'use strict';
    const { esc, formatTime, formatNumber, dayKey } = Nexus.util;
    const L = connectionsLogic, N = L.N, LV = L.LEVELS;
    const RATIO = 1.15, TALL = 1.45;    // alto / ancho de una carta: el mínimo, y hasta dónde se estira si sobra sitio
    const DATA_V = 2;                   // versión de la partida guardada (la 1 era el juego de 16 palabras)

    const MODES = [
        { id: 'facil', label: 'Fácil', emoji: '🟢', desc: `Temas de todos los días · 4 huecos · ${LV.facil.lives} fallos` },
        { id: 'medio', label: 'Medio', emoji: '🟡', desc: `Cultura general · 3 huecos · ${LV.medio.lives} fallos` },
        { id: 'dificil', label: 'Difícil', emoji: '🔴', desc: `Temas rebuscados y juegos de palabras · ${LV.dificil.lives} fallos` },
        { id: 'diario', label: 'Diario', emoji: '📅', desc: 'El mismo reparto para todos', daily: true }
    ];
    const BASE = { facil: 1500, medio: 2500, dificil: 4500, diario: 3000 };

    /** Corte por sílabas aproximado para las palabras muy largas (en dos líneas con guion). */
    function halves(w) {
        const V = /[aeiouáéíóúü]/i, KEEP = /^(bl|br|cl|cr|dr|fl|fr|gl|gr|pl|pr|tr|ch|ll|rr|qu)$/i, s = [...w]; let best = 0;
        for (let i = 3; i < s.length - 2; i++) {
            const ok = !V.test(s[i]) && V.test(s[i + 1]) && (V.test(s[i - 1]) || !KEEP.test(s[i - 1] + s[i])) || !V.test(s[i]) && !V.test(s[i + 1]) && KEEP.test(s[i] + s[i + 1]) && V.test(s[i + 2] || '');
            if (ok && Math.abs(i - s.length / 2) < Math.abs(best - s.length / 2)) best = i;
        }
        return best ? [s.slice(0, best).join('') + '-', s.slice(best).join('')] : [w];
    }

    /** Ancho de un texto con la letra de las cartas, por cada píxel de tamaño. */
    let ruler = null;
    const textW = (t) => { if (!ruler) ruler = document.createElement('canvas').getContext('2d'); ruler.font = `800 100px ${getComputedStyle(document.documentElement).getPropertyValue('--font-title') || 'sans-serif'}`; return ruler.measureText(t).width / 100; };

    class Connections extends PuzzleGame {
        constructor(root) {
            super(root, {
                id: 'connections', name: 'Conexiones', emoji: '🧩', accent: '#a879ff', modes: MODES,
                tagline: 'Descubre qué tienen en común las cartas y reúnelas en 7 colecciones de 7.',
                pills: [{ id: 'sets', icon: '🗃️', init: '0/7', title: 'Colecciones' }, { id: 'lives', icon: '❤️', init: '5', title: 'Fallos restantes' }],
                help: ['Hay 49 cartas de <b>7 temas secretos</b>, 7 de cada uno. Unas están en montones y otras en el mazo.',
                    'Lleva una carta a un <b>hueco vacío</b> para abrir una colección. Encima solo valen cartas del mismo tema.',
                    'También puedes juntar en los montones cartas que vayan juntas: así destapas las de debajo. En un montón vacío cabe cualquiera.',
                    'Con <b>7 cartas</b> la colección se descarta y el hueco queda libre. Cuando no quedan cartas, ganas.',
                    'Si colocas una carta donde no es, pierdes un <b>fallo</b>. Y ojo con el sitio: si llenas los huecos y nada encaja, se acabó.',
                    'Arrastra las cartas, o toca una y después su destino. Toca el mazo para robar; al acabarse se vuelve a repasar.']
            });
            this.els = [];
            this.bindGame();
            this.showMenu();
        }

        // ── Plantilla ───────────────────────────────────────
        layout() {
            return {
                main: `<div class="cx-top">
                        <button type="button" class="cx-ic" data-nav-open data-top="nav" aria-label="Navegación" title="Navegación">☰</button>
                        <div class="cx-info"><b data-v="mode">–</b><span data-v="time">0:00</span></div>
                        <div class="cx-count" title="Colecciones completadas"><small>Colecciones</small><b data-v="sets">0/7</b></div>
                        <button type="button" class="cx-ic cx-ic-main" data-top="pause" aria-label="Pausa" title="Pausa">⏸️</button>
                    </div>
                    <div class="cx-table" id="cx-table"></div>
                    <div class="cx-bar">
                        <div class="cx-lives" role="img"><small>Fallos restantes</small><span></span></div>
                        <button type="button" class="cx-tool" data-c="undo"><span aria-hidden="true">↶</span><b>Deshacer</b><i data-v="undos">0</i></button>
                        <button type="button" class="cx-tool cx-hint" data-c="hint"><span aria-hidden="true">💡</span><b>Pista</b><i data-v="hints">0</i></button>
                    </div>`,
                side: `<div class="ax-card cx-sets-card"><h3>🗃️ Colecciones</h3><ol class="cx-sets"></ol></div>
                    <div class="ax-card cx-stats"><div><small>Movimientos</small><b data-v="moves">0</b></div><div><small>En el mazo</small><b data-v="deck">0</b></div></div>`
            };
        }
        pill(id, v) { super.pill(id, v); this.put(id, v); }
        put(id, v) { this.$$(`[data-v="${id}"]`).forEach(e => { if (e.textContent !== String(v)) e.textContent = v; }); }
        savedRun() { const r = super.savedRun(); return r && r.data.v === DATA_V && LV[r.mode] ? r : null; }
        showMenu() {
            super.showMenu();
            const logo = this.$('.pz-logo');
            if (logo) logo.insertAdjacentHTML('beforebegin', `<div class="cx-hero" aria-hidden="true">${['Luna', 'Marte', '?', 'Cometa', 'Sol'].map(w => `<span class="${w === '?' ? 'q' : ''}">${w}</span>`).join('')}</div>`);
        }
        menuExtra() { return '<div class="cx-exit"><button type="button" class="btn btn-ghost" data-nav-open>☰ Navegación</button><a class="btn btn-ghost" href="#/library">🗂️ Biblioteca</a></div>'; }

        // ── Partida ─────────────────────────────────────────
        newGame(mode, r) {
            this.st = L.deal(r, mode.id);
            this.lv = LV[mode.id];
            this.misses = 0; this.moves = 0; this.undone = 0; this.hinted = 0; this.tried = []; this.past = []; this.color = {}; this.sel = null;
            this.setup(true);
        }
        serialize() { return { v: DATA_V, st: this.st, m: this.misses, mv: this.moves, u: this.undone, h: this.hinted, t: this.tried, p: this.past.slice(-5), c: this.color }; }
        restore(d) {
            this.lv = LV[this.mode.id];
            this.st = d.st; this.misses = d.m; this.moves = d.mv; this.undone = d.u; this.hinted = d.h; this.tried = d.t; this.past = d.p; this.color = d.c; this.sel = null;
            this.setup(false);
            this.later(() => this.checkStuck(), 300);
        }

        /** Crea las cartas y los sitios de la mesa. Las cartas son siempre las mismas: sólo cambian de posición. */
        setup(dealing) {
            const T = this.table;
            T.innerHTML = `<button type="button" class="cx-spot cx-deck" data-spot="deck" aria-label="Mazo: robar carta"><b></b></button>
                ${Array.from({ length: 4 }, (_, i) => `<div class="cx-spot cx-slot${i >= this.st.slots.length ? ' shut' : ''}" data-spot="slot" data-i="${i}"><span class="cx-tag"></span></div>`).join('')}
                ${this.st.cols.map((_, i) => `<div class="cx-spot cx-col" data-spot="col" data-i="${i}"></div>`).join('')}`;
            this.els = this.st.cards.map((c, id) => {
                const b = document.createElement('div');
                b.className = 'cx-card down'; b.dataset.id = id; b.setAttribute('role', 'button');
                const parts = c.w.split(' ').flatMap(w => (w.length > 11 ? halves(w) : [w]));
                b.innerHTML = `<div class="cx-in"><div class="cx-back"></div><div class="cx-face"><span class="cx-word">${parts.map((x, i) => (i === parts.length - 1 ? esc(x) : x.endsWith('-') && !c.w.split(' ').includes(x) ? `${esc(x.slice(0, -1))}<s>-</s><br>` : `${esc(x)} <br>`)).join('')}</span><i class="cx-num"></i></div></div>`;
                b._parts = parts; b._word = c.w;
                T.appendChild(b); return b;
            });
            T.classList.toggle('deal', dealing);
            if (dealing) this.later(() => T.classList.remove('deal'), 900);
            this.measure();
        }

        // ── Geometría ───────────────────────────────────────
        /** Elige entre mesa vertical (mazo, huecos y montones, uno debajo de otro) y apaisada (montones al lado): la que dé cartas más grandes. */
        measure() {
            const W = this.table.clientWidth, H = this.table.clientHeight; if (!W || !H || !this.st) return;
            const g = Math.max(6, Math.min(16, W * 0.016)), tag = Math.max(23, Math.min(30, H * 0.036)), MAX = 156;
            const v = Math.min((W - 3 * g) / 4, (H - 3 * g - tag) / (RATIO * 4.1), MAX), h = Math.min((W - 7 * g) / 6.6, (H - 2 * tag - 2 * g) / (RATIO * 3), MAX);
            const wide = h > v, cw = Math.floor(Math.max(v, h)), ch = Math.floor(Math.min(cw * TALL, wide ? (H - 2 * tag - 2 * g) / 3 : (H - 3 * g - tag) / 4.1)), G = this.geo = { W, H, g, tag, cw, ch, wide };
            if (!wide) {
                const gx = Math.min(g * 2.4, (W - 4 * cw) / 3), x0 = (W - 4 * cw - 3 * gx) / 2, y1 = ch + g + tag, y2 = y1 + ch + g;
                Object.assign(G, { deck: [x0, 0], waste: [x0 + cw + gx, 0], fan: cw * 0.34, slot: (i) => [x0 + i * (cw + gx), y1], col: (i) => [x0 + i * (cw + gx), y2], gone: [x0 + 3 * (cw + gx), 0] });
            } else {
                const gx = g * 1.4, right = 4 * cw + 3 * gx, left = 2.6 * cw + gx, sep = Math.min(g * 4, W - left - right), x0 = (W - left - right - sep) / 2, xc = x0 + left + sep, sx = x0 + (left - 2 * cw - gx) / 2;
                Object.assign(G, { deck: [x0, 0], waste: [x0 + cw + gx, 0], fan: cw * 0.3, slot: (i) => [sx + (i % 2) * (cw + gx), ch + g + tag + (i > 1 ? ch + g + tag : 0)], col: (i) => [xc + i * (cw + gx), 0], gone: [x0, 0] });
            }
            const T = this.table; T.style.setProperty('--cw', cw + 'px'); T.style.setProperty('--ch', ch + 'px'); T.style.setProperty('--tag', tag + 'px'); T.classList.toggle('wide', wide);
            const at = (q, [x, y]) => { const e = T.querySelector(q); e.style.transform = `translate(${x}px,${y}px)`; };
            at('.cx-deck', G.deck);
            for (let i = 0; i < 4; i++) { at(`.cx-slot[data-i="${i}"]`, G.slot(i)); at(`.cx-col[data-i="${i}"]`, G.col(i)); T.querySelector(`.cx-col[data-i="${i}"]`).style.height = (H - G.col(i)[1]) + 'px'; }
            // Letra de cada carta: la mayor con la que la palabra cabe entera
            this.els.forEach(b => {
                b.style.setProperty('--fs', Math.max(7, Math.min(cw * 0.215, (cw * 0.86 - 4) / Math.max(...b._parts.map(textW)), ch * 0.6 / b._parts.length)).toFixed(1) + 'px');
                b.style.setProperty('--fc', Math.max(6.5, Math.min(ch * 0.155, (cw - 10) / textW(b._word))).toFixed(1) + 'px');
            });
            this.render();
        }

        /** Sitio de cada carta según el estado. */
        places() {
            const { st, geo: G } = this, out = new Map(); let z = 1;
            const put = (id, x, y, o) => out.set(id, Object.assign({ x, y, z: z++ }, o));
            st.done.forEach(g => st.cards.forEach((c, id) => { if (c.g === g) put(id, G.gone[0], G.gone[1], { up: true, gone: true }); }));
            st.deck.forEach((id, k) => put(id, G.deck[0], G.deck[1] - Math.min(3, k * 0.35), { flat: k < st.deck.length - 1 }));
            st.waste.forEach((id, k) => { const back = st.waste.length - 1 - k, n = Math.min(3, st.waste.length); put(id, G.waste[0] + Math.max(0, n - 1 - back) * G.fan, G.waste[1], { up: true, peek: back > 0, take: !back, flat: back > 2 }); });
            st.slots.forEach((s, i) => { if (s) s.ids.forEach((id, k) => { const [x, y] = G.slot(i); put(id, x, y, { up: true, flat: k < s.ids.length - 1, slot: k === s.ids.length - 1 ? s.ids.length : 0, color: this.color[s.g] }); }); });
            st.cols.forEach((c, i) => {
                const [x, y0] = G.col(i), room = G.H - y0 - G.ch - 4, d = c.down.length, u = Math.max(0, c.up.length - 1);
                let ou = G.ch * 0.25, od = G.ch * 0.15;
                if (d * od + u * ou > room) { od = Math.max(G.ch * 0.05, (room - u * ou) / Math.max(1, d)); if (d * od + u * ou > room && u) ou = (room - d * od) / u; }
                let y = y0;
                c.down.forEach(id => { put(id, x, y, {}); y += od; });
                c.up.forEach((id, k) => { put(id, x, y, { up: true, cov: k < c.up.length - 1, take: true, col: i }); y += ou; });
            });
            return out;
        }

        render() {
            if (!this.st || !this.geo) return;
            const { st } = this, P = this.pos = this.places(), sel = this.sel ? new Set(L.source(st, this.sel)) : new Set();
            this.els.forEach((b, id) => {
                const o = P.get(id); if (!o) return;
                b.className = `cx-card${o.up ? '' : ' down'}${o.cov ? ' cov' : ''}${o.peek ? ' peek' : ''}${o.take ? ' take' : ''}${o.gone ? ' gone' : ''}${o.flat ? ' flat' : ''}${o.slot ? ' in-slot' : ''}${sel.has(id) ? ' sel' : ''}`;
                b.style.transform = `translate(${o.x}px,${o.y - (sel.has(id) ? 5 : 0)}px)`; b.style.zIndex = o.z + (sel.has(id) ? 100 : 0);
                if (o.color !== undefined) b.style.setProperty('--gc', `var(--c${o.color})`); else b.style.removeProperty('--gc');
                b.querySelector('.cx-num').textContent = o.slot ? `${o.slot}/${N}` : '';
                b.setAttribute('aria-label', o.up ? st.cards[id].w : 'Carta boca abajo'); b.tabIndex = o.take ? 0 : -1;
            });
            this.table.classList.toggle('picking', !!this.sel);
            const deck = this.$('.cx-deck'); deck.classList.toggle('empty', !st.deck.length); deck.classList.toggle('none', !st.deck.length && !st.waste.length); deck.querySelector('b').textContent = st.deck.length ? st.deck.length : st.waste.length ? '↻' : '';
            this.$$('.cx-slot').forEach((e, i) => { const s = st.slots[i], t = e.querySelector('.cx-tag'); e.classList.toggle('open', !!s); if (s) e.style.setProperty('--gc', `var(--c${this.color[s.g]})`); const n = s ? (this.knows(s) ? st.groups[s.g].name : '¿Tema?') : ''; t.textContent = n;
                if (n) {        // en una línea si se lee bien; si no, en dos, partida por donde quede más ancha
                    const w = (this.geo.cw - (this.geo.wide ? 5 : 15)) * 0.96, one = w / textW(n), W = n.split(' '), two = W.length < 2 ? 0 : w / Math.min(...W.slice(1).map((_, k) => Math.max(textW(W.slice(0, k + 1).join(' ')), textW(W.slice(k + 1).join(' ')))));
                    t.style.fontSize = Math.max(6.5, Math.min(this.geo.tag * 0.5, one >= 10 ? one : Math.max(one, Math.min(two, (this.geo.tag - 4) / 2.05)))).toFixed(1) + 'px';
                }
            });
            // Marcadores
            const left = Math.max(0, this.lv.lives - this.misses);
            this.pill('sets', `${st.done.length}/${N}`); this.pill('lives', left);
            this.put('mode', this.mode.label); this.put('moves', this.moves); this.put('deck', st.deck.length + st.waste.length);
            this.put('undos', this.lv.undos - this.undone); this.put('hints', this.lv.hints - this.hinted);
            this.$('.cx-lives').setAttribute('aria-label', `Fallos restantes: ${left}`); this.$('.cx-lives span').innerHTML = Array.from({ length: this.lv.lives }, (_, i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('');
            this.$('[data-c="undo"]').disabled = !this.past.length || this.undone >= this.lv.undos; this.$('[data-c="hint"]').disabled = this.hinted >= this.lv.hints;
            this.$('.cx-sets').innerHTML = Array.from({ length: N }, (_, k) => {
                const g = st.done[k]; if (g !== undefined) return `<li class="ok" style="--gc:var(--c${this.color[g]})" title="${esc(st.groups[g].words.join(' · '))}"><b>${esc(st.groups[g].name)}</b><small>${st.groups[g].words.map(esc).join(' · ')}</small></li>`;
                const s = st.slots.filter(Boolean)[k - st.done.length]; if (!s) return '<li><b>Por descubrir</b></li>';
                return `<li class="open" style="--gc:var(--c${this.color[s.g]})"><b>${this.knows(s) ? esc(st.groups[s.g].name) : '¿Qué tema es?'}</b><small>${s.ids.map(id => esc(st.cards[id].w)).join(' · ')}</small><i style="width:${s.ids.length / N * 100}%"></i></li>`;
            }).join('');
        }
        /** ¿Se enseña ya el nombre del tema? Depende del nivel; en difícil, sólo al completarlo. */
        knows(s) { return !!this.lv.name && s.ids.length >= this.lv.name; }

        // ── Entrada ─────────────────────────────────────────
        bindGame() {
            this.table = this.$('#cx-table');
            this.$('.cx-top').addEventListener('click', (e) => { if (e.target.closest('[data-top]') && this.state === 'playing') this.pause(); });
            this.$('.cx-bar').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b || this.state !== 'playing') return; if (b.dataset.c === 'undo') this.undo(); else this.hint(); });
            const T = this.table; let d = null;
            T.addEventListener('pointerdown', (e) => {
                if (this.state !== 'playing' || !this.overlay.hidden || (e.button && e.pointerType === 'mouse') || d) return;
                const c = e.target.closest('.cx-card.take'), o = c && this.pos.get(+c.dataset.id);
                d = { id: e.pointerId, x: e.clientX, y: e.clientY, from: o ? (o.col === undefined ? { t: 'waste' } : { t: 'col', i: o.col }) : null, on: false, at: this.spotAt(e) };
                try { T.setPointerCapture(e.pointerId); } catch (_) { /* puntero sintético */ }
            });
            T.addEventListener('pointermove', (e) => {
                if (!d || e.pointerId !== d.id || !d.from) return;
                const dx = e.clientX - d.x, dy = e.clientY - d.y;
                if (!d.on) { if (Math.hypot(dx, dy) < 7) return; d.on = true; this.sel = null; this.render(); d.ids = L.source(this.st, d.from); T.classList.add('dragging', 'picking'); }
                d.ids.forEach((id, k) => { const o = this.pos.get(id), b = this.els[id]; b.classList.add('drag'); b.style.zIndex = 400 + k; b.style.transform = `translate(${o.x + dx}px,${o.y + dy}px) rotate(${Math.max(-5, Math.min(5, dx * 0.03))}deg)`; });
                const s = this.spotAt(e); T.querySelectorAll('.cx-spot.over').forEach(x => x.classList.remove('over')); if (s && s.t !== 'deck') T.querySelector(`.cx-spot[data-spot="${s.t}"][data-i="${s.i}"]`).classList.add('over');
            });
            const end = (e, cancel) => {
                if (!d || e.pointerId !== d.id) return; const q = d; d = null;
                T.classList.remove('dragging'); T.querySelectorAll('.cx-spot.over').forEach(x => x.classList.remove('over'));
                if (this.state !== 'playing') return;
                const to = this.spotAt(e);
                if (q.on) { this.render(); if (!cancel && to && to.t !== 'deck') this.attempt(q.from, to); else this.render(); return; }
                if (!cancel) this.tap(q.at, q.from);
            };
            T.addEventListener('pointerup', (e) => end(e, false)); T.addEventListener('pointercancel', (e) => end(e, true));
            this.onKey = (e) => {
                if (this.state !== 'playing' || !this.overlay.hidden || e.target.closest('input,textarea') || document.querySelector('.modal-overlay.active')) return;
                const k = e.key.toLowerCase();
                if ((k === 'enter' || k === ' ') && e.target.closest('.cx-card.take')) { const o = this.pos.get(+e.target.closest('.cx-card').dataset.id), f = o.col === undefined ? { t: 'waste' } : { t: 'col', i: o.col }; this.tap(f, f); e.preventDefault(); }
                else if ((k === 'enter' || k === ' ') && e.target.closest('.cx-deck')) { this.draw(); e.preventDefault(); }
                else if (k === 'd') this.draw(); else if (k === 'z') this.undo(); else if (k === 'h') this.hint();
                else if (/^[1-4]$/.test(k) && this.sel) this.attempt(this.sel, { t: e.altKey ? 'col' : 'slot', i: +k - 1 });
            };
            document.addEventListener('keydown', this.onKey);
            if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!this.destroyed) this.measure(); });      // con la letra definitiva
            if (window.ResizeObserver) { this.ro = new ResizeObserver(() => this.measure()); this.ro.observe(T); }
        }
        /** Zona de la mesa bajo el puntero: { t: 'deck' | 'waste' | 'slot' | 'col', i }. */
        spotAt(e) {
            const G = this.geo; if (!G) return null;
            const R = this.table.getBoundingClientRect(), x = e.clientX - R.left, y = e.clientY - R.top, m = G.g / 2 + 1;
            const hit = ([a, b], h = G.ch, w = G.cw, up = 0) => x >= a - m && x <= a + w + m && y >= b - up - m && y <= b + h + m;
            if (hit(G.deck)) return { t: 'deck' };
            if (this.st.waste.length && hit(G.waste, G.ch, G.cw + G.fan * 2)) return { t: 'waste' };
            for (let i = 0; i < 4; i++) { if (hit(G.slot(i), G.ch, G.cw, G.tag)) return { t: 'slot', i }; if (hit(G.col(i), G.H)) return { t: 'col', i }; }
            return null;
        }
        tap(at, from) {
            if (!at) { this.sel = null; this.render(); return; }
            if (at.t === 'deck') { this.sel = null; this.draw(); return; }
            if (this.sel) {
                const same = this.sel.t === at.t && this.sel.i === at.i;
                if (same || at.t === 'waste') { this.sel = same ? null : from; arcade.audio.play('click'); this.render(); return; }
                this.attempt(this.sel, at); return;
            }
            if (from) { this.sel = from; arcade.audio.play('click'); this.render(); return; }
            const s = at.t === 'slot' && this.st.slots[at.i];
            if (s) this.toast(s.ids.map(id => this.st.cards[id].w).join(' · '), 3200);
            else if (at.t === 'slot') this.toast(at.i >= this.st.slots.length ? 'En este nivel sólo hay 3 huecos' : 'Trae aquí una carta para abrir una colección');
        }
        draw() {
            const r = L.draw(this.st); if (!r) return;
            this.sel = null; if (r === 'draw') this.moves++; arcade.audio.play('flip'); this.render(); this.saveRun();
        }

        attempt(from, to) {
            const { st } = this, res = L.check(st, from, to); this.sel = null;
            if (!res) { this.render(); return; }
            const ids = L.source(st, from), g = st.cards[ids[0]].g;
            if (res !== 'ok') { this.fail(ids, res, res === 'open' ? 'open' : to.t === 'slot' ? st.slots[to.i].g : L.topG(st, st.cols[to.i]), g); return; }
            this.past.push(JSON.stringify({ cols: st.cols, deck: st.deck, waste: st.waste, slots: st.slots, done: st.done, color: this.color })); if (this.past.length > 5) this.past.shift();
            if (to.t === 'slot' && !st.slots[to.i]) { const used = Object.values(this.color); this.color = Object.assign({}, this.color, { [g]: [0, 1, 2, 3, 4, 5, 6].find(k => !used.includes(k)) }); }
            const spot = to.t === 'slot' ? this.geo.slot(to.i) : null, r = L.move(st, from, to);
            this.moves++;
            if (r.completed >= 0) { this.celebrate(r.completed, spot); arcade.audio.play('correct'); } else arcade.audio.play(to.t === 'slot' ? 'axPickup' : 'click');
            this.render();
            const top = to.t === 'slot' ? st.slots[to.i] : null; if (top) { const b = this.els[top.ids[top.ids.length - 1]]; b.classList.add('pop'); this.later(() => b.classList.remove('pop'), 420); }
            if (L.won(st)) { this.win(); return; }
            this.saveRun(); this.checkStuck();
        }
        fail(ids, res, other, g) {
            const key = res === 'open' ? 'o' + g : [g, other].sort().join('-');
            this.render();
            ids.forEach(id => { const b = this.els[id]; b.classList.add('bad'); this.later(() => b.classList.remove('bad'), 520); });
            if (this.tried.includes(key)) { this.toast('Eso ya lo probaste: no van juntas'); return; }
            this.tried.push(key); this.misses++; arcade.audio.play('error'); this.render();
            ids.forEach(id => this.els[id].classList.add('bad'));
            const left = this.lv.lives - this.misses;
            this.toast(res === 'open' ? 'Ese tema ya tiene su colección abierta' : left === 1 ? 'No van juntas. ¡Te queda un fallo!' : 'No van juntas');
            const l = this.$('.cx-lives'); l.classList.remove('hit'); void l.offsetWidth; l.classList.add('hit');
            if (left <= 0) this.lose('SIN FALLOS', 'Has agotado los fallos'); else this.saveRun();
        }
        undo() {
            if (!this.past.length || this.undone >= this.lv.undos) return;
            const p = JSON.parse(this.past.pop()); this.color = p.color; delete p.color; Object.assign(this.st, p);
            this.undone++; this.sel = null; arcade.audio.play('flip'); this.render(); this.saveRun();
        }
        hint() {
            if (this.hinted >= this.lv.hints) return;
            const h = L.hint(this.st);
            if (!h) { this.toast(this.past.length && this.undone < this.lv.undos ? 'Por aquí no hay salida: prueba a deshacer' : 'Por aquí ya no hay salida', 2600); return; }
            this.hinted++; this.sel = null; this.render(); arcade.audio.play('orbCollect');
            const T = this.table, on = [];
            if (h.deck !== undefined) { on.push(this.$('.cx-deck')); const s = this.st.slots.find(x => x && x.g === h.deck); this.toast(s ? 'En el mazo hay una carta para una colección abierta' : 'La carta que más te conviene está en el mazo', 2800); }
            else { L.source(this.st, h.from).forEach(id => on.push(this.els[id])); on.push(T.querySelector(`.cx-spot[data-spot="${h.to.t}"][data-i="${h.to.i}"]`)); const c = h.to.t === 'col' ? this.st.cols[h.to.i].up : (this.st.slots[h.to.i] || { ids: [] }).ids; if (c.length) on.push(this.els[c[c.length - 1]]); }
            on.forEach(b => b.classList.add('tip')); this.later(() => on.forEach(b => b.classList.remove('tip')), 2800);
            this.saveRun();
        }
        checkStuck() {
            if (this.state !== 'playing' || !L.stuck(this.st)) return;
            if (this.past.length && this.undone < this.lv.undos) {
                this.overlay.hidden = false; arcade.audio.play('error');
                this.overlay.innerHTML = `<div class="ax-panel text-center cx-stuck"><h2 class="ax-big m-0">SIN ESPACIO</h2><p class="ax-sub">Los huecos están llenos y ninguna carta encaja, ni en la mesa ni en el mazo.</p>
                    <div class="ax-play-row"><button class="btn btn-primary btn-glow" data-do="back" type="button">↶ Deshacer (te quedan ${this.lv.undos - this.undone})</button><button class="btn btn-ghost" data-do="end" type="button">Terminar</button></div></div>`;
            } else this.lose('SIN ESPACIO', 'Ninguna carta encaja ya en la mesa');
        }
        onOverlayAction(d) { if (d === 'back') { this.overlay.hidden = true; this.undo(); } else if (d === 'end') { this.overlay.hidden = true; this.lose('SIN ESPACIO', 'Ninguna carta encaja ya en la mesa'); } }

        /** Colección completa: su nombre en grande y chispas de su color. */
        celebrate(g, spot) {
            const b = document.createElement('div'), { cw, ch } = this.geo; b.className = 'cx-boom'; b.style.cssText = `--gc:var(--c${this.color[g]});left:${spot[0] + cw / 2}px;top:${spot[1] + ch / 2}px`;
            b.innerHTML = Array.from({ length: 16 }, (_, i) => `<i style="--a:${i * 22.5}deg;--d:${(cw * (0.7 + (i % 3) * 0.28)).toFixed(0)}px"></i>`).join('');
            const t = document.createElement('div'); t.className = 'cx-done'; t.style.cssText = `--gc:var(--c${this.color[g]})`; t.innerHTML = `<small>Colección completa</small><b>${esc(this.st.groups[g].name)}</b>`;
            this.table.append(b, t); this.later(() => { b.remove(); t.remove(); }, 1700);
        }

        // ── Final ───────────────────────────────────────────
        /** Las 7 colecciones, para la ventana de resultado (al perder se descubren todas). */
        summary() { return `<div class="cx-sum">${this.st.groups.map((g, k) => `<span class="${this.st.done.includes(k) ? 'ok' : ''}" title="${esc(g.words.join(' · '))}">${esc(g.name)}</span>`).join('')}</div>`; }
        extra() { return { misses: this.misses, sets: this.st.done.length, moves: this.moves, undos: this.undone, hints: this.hinted, clean: !this.undone && !this.hinted }; }
        win() {
            const left = this.lv.lives - this.misses, score = Math.max(500, BASE[this.mode.id] + left * 200 + Math.max(0, 1200 - this.elapsed) + Math.max(0, 200 - this.moves) * 4 - this.hinted * 150 - this.undone * 100);
            this.finish({ won: true, score, emoji: '🧩', title: '¡TODO CONECTADO!', label: `${this.misses} fallo${this.misses === 1 ? '' : 's'}`, delay: 1500, html: this.summary(), extra: this.extra(),
                stats: [{ label: 'Puntos', value: formatNumber(score) }, { label: 'Tiempo', value: formatTime(this.elapsed) }, { label: 'Fallos', value: `${this.misses}/${this.lv.lives}` }, { label: 'Movimientos', value: String(this.moves) }],
                updateExtra: (x) => { x.sets = (x.sets || 0) + N; if (!this.misses) x.perfect = (x.perfect || 0) + 1; } });
        }
        lose(title, subtitle) {
            const n = this.st.done.length;
            this.finish({ won: false, score: n * 100, emoji: '💔', title: title || 'FIN DE LA PARTIDA', subtitle, delay: 900, html: this.summary(), extra: this.extra(),
                stats: [{ label: 'Colecciones', value: `${n}/${N}` }, { label: 'Tiempo', value: formatTime(this.elapsed) }, { label: 'Fallos', value: `${this.misses}/${this.lv.lives}` }],
                updateExtra: (x) => { x.sets = (x.sets || 0) + n; } });
        }
        onGiveUp() { this.lose('TE HAS RENDIDO'); }
        onDestroy() { document.removeEventListener('keydown', this.onKey); if (this.ro) this.ro.disconnect(); }
    }

    const plugin = definePlugin({ connections: (root) => new Connections(root) });
    return plugin;
})();
