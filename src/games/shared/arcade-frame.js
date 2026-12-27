/* ============================================================
   NEXUS ARCADE · games/shared/arcade-frame.js
   Marco de Pacman y Snake: reparte la pantalla entre el tablero y las
   tarjetas para que TODO quede a la vista, sin desplazar, a cualquier
   tamaño. Estilos: assets/css/games/arcade-full.css (clase .af).
     · af-two   → una columna a cada lado del tablero.
     · af-one   → una sola columna con todos los datos.
     · af-stack → (pantalla completa) datos debajo del tablero.
   Se prueba cada reparto —y, si el juego lo admite, el tablero girado—
   y gana el que lo deja más grande. Si a las tarjetas les falta sitio
   se aplican `steps` uno a uno: primero se va lo decorativo.
   ============================================================ */
import { arcade } from '../sdk.js';

/** Barra superior de la pantalla completa. stats: [{ id, label }] */
export const frameTop = (stats) => `<div class="af-top">
    <button type="button" class="af-ic" data-nav-open data-af="nav" aria-label="Navegación" title="Navegación">☰</button>
    ${stats.map((s, i) => `<div class="af-stat${i ? '' : ' af-main'}"><small>${s.label}</small><b data-pill="${s.id}">0</b></div>`).join('')}
    <button type="button" class="af-ic" data-af="settings" aria-label="Ajustes" title="Ajustes">⚙️</button>
    <button type="button" class="af-ic af-ic-main" data-af="pause" aria-label="Pausa" title="Pausa">⏸️</button>
</div>`;
/** Accesos del menú y de la pausa. */
export const frameNav = `<div class="ax-play-row af-nav"><button class="btn btn-ghost" type="button" data-nav-open data-af="nav">☰ Navegación</button><a class="btn btn-ghost" href="#/library">🗂️ Biblioteca</a><button class="btn btn-ghost" type="button" data-af="settings">⚙️ Ajustes</button></div>`;

/**
 * @param {HTMLElement} el raíz .af del juego
 * @param {{ ratio: () => number, rotate?: (on: boolean) => void, steps: [string, string][], dpad: string, low?: (W: number, H: number) => number, game: object }} o
 *   ratio: ancho/alto del tablero sin girar · rotate: avisa si conviene girarlo · low: alto mínimo para las tarjetas bajo el tablero
 */
export function arcadeFrame(el, o) {
    const $ = (s) => el.querySelector(s), grid = $('.af-grid'), wrap = $('.ax-stage-wrap'), left = $('.af-left'), right = $('.af-right');
    let rot = null;
    const visible = (n) => n.offsetWidth > 0 && n.offsetHeight > 0;

    function fit() {
        for (const [q, c] of o.steps) el.querySelectorAll(q).forEach(n => n.classList.remove(c));
        const limit = grid.getBoundingClientRect().bottom - parseFloat(getComputedStyle(grid).paddingBottom) + 1;
        const over = (side) => [...side.children].some(n => visible(n) && n.getBoundingClientRect().bottom > limit);
        const two = el.classList.contains('af-two');
        for (const [q, c] of o.steps) {
            const l = over(left), r = over(right);
            if (!l && !r) break;
            el.querySelectorAll(q).forEach(n => { if (!two || (l && left.contains(n)) || (r && right.contains(n))) n.classList.add(c); });
        }
    }

    function update() {
        if (!el.isConnected || !grid.clientWidth) return;
        const cs = getComputedStyle(grid), full = getComputedStyle(el).position === 'fixed';
        const W = grid.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), H = grid.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        const gap = parseFloat(cs.columnGap) || 0, short = H < 480, bar = 50;
        const col1 = full ? (short ? 180 : 230) : 300, col2 = full ? (short ? 148 : 220) : 280;
        let best = null;
        for (const r of (o.rotate && full ? [false, true] : [false])) {
            const ar = r ? 1 / o.ratio() : o.ratio();
            const put = (kind, w, h, bonus) => { h = Math.min(h, w / ar); if (h > 0 && (!best || h * h * ar * bonus > best.score)) best = { kind, r, w: Math.floor(h * ar), h: Math.floor(h), score: h * h * ar * bonus }; };
            put('two', W - 2 * gap - 2 * col2, H, 1.06);
            put('one', W - gap - col1, H, 1);
            if (full) put('stack', W, H - bar - 2 * gap - (o.low ? o.low(W, H) : 110) - (el.classList.contains('ax-dpad-on') ? (H < 700 ? 104 : 130) : 0), 1.02);
        }
        if (!best) return;
        if (best.r !== rot) { rot = best.r; if (o.rotate) o.rotate(rot); }
        for (const k of ['one', 'two', 'stack']) el.classList.toggle('af-' + k, k === best.kind);
        el.classList.toggle('af-full', full);
        wrap.style.width = best.w + 'px'; wrap.style.height = best.h + 'px';
        fit();
    }

    const dpad = () => { el.classList.toggle('ax-dpad-on', !!arcade.settings.get(o.dpad)); update(); };
    const off = arcade.on('settings:change', (e) => { if (!e || e.key === o.dpad || e.key === '*') dpad(); });
    // Pausa, ajustes y navegación: la partida se pausa antes de abrir nada
    const onClick = (e) => {
        const b = e.target.closest('[data-af]'); if (!b) return;
        if (b.dataset.af === 'pause' && o.game.state === 'paused') { o.game.resume(); return; }
        o.game.pause();
        if (b.dataset.af === 'settings') { const g = $('.game-settings-btn'); if (g) g.click(); }
    };
    el.addEventListener('click', onClick);
    const ro = window.ResizeObserver ? new ResizeObserver(() => update()) : null;
    if (ro) ro.observe(el);
    // Si una tarjeta cambia de tamaño (efectos activos, otro modo…), se vuelve a repartir el sitio
    const cards = window.ResizeObserver ? new ResizeObserver(() => fit()) : null;
    if (cards) [...left.children, ...right.children].forEach(n => cards.observe(n));
    dpad();
    return { update, fit, destroy() { if (ro) { ro.disconnect(); cards.disconnect(); } if (off) off(); el.removeEventListener('click', onClick); } };
}
