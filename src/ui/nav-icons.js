/* ============================================================
   NEXUS ARCADE · ui/nav-icons.js
   Iconos de la barra lateral: secciones, categorías y juegos.
   Un solo estilo: silueta sólida de un color, sobre 24 × 24, con 2 de
   margen. Los detalles son huecos (nunca líneas encima de otras), así
   que se leen igual a 18 px. Cada icono es { d, h, t } o una lista de
   capas: d = silueta · h = huecos que se le recortan · t = lo que va
   dentro de un hueco.
   Los usan la barra (navIcon) y, a través de ui/icons.js, el resto de
   la web: fichas de juego, categorías, menús, rankings, logros…
   ============================================================ */
const c = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const e = (x, y, a, b) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}"/>`;
const r = (x, y, w, h, q = 1.4, rot = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}"${rot ? ` transform="rotate(${rot})"` : ''}/>`;
const p = (d) => `<path d="${d}"/>`;
/** Forma con las esquinas redondeadas. */
const soft = (d, w = 1.6) => `<path d="${d}" stroke="currentColor" stroke-width="${w}" stroke-linejoin="round"/>`;
/** Trazo grueso que forma parte de la silueta. */
const bar = (d, w) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** Hueco en forma de línea. */
const cut = (d, w = 1.5, cap = 'round') => `<path d="${d}" fill="none" stroke="#000" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
const n = (v) => Math.round(v * 100) / 100;
const pol = (x, y, rad, k, from = -90) => Array.from({ length: k }, (_, i) => { const a = (from + i * 360 / k) * Math.PI / 180, R = Array.isArray(rad) ? rad[i % rad.length] : rad; return [n(x + R * Math.cos(a)), n(y + R * Math.sin(a))]; });
const poly = (pts) => 'M' + pts.map(q => q.join(' ')).join('L') + 'z';
const star = (x, y, R) => poly(pol(x, y, [R, R * 0.45], 10));
const spin = (s, k) => Array.from({ length: k }, (_, i) => `<g transform="rotate(${n(i * 360 / k)} 12 12)">${s}</g>`).join('');
const CARD = r(3, 3, 18, 18, 4.4);          // ficha cuadrada
const BALL = c(12, 12, 9.3);

export const NAV_ICONS = {
    // ── Secciones ──
    home: { d: p('M10.6 3.2a2.2 2.2 0 0 1 2.8 0l6.7 5.5a2.6 2.6 0 0 1 .9 2V18.4a2.8 2.8 0 0 1-2.8 2.8H5.8A2.8 2.8 0 0 1 3 18.4v-7.7a2.6 2.6 0 0 1 .9-2z'), h: r(9.4, 13.6, 5.2, 9, 1.7) },
    library: { d: r(3, 3, 8, 8, 2.4) + r(13, 3, 8, 8, 2.4) + r(3, 13, 8, 8, 2.4) + r(13, 13, 8, 8, 2.4) },
    achievements: { d: c(12, 9, 6.8) + soft('M7.6 14.4 6.3 20.8 12 18.4l5.7 2.4-1.3-6.4z', 1.2), h: `<circle cx="12" cy="9" r="7.55" fill="none" stroke="#000" stroke-width="1.5"/>` + p(star(12, 9.2, 3.9)) },
    // Nexito: cuerpo redondo, manoplas, pies y su cara
    pet: { d: c(12, 10.3, 8.3) + bar('M4.6 12.6 3.1 14.1M19.4 12.6l1.5 1.5', 3.4) + e(8.1, 20, 2.7, 1.8) + e(15.9, 20, 2.7, 1.8),
        h: e(8.6, 8.9, 2.3, 2.5) + e(15.4, 8.9, 2.3, 2.5) + p('M10 12.8h4a2 2 0 0 1-4 0z'), t: c(9.1, 9.2, 1.15) + c(14.9, 9.2, 1.15) },
    cosmetics: { d: soft('M7.4 4.4h9.2L20.6 9.6 12 20 3.4 9.6z', 2), h: cut('M1.5 9.7h21', 1.4) + cut('M8.7 9.7 12 20.5l3.3-10.8', 1.4) },
    rankings: { d: r(9, 3.6, 6, 17.2, 1.6) + r(2.4, 10, 5.2, 10.8, 1.6) + r(16.4, 13.2, 5.2, 7.6, 1.6) },
    profile: { d: c(12, 7.6, 4.6) + p('M12 13.8c4.9 0 8.4 2.3 8.4 5.5 0 1.2-.9 2-2.1 2H5.7c-1.2 0-2.1-.8-2.1-2 0-3.2 3.5-5.5 8.4-5.5z') },
    settings: { d: c(12, 12, 7.2) + [0, 45, 90, 135].map(a => r(10.1, 2.4, 3.8, 19.2, 1.4, a + ' 12 12')).join(''), h: c(12, 12, 3.2) },
    favs: { d: soft(star(12, 12.6, 8.6), 2) },
    // ── Categorías ──
    clasicos: { d: p('M7.6 6h8.8a5.4 5.4 0 0 1 5.3 4.6l.8 5a3 3 0 0 1-5.3 2.4l-1.5-1.9H8.3L6.8 18a3 3 0 0 1-5.3-2.4l.8-5A5.4 5.4 0 0 1 7.6 6z'), h: cut('M8 8.9v4.4M5.8 11.1h4.4', 1.6) + c(15.1, 12.4, 1.2) + c(17.7, 9.9, 1.2) },
    cartas: [{ d: r(4, 4.2, 10.6, 15.2, 2.3, '-14 9 12'), h: r(8.3, 3.2, 13, 18, 3.4, '7 15 12') }, { d: r(9.7, 4.6, 10.4, 15.2, 2.3, '7 15 12'), h: p('M14.9 15.6c-2.4-1.7-3.5-2.9-3.5-4.4a1.8 1.8 0 0 1 3.5-.7 1.8 1.8 0 0 1 3.5.7c0 1.5-1.1 2.7-3.5 4.4z') }],
    mentales: { d: p('M12 2.4a7.3 7.3 0 0 0-4.5 13.1c.8.6 1.2 1.2 1.3 2h6.4c.1-.8.5-1.4 1.3-2A7.3 7.3 0 0 0 12 2.4z') + r(8.8, 18.7, 6.4, 2.9, 1.45), h: cut('M8.4 9.8A3.7 3.7 0 0 1 12 6', 1.5) },
    estrategia: { d: c(12, 6.4, 4) + r(7.6, 11.3, 8.8, 2, 1) + p('M9.8 14.1h4.4c.2 1.6.9 2.8 2.2 3.7H7.6c1.3-.9 2-2.1 2.2-3.7z') + r(5, 18.4, 14, 3, 1.4) },
    deportes: { d: BALL, h: cut('M12 1.5v21M1.5 12h21', 1.3) + cut('M4.2 3.6a11 11 0 0 1 0 16.8M19.8 3.6a11 11 0 0 0 0 16.8', 1.3) },
    otros: { d: soft('M12 3.4c1 5 3.6 7.6 8.6 8.6-5 1-7.6 3.6-8.6 8.6-1-5-3.6-7.6-8.6-8.6 5-1 7.6-3.6 8.6-8.6z', 1.4) },
    // ── Clásicos ──
    tetris: { d: r(2.4, 5.6, 6, 6) + r(9, 5.6, 6, 6) + r(15.6, 5.6, 6, 6) + r(9, 12.2, 6, 6) },
    pacman: { d: soft('M12 12 19.2 7.6A8.4 8.4 0 1 0 19.2 16.4z', 1.4), h: c(12.4, 7.4, 1.4) },
    snake: { d: bar('M16.6 6.1H9.3a3 3 0 0 0 0 6h5.4a3 3 0 0 1 0 6H5', 3.7) + e(17.4, 6.1, 3.6, 3), h: c(18.1, 5.5, 1) },
    minesweeper: { d: c(12, 12, 6.4) + bar('M12 3.2v17.6M3.2 12h17.6M5.8 5.8l12.4 12.4M18.2 5.8 5.8 18.2', 2.2), h: c(9.8, 9.8, 1.7) },
    pong: { d: r(3, 3.6, 3.8, 10, 1.9) + r(17.2, 10.4, 3.8, 10, 1.9) + c(12, 12, 2.6) },
    g2048: { d: CARD, h: cut('M9 9.6a3 3 0 0 1 6 .5c0 2.4-5.6 3.8-6 6.5h6.2', 2) },
    // ── Cartas ──
    guinote: { d: soft('M3.6 8 8 11.2l4-6.4 4 6.4L20.4 8l-1.7 7.6H5.3z', 1.6) + r(4.6, 17.8, 14.8, 2.9, 1.3) },
    brisca: { d: p('M6.4 3h11.2c.7 0 1.2.5 1.2 1.2 0 5.4-2 9-5.3 9.9v3.6h-3v-3.6c-3.3-.9-5.3-4.5-5.3-9.9 0-.7.5-1.2 1.2-1.2z') + r(6.8, 17.2, 10.4, 3.5, 1.6) },
    chinchon: { d: r(5, 2.6, 14, 18.8, 2.8), h: cut('M9.1 8.2h5.9l-3.6 7.9', 2.1) },
    poker: { d: BALL, h: spin(cut('M12 1.8v3.6', 2.7, 'butt'), 6) + `<circle cx="12" cy="12" r="4.6" fill="none" stroke="#000" stroke-width="1.5"/>` },
    mentiroso: { d: p('M2.9 7.2C6 5.7 8.9 6 12 7.8c3.1-1.8 6-2.1 9.1-.6.5.2.8.7.8 1.3.1 5.1-2 9-5.4 9-2.1 0-3-1.7-4.5-1.7s-2.4 1.7-4.5 1.7c-3.4 0-5.5-3.9-5.4-9 0-.6.3-1.1.8-1.3z'), h: e(7.6, 11.4, 2.3, 1.6) + e(16.4, 11.4, 2.3, 1.6) },
    solitaire: { d: p('M12 2.6c3.5 3.7 8 6.5 8 10.6a4.1 4.1 0 0 1-6.8 3.1c.2 1.7.8 3 1.8 4.1.4.4.1 1-.5 1h-5c-.6 0-.9-.6-.5-1 1-1.1 1.6-2.4 1.8-4.1A4.1 4.1 0 0 1 4 13.2c0-4.1 4.5-6.9 8-10.6z') },
    // ── Retos mentales ──
    wordle: { d: CARD, h: cut('M7 8.4l2.3 7.2L12 10l2.7 5.6L17 8.4', 1.9) },
    pasapalabra: { d: pol(12, 12, 8.4, 10).map(q => c(q[0], q[1], 1.75)).join('') + bar('M9.3 15.2 12 8.8l2.7 6.4M10.3 13.3h3.4', 1.8) },
    crossword: { d: r(9, 2.4, 6, 6) + r(9, 9, 6, 6) + r(9, 15.6, 6, 6) + r(2.4, 9, 6, 6) + r(15.6, 9, 6, 6) },
    wordsearch: { d: c(10.4, 10.4, 7.8) + bar('m16.6 16.6 3.4 3.4', 3.4), h: c(10.4, 10.4, 4.9) },
    connections: { d: c(6, 6, 3.4) + c(18, 6, 3.4) + c(6, 18, 3.4) + c(18, 18, 3.4) + bar('M6 6h12L6 18h12', 1.9) },
    sudoku: { d: CARD, h: cut('M9 2v20M15 2v20M2 9h20M2 15h20', 1.4) },
    // ── Tablero y estrategia ──
    chess: { d: p('M9 2.7c.4-.3.9-.2 1.2.2l1 1.3c5 .3 7.9 4 7.9 9.4 0 1.6-.2 2.9-.5 4.1H7.9c-.2-3.6 3.7-4.4 4.2-7.1-1.1.8-2.3 1.1-3.6 1.2-.8 1.1-1.8 1.9-3 1.8-1.5 0-2.5-1.5-2.1-2.9.7-2.4 2.2-3.7 3.6-5.3z') + r(5.8, 18.6, 14, 2.9, 1.3), h: c(9.7, 7.9, 1.05) },
    checkers: { d: BALL, h: p('M6.9 9.2l2.9 1.9L12 7.4l2.2 3.7 2.9-1.9-1.2 6.6H8.1z') },
    battleship: { d: p('M3.3 13.6h17.4c.7 0 1.2.7.9 1.4l-1.7 4.2a2.4 2.4 0 0 1-2.2 1.5H6.3a2.4 2.4 0 0 1-2.2-1.5L2.4 15c-.3-.7.2-1.4.9-1.4z') + r(5.6, 9.4, 12.8, 3, 1.1) + r(9.2, 5.2, 5.6, 3, 1.1) + r(11.1, 2.2, 1.8, 3.6, .8) },
    parchis: { d: CARD, h: c(8, 8, 1.6) + c(16, 8, 1.6) + c(12, 12, 1.6) + c(8, 16, 1.6) + c(16, 16, 1.6) },
    // ── Deportes ──
    volleyball: { d: BALL, h: spin(cut('M12 12C11.3 8 13.2 4.2 17.6 1.8M16.2 9.7c-.6-2.2.4-4.4 3.6-6.4', 1.4), 3) },
    chapas: { d: BALL, h: p(poly(pol(12, 12, 4.1, 5))) + spin(cut('M12 9V1.5', 1.5), 5) },
    bowling: { d: BALL, h: c(9, 8, 1.5) + c(13.6, 6.8, 1.5) + c(13, 11.2, 1.5) },
    pingpong: { d: c(10.3, 10.3, 7.8) + bar('m15.4 15.4 4 4', 4.4), h: cut('M8.4 19.6 19.6 8.4', 1.5) },
    foosball: { d: c(12, 4.7, 2.7) + r(8.2, 8.2, 7.6, 8, 2.2) + r(9.4, 14, 5.2, 7.6, 1.6) + r(1.8, 9.7, 5.2, 2.6, 1.3) + r(17, 9.7, 5.2, 2.6, 1.3) },
    billiards: { d: BALL, h: c(12, 12, 5.2), t: `<g fill="none" stroke="currentColor" stroke-width="1.35">${c(12, 10.35, 1.3)}${c(12, 13.4, 1.6)}</g>` }
};

let seq = 0;
/** Interior del SVG (sin <svg>). `uid` distingue las máscaras cuando el mismo icono sale varias veces en la página. */
export function navGlyph(name, uid = '') {
    return [].concat(NAV_ICONS[name] || []).map((l, k) => {
        if (!l.h) return `<g fill="currentColor" stroke="none">${l.d}</g>`;
        const id = `nvi-${name}-${k}${uid}`;
        return `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><path d="M0 0h24v24H0z" fill="#fff" stroke="none"/><g fill="#000" stroke="none">${l.h}</g></mask><g mask="url(#${id})" fill="currentColor" stroke="none">${l.d}</g>${l.t ? `<g fill="currentColor" stroke="none">${l.t}</g>` : ''}`;
    }).join('');
}
/** SVG del icono (o '' si no existe). */
export function navIcon(name) {
    return NAV_ICONS[name] ? `<svg class="nav-svg d-block" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">${navGlyph(name, '-' + (++seq))}</svg>` : '';
}
