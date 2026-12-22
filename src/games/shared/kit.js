/* ============================================================
   NEXUS ARCADE · games/shared/kit.js
   Utilidades comunes de los juegos de canvas (Tetris, Pac-Man,
   Snake): lienzo ajustado al contenedor con nitidez en pantallas
   HiDPI, bucle de animación, gestos táctiles, botones táctiles y
   pequeños generadores de HTML (cabecera, tarjetas de modo…).
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
import { arcade } from '../sdk.js';
(function () {
    'use strict';

    const { esc } = Nexus.util;

    const Kit = {
        /**
         * Cabecera estándar de juego (volver + título + píldoras de estadísticas).
         * hero: { sub, badge } → cabecera grande de la identidad Nexus (icono en loseta, subtítulo, etiqueta de
         * categoría y estadísticas como tarjetas con su nombre). Sólo cambia el aspecto: mismos data-pill.
         */
        header({ emoji, title, pills, hero }) {
            // Todas las cabeceras con la identidad: colección como etiqueta y el lema del juego debajo del título
            if (!hero) { const g = Kit.gameByTitle(title); if (g) hero = { badge: Kit.collectionOf(g), sub: g.tagline || '' }; }
            if (hero) return Kit.heroHeader({ emoji, title, sub: hero.sub, badge: hero.badge, stats:
                pills.map(p => `<div class="pill"${p.title ? ` title="${esc(p.title)}"` : ''}><span class="pill-ico" aria-hidden="true">${p.icon}</span><span class="pill-text"><small class="pill-label">${esc(p.title || '')}</small><span class="pill-value" data-pill="${esc(p.id)}">${esc(p.init || '0')}</span></span></div>`).join('') });
            return `
                <header class="game-header">
                    <a class="btn-back d-flex align-items-center gap-2 fw-bold" href="#/library"><span class="back-arrow lh-1">←</span><span>Biblioteca</span></a>
                    <div class="game-title align-items-center gap-2"><span>${esc(emoji)}</span> ${esc(title)}</div>
                    <div class="game-header-stats">
                        ${pills.map(p => `<div class="pill"${p.title ? ` title="${esc(p.title)}"` : ''}><span aria-hidden="true">${p.icon}</span><span class="pill-value" data-pill="${esc(p.id)}">${esc(p.init || '0')}</span></div>`).join('')}
                    </div>
                </header>`;
        },

        /** Cabecera grande (identidad Nexus). stats: HTML de las estadísticas (con sus ids de siempre). */
        heroHeader({ emoji, title, sub, badge, stats }) {
            // La ficha del juego con el mismo degradado que en Inicio y en la Biblioteca
            const g = Kit.gameByTitle(title), C = Nexus.games.collections;
            const tc = g && C && C.tileColors ? C.tileColors(g) : null;
            return `
                <header class="game-header gh-hero">
                    <a class="btn-back d-flex align-items-center gap-2 fw-bold" href="#/library" title="Volver a la biblioteca"><span class="back-arrow lh-1" aria-hidden="true">←</span><span class="gh-sr overflow-hidden text-nowrap">Biblioteca</span></a>
                    <div class="gh-tile" aria-hidden="true"${tc ? ` style="--ta:${esc(tc[0])};--tb:${esc(tc[1])}"` : ''}>${esc(emoji)}</div>
                    <div class="gh-text">
                        <div class="gh-line">${badge ? `<span class="gh-badge">${esc(badge)}</span>` : ''}</div>
                        <div class="game-title align-items-center gap-2">${esc(title)}</div>
                        ${sub ? `<p class="gh-sub m-0 text-body-secondary text-nowrap overflow-hidden">${esc(sub)}</p>` : ''}
                    </div>
                    <div class="game-header-stats">${stats || ''}</div>
                </header>`;
        },

        /** El juego del registro con ese nombre (para la cabecera). */
        gameByTitle(title) {
            const R = Nexus.games.registry; if (!R || !title) return null;
            const all = R.available ? R.available() : [];
            const n = String(title).trim().toLowerCase();
            return all.find(g => String(g.name).toLowerCase() === n) || null;
        },
        /** Nombre corto de la colección del juego para la etiqueta amarilla. */
        collectionOf(g) {
            const C = Nexus.games.collections, c = C && C.of ? C.of(g.id) : null;
            const SHORT = { clasicos: 'Clásico', cartas: 'Cartas', mentales: 'Reto mental', estrategia: 'Estrategia', deportes: 'Deporte' };
            return c ? (SHORT[c.id] || c.name) : '';
        },

        /** Nexito decorativo (con lo que lleve puesto) y, si se quiere, un bocadillo. */
        mascot(text, mood = 'content') {
            const svg = Nexus.ui.nexito ? Nexus.ui.nexito.mini({ mood }) : (Nexus.ui.art ? Nexus.ui.art.nexito({ mood }) : '');
            return `<div class="nx-mascot justify-content-center" aria-hidden="true">${svg}${text ? `<span class="nx-bubble">${esc(text)}</span>` : ''}</div>`;
        },

        /** Tarjetas de selección de modo. */
        modeCards(modes, selected) {
            return `<div class="ax-modes text-start" role="radiogroup" aria-label="Modo de juego">${modes.map(m => `
                <button type="button" class="ax-mode text-start${m.id === selected ? ' on' : ''}" role="radio" aria-checked="${m.id === selected}" data-mode="${esc(m.id)}">
                    <span class="ax-mode-emoji lh-1">${esc(m.emoji || '🎮')}</span>
                    <span class="ax-mode-text"><strong>${esc(m.label)}</strong><small>${esc(m.desc || '')}</small></span>
                </button>`).join('')}</div>`;
        },

        /**
         * Lienzo con resolución lógica fija (lw × lh) que se escala al contenedor.
         * Devuelve { ctx, resize(), destroy() }. Dibuja siempre en unidades lógicas.
         */
        canvas(canvas, wrap, stage, lw, lh, onResize) {
            const ctx = canvas.getContext('2d');
            const api = {
                ctx, lw, lh, scale: 1,
                resize() {
                    // Se descuenta el relleno del contenedor (deja sitio a columnas laterales, p. ej. la reserva del Tetris en móvil)
                    const cs = getComputedStyle(wrap), px = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0), py = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
                    const availW = Math.max(120, wrap.clientWidth - px - 8), availH = Math.max(120, wrap.clientHeight - py - 8);
                    // api.lw/lh se pueden cambiar en caliente (p. ej. Pong gira la pista en móvil vertical)
                    const k = Math.min(availW / api.lw, availH / api.lh);
                    const cw = Math.floor(api.lw * k), ch = Math.floor(api.lh * k);
                    stage.style.width = cw + 'px';
                    stage.style.height = ch + 'px';
                    const dpr = Math.min(window.devicePixelRatio || 1, 2);
                    canvas.width = Math.floor(cw * dpr);
                    canvas.height = Math.floor(ch * dpr);
                    api.scale = (cw * dpr) / api.lw;
                    ctx.setTransform(api.scale, 0, 0, api.scale, 0, 0);
                    ctx.imageSmoothingEnabled = true;
                    if (onResize) onResize(api);
                },
                destroy() {
                    if (ro) ro.disconnect();
                    window.removeEventListener('resize', debounced);
                    if (unsub) unsub();
                }
            };
            const debounced = Nexus.util.debounce(() => api.resize(), 40);
            let ro = null;
            if (window.ResizeObserver) { ro = new ResizeObserver(debounced); ro.observe(wrap); }
            window.addEventListener('resize', debounced);
            const unsub = arcade.on('layout:change', debounced);
            api.resize();
            return api;
        },

        /* ── Guardado de partida en curso ───────────────────────
           Serializa el estado "de datos" de la instancia (primitivos, arrays,
           objetos planos y Sets) y lo guarda por usuario y juego. Al montar,
           si hay partida guardada se restaura en pausa. */
        autosave(game, { id, exclude = [], restore, every = 3000 }) {
            const store = arcade.local;
            const SKIP = new Set(['root', 'destroyed', 'timers', 'loop', 'fit', 'ctx', 'canvas', 'stage', 'overlay', 'resultModal',
                'particles', 'floaters', 'shake', 't', 'run', 'keys', 'toastT', ...exclude]);
            const pack = (v, depth = 0) => {
                if (depth > 8) return undefined;
                if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
                if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
                if (Array.isArray(v)) return v.map(x => { const r = pack(x, depth + 1); return r === undefined ? null : r; });
                if (v instanceof Set) return { __set: Array.from(v).map(x => pack(x, depth + 1)) };
                if (v && Object.getPrototypeOf(v) === Object.prototype) {
                    const o = {};
                    for (const k of Object.keys(v)) { const r = pack(v[k], depth + 1); if (r !== undefined) o[k] = r; }
                    return o;
                }
                return undefined;
            };
            const unpack = (v) => {
                if (Array.isArray(v)) return v.map(unpack);
                if (v && typeof v === 'object') {
                    if (v.__set) return new Set(v.__set.map(unpack));
                    const o = {}; for (const k of Object.keys(v)) o[k] = unpack(v[k]); return o;
                }
                return v;
            };
            const key = () => { const u = arcade.player(); return u ? `run:${u.id}:${id}` : null; };
            const api = {
                /** Guarda si la partida está en juego/pausa; la borra si ha terminado o se está en el menú. */
                save() {
                    const k = key(); if (!k || game.destroyed) return;
                    if (game.state === 'over' || game.state === 'menu') { store.remove(k); return; }
                    if (game.state !== 'playing' && game.state !== 'paused') return;   // estados transitorios: conserva el último guardado
                    const snap = {};
                    for (const name of Object.keys(game)) {
                        if (SKIP.has(name) || name[0] === '_' || typeof game[name] === 'function') continue;
                        const v = pack(game[name]); if (v !== undefined) snap[name] = v;
                    }
                    snap.state = 'paused';
                    store.set(k, { v: 1, at: Date.now(), mode: game.mode && game.mode.id, snap });
                },
                clear() { const k = key(); if (k) store.remove(k); },
                /** Devuelve la partida guardada (o null). */
                load() {
                    const k = key(); if (!k) return null;
                    const r = store.get(k);
                    if (!r || r.v !== 1 || !r.snap) return null;
                    if (Date.now() - r.at > 7 * 864e5) { store.remove(k); return null; }
                    return { mode: r.mode, snap: unpack(r.snap) };
                },
                apply(snap) { for (const k of Object.keys(snap)) game[k] = snap[k]; },
                stop() { api.save(); clearInterval(timer); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pagehide', onHide); }
            };
            const onVis = () => { if (document.hidden) api.save(); };
            const onHide = () => api.save();
            const timer = setInterval(() => api.save(), every);
            document.addEventListener('visibilitychange', onVis);
            window.addEventListener('pagehide', onHide);
            return api;
        },

        /** Bucle de animación con paso máximo; se detiene solo si la pestaña se oculta (llama a onHide). */
        loop(update, draw, onHide) {
            let raf = 0, last = 0, running = false;
            const frame = (t) => {
                if (!running) return;
                const dt = Math.min(0.05, (t - last) / 1000 || 0);
                last = t;
                update(dt);
                draw(dt);
                raf = requestAnimationFrame(frame);
            };
            const vis = () => { if (document.hidden && onHide) onHide(); };
            document.addEventListener('visibilitychange', vis);
            return {
                start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); },
                stop() { running = false; cancelAnimationFrame(raf); },
                destroy() { running = false; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); },
                get running() { return running; }
            };
        },

        /** Gesto de deslizar → callback('up'|'down'|'left'|'right'). Un toque corto → callback('tap'). */
        /**
         * Gestos de deslizamiento. cb(dir) con 'up' | 'down' | 'left' | 'right' | 'tap'.
         * opts: número (umbral en px, por compatibilidad) u objeto { threshold = 22, chain = true }.
         * chain: true  → encadena giros dentro del mismo gesto (Snake, Pac-Man)
         * chain: false → un gesto = un movimiento (2048: un deslizamiento largo ya no hace 2–3 jugadas)
         */
        swipe(el, cb, opts) {
            const o = typeof opts === 'number' ? { threshold: opts } : (opts || {});
            const threshold = o.threshold || 22, chain = o.chain !== false;
            let sx = 0, sy = 0, active = false, fired = false;
            const start = (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; active = true; fired = false; };
            const move = (e) => {
                if (!active) return;
                if (fired && !chain) { e.preventDefault(); return; }
                const t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
                if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
                fired = true;
                cb(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
                sx = t.clientX; sy = t.clientY;     // con chain: permite encadenar giros en un mismo gesto
                e.preventDefault();
            };
            const end = () => { if (active && !fired) cb('tap'); active = false; };
            el.addEventListener('touchstart', start, { passive: true });
            el.addEventListener('touchmove', move, { passive: false });
            el.addEventListener('touchend', end, { passive: true });
            el.addEventListener('touchcancel', () => { active = false; }, { passive: true });
        },

        /** Controles táctiles flotantes sobre el tablero (Pac-Man, Snake). Por defecto «solo deslizar»: la cruceta se oculta
         *  y los botones de poder quedan pequeños en una esquina del tablero; con el ajuste `<juego>.dpad` la cruceta aparece
         *  semitransparente sobre el tablero. Devuelve una función para desuscribirse. */
        touchLayout(gameRoot, touchEl, wrapEl, settingKey) {
            if (!touchEl || !wrapEl) return () => {};
            wrapEl.appendChild(touchEl);            // los eventos ya están enlazados al propio elemento
            touchEl.classList.add('ax-float');
            const apply = () => gameRoot.classList.toggle('ax-dpad-on', !!arcade.settings.get(settingKey));
            apply();
            return arcade.on('settings:change', (e) => { if (!e || e.key === settingKey || e.key === '*') apply(); });
        },

        /** Botones táctiles `[data-act]`: onDown(act) al pulsar y onUp(act) al soltar. */
        touchButtons(root, onDown, onUp) {
            const held = new Set();
            const down = (e) => {
                const b = e.target.closest('[data-act]');
                if (!b || !root.contains(b)) return;
                e.preventDefault();
                held.add(b.dataset.act);
                b.classList.add('down');
                if (b.setPointerCapture) { try { b.setPointerCapture(e.pointerId); } catch (_) { /* noop */ } }
                onDown(b.dataset.act);
            };
            const up = (e) => {
                const b = e.target.closest('[data-act]');
                if (!b) return;
                b.classList.remove('down');
                if (held.delete(b.dataset.act) && onUp) onUp(b.dataset.act);
            };
            root.addEventListener('pointerdown', down);
            root.addEventListener('pointerup', up);
            root.addEventListener('pointercancel', up);
            root.addEventListener('contextmenu', (e) => e.preventDefault());
        },

        /** Desplaza un número hacia su objetivo (animación de contadores). */
        approach(cur, target, k) { return cur + (target - cur) * Math.min(1, k); },

        rgba(hex, a) {
            const n = parseInt(hex.slice(1), 16);
            return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
        },

        mix(hexA, hexB, t) {
            const a = parseInt(hexA.slice(1), 16), b = parseInt(hexB.slice(1), 16);
            const ch = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
            return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
        },

        roundRect(ctx, x, y, w, h, r) {
            r = Math.min(r, w / 2, h / 2);
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.arcTo(x + w, y, x + w, y + h, r);
            ctx.arcTo(x + w, y + h, x, y + h, r);
            ctx.arcTo(x, y + h, x, y, r);
            ctx.arcTo(x, y, x + w, y, r);
            ctx.closePath();
        }
    };

    Nexus.games.kit = Kit;
})();

export const kit = Nexus.games.kit;
