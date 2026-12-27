/* ============================================================
   NEXUS ARCADE · games/shared/arcade-art.js
   Dibujos a color propios de Pac-Man Nexus y Snake Neón (frutas,
   poderes y fantasmas). Cada uno es un SVG de 64 × 64 que sirve igual
   en las tarjetas (artHtml) y en el lienzo (drawArt).
   ============================================================ */
const O = 'stroke="#1a1440" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"';
const shine = (x, y, rx = 5, ry = 3.4, r = -35) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${r} ${x} ${y})" fill="#fff" opacity=".7"/>`;
const leaf = (x, y) => `<path d="M${x} ${y}c4-8 12-9 17-7-2 7-9 11-17 7z" fill="#5fe08a" ${O}/>`;

/** Fantasma: cuerpo del color pedido, ojos y el rasgo de su carácter. */
export function ghostSvg(color, id) {
    const extra = {
        blinky: '<path d="M17 21l11 5M47 21l-11 5" stroke="#5c0b16" stroke-width="4" stroke-linecap="round"/>',
        pinky: `<path d="M32 9l-10-6v12zM32 9l10-6v12z" fill="#ffd43b" ${O}/><circle cx="32" cy="9" r="3.4" fill="#ff914d"/>`,
        inky: '<path d="M14 18q18-9 36 0" fill="none" stroke="#e8fcff" stroke-width="3.6" stroke-linecap="round"/>',
        clyde: `<path d="M20 11q12-12 24 0z" fill="#4b8dff" ${O}/><path d="M42 10h9" stroke="#4b8dff" stroke-width="5" stroke-linecap="round"/>`,
        specter: '<path d="M22 46q5-5 10 0t10 0" fill="none" stroke="#5b3fb8" stroke-width="3" stroke-linecap="round"/>',
        jumper: '<path d="M32 40l2.6 5.4 6 .8-4.4 4 1.2 5.8-5.4-3-5.4 3 1.2-5.8-4.4-4 6-.8z" fill="#fff6bf"/>',
        shadow: '<path d="M10 33C9 13 20 6 32 6s23 7 22 27C47 19 41 16 32 16s-15 3-22 17z" fill="#27304f"/>',
        brute: `<path d="M10 24C11 10 21 5 32 5s21 5 22 19z" fill="#ffd43b" ${O}/><path d="M32 5v19" stroke="#b9770b" stroke-width="4"/>`
    }[id] || '';
    return `<path d="M9 34C9 17 19 7 32 7s23 10 23 27v22l-7.7-6-7.6 7-7.7-7-7.7 7-7.6-7L9 56z" fill="${color}" ${O}/><path d="M15 32c0-11 6-18 14-19" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55"/>${id === 'shadow' ? extra : ''}
        <ellipse cx="23" cy="30" rx="6.6" ry="8" fill="#fff"/><ellipse cx="41" cy="30" rx="6.6" ry="8" fill="#fff"/><circle cx="25" cy="31" r="3.7" fill="#1b1f6b"/><circle cx="43" cy="31" r="3.7" fill="#1b1f6b"/>${id === 'shadow' ? '' : extra}`;
}

export const ART = {
    // Frutas
    apple: `<path d="M32 20c-5-6-21-4-21 13 0 13 9 23 15 23 3 0 4-1 6-1s3 1 6 1c6 0 15-10 15-23 0-17-16-19-21-13z" fill="#ff4d5e" ${O}/><path d="M53 33c0 13-9 23-15 23-3 0-4-1-6-1 12-3 17-17 12-31 5 1 9 4 9 9z" fill="#c4163a" opacity=".6"/><path d="M32 20c0-6 1-9 4-12" fill="none" stroke="#7a3d1b" stroke-width="4" stroke-linecap="round"/>${leaf(36, 14)}${shine(20, 28)}`,
    cherry: `<path d="M22 40C24 26 32 14 46 8M44 42C42 28 42 18 46 8" fill="none" stroke="#3aa655" stroke-width="3.6" stroke-linecap="round"/><circle cx="20" cy="45" r="12" fill="#ff3d62" ${O}/><circle cx="44" cy="47" r="12" fill="#ff3d62" ${O}/>${shine(16, 41, 3.6, 2.6)}${shine(40, 43, 3.6, 2.6)}${leaf(38, 12)}`,
    strawberry: `<path d="M32 58C18 52 10 38 12 26c2-8 12-9 20-5 8-4 18-3 20 5 2 12-6 26-20 32z" fill="#ff3f66" ${O}/><path d="M32 22c-6-8-13-8-18-5 3 6 10 9 18 5zM32 22c6-8 13-8 18-5-3 6-10 9-18 5zM32 22V9" fill="#5fe08a" ${O}/><g fill="#ffe58a"><circle cx="22" cy="32" r="2"/><circle cx="32" cy="34" r="2"/><circle cx="42" cy="32" r="2"/><circle cx="27" cy="43" r="2"/><circle cx="37" cy="43" r="2"/></g>`,
    orange: `<circle cx="32" cy="36" r="21" fill="#ff9a2e" ${O}/><path d="M53 36a21 21 0 0 1-30 19c16 0 26-14 23-34 4 4 7 9 7 15z" fill="#e06a0c" opacity=".55"/>${leaf(32, 16)}${shine(22, 28)}`,
    melon: `<path d="M6 24h52C57 42 46 54 32 54S7 42 6 24z" fill="#35b56a" ${O}/><path d="M12 24h40C51 38 43 47 32 47S13 38 12 24z" fill="#ff5d78"/><g fill="#38152b"><circle cx="24" cy="32" r="2"/><circle cx="33" cy="37" r="2"/><circle cx="41" cy="31" r="2"/></g>`,
    rocket: `<path d="M20 40l-9 12 13-2zM44 40l9 12-13-2z" fill="#ff5d78" ${O}/><path d="M32 5c11 9 14 24 9 41H23C18 29 21 14 32 5z" fill="#eef1ff" ${O}/><circle cx="32" cy="25" r="6" fill="#4b8dff" ${O}/><path d="M26 47h12l-6 13z" fill="#ffd43b" ${O}/>`,
    bell: `<path d="M32 8c13 0 15 12 16 22 1 7 4 10 6 14H10c2-4 5-7 6-14C17 20 19 8 32 8z" fill="#ffd43b" ${O}/><path d="M25 46a7 7 0 0 0 14 0z" fill="#ff914d" ${O}/>${shine(24, 21)}`,
    key: `<path d="M27 28l27 0v9h-6v7h-8v-7H27z" fill="#ffd43b" ${O}/><circle cx="20" cy="32" r="13" fill="#ffd43b" ${O}/><circle cx="18" cy="32" r="5" fill="#a8480b"/>`,
    gold: `<path d="M32 5l8 17 18 2-13 13 3 19-16-9-16 9 3-19L6 24l18-2z" fill="#ffd43b" ${O}/><path d="M32 5l8 17 18 2-13 13 3 19-16-9z" fill="#ff9d2e" opacity=".5"/>${shine(26, 24, 5, 3)}`,
    bit: `<path d="M32 8c3 15 9 21 24 24-15 3-21 9-24 24-3-15-9-21-24-24 15-3 21-9 24-24z" fill="#a9b8ff" ${O}/><circle cx="32" cy="32" r="6" fill="#fff"/>`,
    shroom: `<path d="M23 34h18l2 17c0 8-22 8-22 0z" fill="#ffeed6" ${O}/><path d="M6 36C6 18 18 8 32 8s26 10 26 28c-8 5-44 5-52 0z" fill="#ff5fae" ${O}/><g fill="#fff"><circle cx="20" cy="26" r="5"/><circle cx="36" cy="17" r="4.4"/><circle cx="46" cy="29" r="5"/></g><circle cx="28" cy="46" r="2" fill="#1a1440"/><circle cx="36" cy="46" r="2" fill="#1a1440"/>`,
    // Poderes
    turbo: `<path d="M37 4L12 36h16l-5 24 29-34H35z" fill="#ffd43b" ${O}/><path d="M35 26h17L23 60l5-24z" fill="#ff914d" opacity=".55"/>`,
    magnet: `<path d="M10 10h14v22a8 8 0 0 0 16 0V10h14v22a22 22 0 0 1-44 0z" fill="#ff4d6d" ${O}/><path d="M10 10h14v10H10zM40 10h14v10H40z" fill="#eef1ff" ${O}/>`,
    ghost: ghostSvg('#c9b8ff', 'none'),
    freeze: '<g stroke="#1a1440" stroke-width="10" stroke-linecap="round"><path d="M32 8v48M11 20l42 24M53 20L11 44"/></g><g stroke="#8fe9ff" stroke-width="5.4" stroke-linecap="round" fill="none"><path d="M32 8v48M11 20l42 24M53 20L11 44M26 12l6 6 6-6M26 52l6-6 6 6M12 28l8-2-2-8M52 36l-8 2 2 8M52 28l-8-2 2-8M12 36l8 2-2 8"/></g><circle cx="32" cy="32" r="5" fill="#fff"/>',
    shield: `<path d="M32 5l22 8v17c0 15-10 24-22 29C20 54 10 45 10 30V13z" fill="#3de0f5" ${O}/><path d="M32 5l22 8v17c0 15-10 24-22 29z" fill="#4b8dff" opacity=".75"/><path d="M22 31l8 8 13-15" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
    shock: `<path d="M32 3l6 13 13-7-3 14 13 4-11 8 9 11-14 1 1 14-13-7-9 12-4-14-14 3 6-13L3 33l13-5-6-13 14 3z" fill="#ff914d" ${O}/><path d="M32 17l4 9 9 0-6 7 4 9-10-4-8 6 0-10-8-5 10-3z" fill="#ffe066"/>`,
    warp: '<circle cx="32" cy="32" r="26" fill="#6b3df0" stroke="#1a1440" stroke-width="2.6"/><path d="M32 32c3-5 10-2 9 4-1 8-13 10-18 3-7-10 1-23 13-22 14 1 21 17 14 29" fill="none" stroke="#e3d3ff" stroke-width="4.6" stroke-linecap="round"/><path d="M14 32c0 12 9 18 18 18" fill="none" stroke="#ff8ad8" stroke-width="4" stroke-linecap="round"/>',
    slow: `<path d="M48 34c4-6 12-5 12 2 0 6-6 8-12 7z" fill="#a8ec8e" ${O}/><path d="M14 44v9h9v-7M39 46v7h9v-9" fill="#a8ec8e" ${O}/><path d="M6 45C6 26 16 14 29 14s23 12 23 31c-8 4-38 4-46 0z" fill="#2fbf71" ${O}/><path d="M29 20l8 6-3 9H24l-3-9zM12 40l9-5M46 40l-9-5" fill="#8ff0a8" stroke="#137a48" stroke-width="2.4" stroke-linejoin="round"/><circle cx="55" cy="35" r="1.9" fill="#1a1440"/>`,
    double: `<circle cx="32" cy="32" r="26" fill="#ffd43b" ${O}/><circle cx="32" cy="32" r="19" fill="#ffb51f" stroke="#fff3b0" stroke-width="2.6"/><path d="M17 25l10 14M27 25L17 39M34 29c1-7 13-6 12 1-1 5-8 6-12 10h13" fill="none" stroke="#6b3200" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>`,
    scissors: `<path d="M44 5L26 38M20 5l18 33" stroke="#1a1440" stroke-width="10" stroke-linecap="round"/><path d="M44 5L26 38M20 5l18 33" stroke="#dfe6ff" stroke-width="5.4" stroke-linecap="round"/><circle cx="20" cy="47" r="9" fill="none" stroke="#1a1440" stroke-width="10"/><circle cx="44" cy="47" r="9" fill="none" stroke="#1a1440" stroke-width="10"/><circle cx="20" cy="47" r="9" fill="none" stroke="#ff6584" stroke-width="5.4"/><circle cx="44" cy="47" r="9" fill="none" stroke="#ff6584" stroke-width="5.4"/>`,
    bomb: `<path d="M42 20c3-9 8-10 14-8" fill="none" stroke="#e9b872" stroke-width="4" stroke-linecap="round"/><path d="M36 13l12 9-5 7-13-9z" fill="#8c97c9" ${O}/><circle cx="28" cy="38" r="21" fill="#3b3f78" ${O}/><path d="M57 4l1 6 5 2-5 3-1 6-3-6-5-1 4-4z" fill="#ffd43b"/>${shine(19, 30, 6, 4)}`,
    hop: `<path d="M8 50C10 22 40 12 50 34" fill="none" stroke="#1a1440" stroke-width="11" stroke-linecap="round"/><path d="M8 50C10 22 40 12 50 34" fill="none" stroke="#5ff0b0" stroke-width="6" stroke-linecap="round" stroke-dasharray="7 9"/><path d="M38 32l13 16 9-19z" fill="#5ff0b0" ${O}/>`
};
ART.phase = ART.ghost;

const EMOJI = { '🍒': 'cherry', '🍓': 'strawberry', '🍊': 'orange', '🍎': 'apple', '🍈': 'melon', '🚀': 'rocket', '🔔': 'bell', '🔑': 'key' };
export const artOf = (emoji) => EMOJI[emoji] || null;
const wrap = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">${body}</svg>`;
/** Dibujo para una tarjeta. `name`: clave de ART o un SVG interior ya hecho (p. ej. ghostSvg). */
export const artHtml = (name) => `<span class="af-art" aria-hidden="true">${wrap(ART[name] || name)}</span>`;

const cache = new Map();
/** Dibujo en el lienzo, centrado en (x, y) y con `size` de lado. Se precarga la primera vez. */
export function drawArt(ctx, name, x, y, size) {
    let img = cache.get(name);
    if (!img) {
        img = new Image();
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(wrap(ART[name]).replace('width="64" height="64"', 'width="128" height="128"'));
        cache.set(name, img);
    }
    if (img.complete && img.naturalWidth) ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
}
