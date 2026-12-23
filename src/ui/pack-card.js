/* ============================================================
   NEXUS ARCADE · ui/pack-card.js — Tarjeta de un paquete de la Tienda
   La pintan igual la web (Cosméticos → Tienda) y el panel (vista previa
   del editor): fondo degradado o foto, cuenta atrás hasta que se agota,
   sello del descuento y los cosméticos grandes con su tipo (sin nombre;
   los fondos de perfil, a lo ancho y enteros). También la tarjeta
   «sorpresa» de un paquete nuevo que aún no se ha revelado.
   Quien la usa pone la vista previa de cada cosmético, el dinero y el pie.
   ============================================================ */
import { Nexus } from '../core/namespace.js';
(function () {
    'use strict';

    const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
    const fmt = (n) => Number(n || 0).toLocaleString('es-ES');
    const pad = (n) => String(n).padStart(2, '0');
    const HEX = /^#[0-9a-fA-F]{6}$/;
    /** Tipo de cada cosmético en singular. */
    const KIND_ONE = { frame: 'Marco', title: 'Título', banner: 'Fondo de perfil', avatar: 'Icono de perfil',
        'pet-hat': 'Sombrero', 'pet-glasses': 'Accesorio', 'pet-scarf': 'Ropa', 'pet-dome': 'Cúpula' };

    /** Lo que falta para que se agote: { ms, text, urgent (menos de un día), over }. */
    function left(endsAt, now = Date.now()) {
        const ms = endsAt - now;
        if (!endsAt) return { ms: Infinity, text: '', urgent: false, over: false };
        if (ms <= 0) return { ms: 0, text: 'Agotado', urgent: true, over: true };
        const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1e3);
        const text = d >= 7 ? `${d} días` : d >= 1 ? `${d} d ${h} h` : `${pad(h)}:${pad(m)}:${pad(s)}`;
        return { ms, text, urgent: ms < 864e5, over: false };
    }
    const CLOCK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/></svg>';
    /** Cuenta atrás (se actualiza con tick()). */
    function timer(p, now) {
        if (!p.endsAt) return '';
        const l = left(p.endsAt, now);
        return `<span class="rw-pack-timer${l.urgent ? ' urgent' : ''}" data-pack-ends="${+p.endsAt}" title="Se agota el ${esc(new Date(p.endsAt).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' }))}">${CLOCK}<span>${l.over ? '<b>Agotado</b>' : `Se agota en <b>${l.text}</b>`}</span></span>`;
    }
    /** Variables del fondo: los dos colores y, si tiene, la foto. */
    function style(p, img) {
        const c = (Array.isArray(p.colors) ? p.colors : []).filter((x) => HEX.test(x));
        const css = `--pk1:${c[0] || '#7B4DFF'};--pk2:${c[1] || c[0] || '#3DE0F5'}` + (img && /^[^"'()\\\s<>]+$/.test(img) ? `;--pk-img:url("${img}")` : '');
        return esc(css);
    }
    const bgLayers = '<span class="rw-pack-bg" aria-hidden="true"></span><span class="rw-pack-shine" aria-hidden="true"></span>';

    /** Precio: lo de antes tachado, lo que se paga y lo que se ahorra. orig: suma sin descuento de lo que se paga. */
    function price(p, money, orig) {
        const save = Math.max(0, orig - p.pay);
        return `<div class="rw-pack-price"><s>${fmt(orig)}</s><strong>${money(p.pay)}</strong>${save ? `<em>Ahorras ${fmt(save)}</em>` : ''}</div>`;
    }

    /**
     * Tarjeta de un paquete.
     * p: { id, name, colors, imgUrl, list: [cosméticos en orden], off, endsAt, done }
     * o: { preview(it) → html, owned(id) → bool, foot: html, now, cls, attrs, money }
     */
    function card(p, o = {}) {
        const owned = o.owned || (() => false), img = p.imgUrl || '';
        const tiles = p.list.map((it, i) => {
            const own = owned(it.id), wide = it.kind === 'banner' ? ' wide' : '';
            return `<li class="rw-pack-tile k-${esc(it.kind)}${wide}${own ? ' owned' : ''}" style="--i:${i}">
                <span class="rw-pack-art">${o.preview ? o.preview(it) : ''}</span>
                <span class="rw-pack-kind">${esc(KIND_ONE[it.kind] || it.kind)}</span>
                ${own ? '<span class="rw-pack-own">✓ Tuyo</span>' : ''}</li>`;
        }).join('');
        return `<article class="rw-pack${img ? ' has-img' : ''}${p.done ? ' done' : ''}${o.cls ? ' ' + o.cls : ''}" style="${style(p, img)}" data-pack-card="${esc(p.id)}"${o.attrs || ''}>
            ${bgLayers}
            <span class="rw-pack-off" aria-label="${+p.off} % de descuento"><span>−${+p.off}<small>%</small></span></span>
            <header class="rw-pack-head">${timer(p, o.now)}<h4 class="rw-pack-name">${esc(p.name)}</h4></header>
            <ul class="rw-pack-items">${tiles}</ul>
            ${o.foot ? `<footer class="rw-pack-foot">${o.foot}</footer>` : ''}
        </article>`;
    }

    // Caja de regalo de la tarjeta sorpresa (la tapa salta al revelarla)
    let gseq = 0;
    function gift() {
        const i = 'pkg' + (++gseq);
        const star = (x, y, r) => `<path class="gift-star" d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}z"/>`;
        return `<svg class="rw-pack-giftsvg" viewBox="0 0 140 140" aria-hidden="true">
            <defs>
                <linearGradient id="${i}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d9d3ff"/></linearGradient>
                <linearGradient id="${i}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#1b1640" stop-opacity=".16"/></linearGradient>
                <linearGradient id="${i}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF3B0"/><stop offset=".5" stop-color="#FFD43B"/><stop offset="1" stop-color="#E89B00"/></linearGradient>
            </defs>
            <ellipse cx="70" cy="128" rx="44" ry="6" fill="#0b0b2a" opacity=".35"/>
            <g class="gift-box">
                <rect x="28" y="66" width="84" height="58" rx="10" fill="url(#${i}b)"/>
                <rect x="70" y="66" width="42" height="58" rx="10" fill="url(#${i}s)"/>
                <rect x="62" y="66" width="16" height="58" fill="url(#${i}r)"/>
                <text x="45" y="108" text-anchor="middle" font-family="Outfit, system-ui, sans-serif" font-size="28" font-weight="900" style="fill:var(--pk1)">?</text>
                <text x="95" y="108" text-anchor="middle" font-family="Outfit, system-ui, sans-serif" font-size="28" font-weight="900" style="fill:var(--pk2)">?</text>
            </g>
            <g class="gift-lid">
                <rect x="20" y="50" width="100" height="22" rx="8" fill="url(#${i}b)"/>
                <rect x="20" y="66" width="100" height="6" rx="3" fill="#1b1640" opacity=".12"/>
                <rect x="61" y="50" width="18" height="22" fill="url(#${i}r)"/>
                <path d="M70 50C58 30 34 30 38 44c2 7 18 8 32 6z" fill="url(#${i}r)"/>
                <path d="M70 50c12-20 36-20 32-6-2 7-18 8-32 6z" fill="url(#${i}r)"/>
                <path d="M70 50C61 38 47 37 47 43c0 4 12 6 23 7zM70 50c9-12 23-13 23-7 0 4-12 6-23 7z" fill="#B87400" opacity=".35"/>
                <circle cx="70" cy="49" r="7" fill="#FFD43B" stroke="#E89B00" stroke-width="2"/>
            </g>
            <g fill="#FFF6C2">${star(18, 34, 7)}${star(122, 26, 9)}${star(126, 84, 5)}${star(12, 96, 5)}</g>
        </svg>`;
    }

    /**
     * Tarjeta sorpresa (paquete nuevo sin revelar): no enseña ni el nombre ni lo que trae.
     * o: { button: html, reward: html (lo que se gana), now, cls, attrs }
     */
    function secret(p, o = {}) {
        const img = p.imgUrl || '';
        return `<article class="rw-pack rw-pack-secret${img ? ' has-img' : ''}${o.cls ? ' ' + o.cls : ''}" style="${style(p, img)}" data-pack-card="${esc(p.id)}" data-pack-secret${o.attrs || ''}>
            ${bgLayers}<span class="rw-pack-rays" aria-hidden="true"></span>
            <span class="rw-pack-new">✦ Nuevo</span>
            <header class="rw-pack-head">${timer(p, o.now)}</header>
            <div class="rw-pack-mystery">
                <span class="rw-pack-gift">${gift()}</span>
                <h4 class="rw-pack-name">¡Paquete sorpresa!</h4>
                <p>Descubre qué trae y llévate ${o.reward || '25 Rombos'}</p>
                ${o.button || ''}
            </div>
        </article>`;
    }

    /** Actualiza las cuentas atrás de root. Devuelve true si alguna acaba de llegar a cero (hay que repintar). */
    function tick(root, now = Date.now()) {
        let over = false;
        for (const el of root.querySelectorAll('[data-pack-ends]')) {
            const l = left(+el.dataset.packEnds, now), b = el.querySelector('b');
            if (l.over) over = true;
            if (b && b.textContent !== l.text) b.textContent = l.text;
            el.classList.toggle('urgent', l.urgent);
        }
        return over;
    }

    Nexus.ui.packCard = { card, secret, price, timer, left, tick, KIND_ONE };
})();
