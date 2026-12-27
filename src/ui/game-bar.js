/* ============================================================
   NEXUS ARCADE · ui/game-bar.js — La partida en la barra superior
   Los juegos no tienen cabecera propia: su nombre, sus cifras (turno,
   puntos, tiempo…) y su ⚙️ salen en la barra superior común.
   El juego sigue escribiendo en su bloque .game-header (oculto, ver
   games/shared/kit.js) y aquí se refleja cada cambio.
   ============================================================ */
import { Nexus } from '../core/namespace.js';
import { navIcon } from './nav-icons.js';
(function () {
    'use strict';
    const { esc, $ } = Nexus.util;
    let obs = null, raf = 0;

    function detach() {
        if (obs) obs.disconnect();
        obs = null; cancelAnimationFrame(raf);
        const bar = $('#topbar-game'); if (bar) { bar.hidden = true; bar.innerHTML = ''; }
    }

    /** Copia de una cifra sin ids ni marcas propias (el original sigue siendo el del juego). */
    function copyOf(n) {
        const c = n.cloneNode(true);
        [c, ...c.querySelectorAll('*')].forEach(e => { ['id', 'data-pill', 'data-el', 'data-top'].forEach(a => e.removeAttribute(a)); });
        c.classList.add('tg-pill'); c.classList.remove('pill');
        return c.outerHTML;
    }

    /** Refleja en la barra la partida montada en `root`. */
    function attach(root, id) {
        detach();
        const bar = $('#topbar-game'), g = Nexus.games.registry.get(id), head = root.querySelector('.game-header');
        if (!bar || !g) return;
        const [a, b] = Nexus.games.collections.tileColors(g), stats = head && head.querySelector('.game-header-stats'), gear = head && head.querySelector('.game-settings-btn');
        bar.innerHTML = `<span class="tg-tile" aria-hidden="true" style="--ta:${esc(a)};--tb:${esc(b)}">${navIcon(id)}</span><b class="tg-name">${esc(g.name)}</b>
            <div class="tg-stats"></div>${gear ? '<button type="button" class="game-settings-btn" title="Ajustes del juego" aria-label="Ajustes del juego">⚙️</button>' : ''}`;
        bar.hidden = false;
        if (gear) bar.querySelector('.game-settings-btn').addEventListener('click', (e) => { e.currentTarget.blur(); gear.click(); });
        if (!stats || head.classList.contains('gh-inline')) return;

        const box = bar.querySelector('.tg-stats'), seen = [];
        const src = () => [...stats.children].filter(n => n !== gear && !n.hidden);
        const paint = () => {
            raf = 0;
            const list = src().map(copyOf);
            while (box.children.length > list.length) { box.lastChild.remove(); seen.pop(); }
            list.forEach((h, i) => {
                if (seen[i] === h) return;
                seen[i] = h;
                const t = document.createElement('template'); t.innerHTML = h;
                if (box.children[i]) box.children[i].replaceWith(t.content); else box.appendChild(t.content);
            });
        };
        box.addEventListener('click', (e) => { const p = e.target.closest('button.tg-pill'); if (p) src()[[...box.children].indexOf(p)].click(); });
        obs = new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(paint); });
        obs.observe(stats, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'title', 'style', 'aria-pressed'] });
        paint();
    }

    Nexus.ui.gameBar = { attach, detach };
})();
