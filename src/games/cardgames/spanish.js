/* ============================================================
   NEXUS ARCADE · games/cardgames/spanish.js
   Baraja española ilustrada (dibujos propios en SVG): del as al 7
   con sus palos colocados, sota, caballo, rey y comodín. Cada carta
   es una imagen de 100 × 160 que se genera la primera vez que sale
   y se reutiliza. El número va aparte, en HTML (.pc-n).
   Como manda la tradición, el marco lleva las «pintas» del palo:
   sin cortes en oros, uno en copas, dos en espadas y tres en bastos.
     spanishArt.url(carta) → url("data:image/svg+xml,…")
   ============================================================ */
import { cardCore as K } from './core.js';

// ── Palos, en una caja de 24 × 24 (espadas y bastos, de 12 × 36, van de pie) ──
const DEFS = `<defs>
<radialGradient id="go" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff3b0"/><stop offset=".45" stop-color="#f8c531"/><stop offset="1" stop-color="#b9700d"/></radialGradient>
<linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe88a"/><stop offset="1" stop-color="#cf8a12"/></linearGradient>
<linearGradient id="rc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f4596b"/><stop offset=".5" stop-color="#cf1f3b"/><stop offset="1" stop-color="#7f0d25"/></linearGradient>
<linearGradient id="bl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e9f4ff"/><stop offset=".48" stop-color="#8fc0f5"/><stop offset=".52" stop-color="#3f7fd6"/><stop offset="1" stop-color="#2458ad"/></linearGradient>
<linearGradient id="gb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7bd06a"/><stop offset=".5" stop-color="#2f9a45"/><stop offset="1" stop-color="#12602f"/></linearGradient>
<symbol id="o" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11.3" fill="url(#go)" stroke="#8a4b08" stroke-width=".9"/><circle cx="12" cy="12" r="8.7" fill="none" stroke="#a45f0c" stroke-width=".7"/><circle cx="12" cy="12" r="8.7" fill="none" stroke="#fff0ab" stroke-width="1.3" stroke-dasharray=".2 2.08" stroke-linecap="round" transform="rotate(5 12 12)"/>${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M12 12C10 9.5 10.3 6.8 12 5.2 13.7 6.8 14 9.5 12 12Z" fill="${a % 90 ? '#e23a2e' : '#fff2bf'}" stroke="#8a3d08" stroke-width=".45" transform="rotate(${a} 12 12)"/>`).join('')}<circle cx="12" cy="12" r="2.1" fill="#2f63c9" stroke="#8a4b08" stroke-width=".6"/></symbol>
<symbol id="c" viewBox="0 0 24 24"><path d="M8.2 22.8c0-2 2.7-2.3 2.7-4.2l-.2-3h2.6l-.2 3c0 1.9 2.7 2.2 2.7 4.2Z" fill="url(#gl)" stroke="#7a3f06" stroke-width=".7" stroke-linejoin="round"/><path d="M3.5 5.2c.2 6.3 3.2 10.6 8.5 10.9 5.3-.3 8.3-4.6 8.5-10.9Z" fill="url(#rc)" stroke="#5c0a1c" stroke-width=".8" stroke-linejoin="round"/><path d="M4.5 9.2c4.8 1.8 10.2 1.8 15 0" fill="none" stroke="#ffd45c" stroke-width="1.3"/><path d="M12 10.3 13.4 12.3 12 14.3 10.6 12.3Z" fill="#7fd0ff" stroke="#fff2bf" stroke-width=".4"/><ellipse cx="12" cy="5" rx="8.7" ry="2.3" fill="url(#gl)" stroke="#7a3f06" stroke-width=".7"/><ellipse cx="12" cy="5.2" rx="6.6" ry="1.3" fill="#5c0a1c"/><path d="M6 8c.4 2.6 1.3 4.4 2.7 5.8" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1" stroke-linecap="round"/><ellipse cx="12" cy="17.3" rx="2.4" ry="1" fill="#ffe88a" stroke="#7a3f06" stroke-width=".5"/></symbol>
<symbol id="e" viewBox="0 0 12 36"><path d="M6 .8 8.6 5v19.5H3.4V5Z" fill="url(#bl)" stroke="#143671" stroke-width=".7" stroke-linejoin="round"/><path d="M6 4v19" stroke="#fff" stroke-opacity=".6" stroke-width=".5"/><path d="M.8 23.4c1.6.9 3 .5 5.2.5s3.6.4 5.2-.5c.5 1.5.1 2.7-1 3.3-1.5-.6-2.8-.4-4.2-.4s-2.7-.2-4.2.4c-1.1-.6-1.5-1.8-1-3.3Z" fill="url(#gl)" stroke="#7a3f06" stroke-width=".6"/><rect x="4.5" y="26.3" width="3" height="6" rx=".8" fill="#d32a3f" stroke="#5c0a1c" stroke-width=".6"/><path d="M4.5 28.2h3M4.5 30.2h3" stroke="#ffd45c" stroke-width=".6"/><circle cx="6" cy="33.7" r="1.7" fill="url(#gl)" stroke="#7a3f06" stroke-width=".6"/></symbol>
<symbol id="b" viewBox="0 0 12 36"><path d="M4.3 35.2C4.6 27 3.6 22 2.7 16.5 1.8 11 .9 7.5 2 4.2 3 1.3 5.6.5 7.8 1.2c2.6.8 3.6 3.5 3 7-.6 4-2 8.5-2.5 13.3-.4 4.5-.2 9 0 13.7Z" fill="url(#gb)" stroke="#0d4323" stroke-width=".7" stroke-linejoin="round"/><path d="M2.3 13 .6 11.2M9.9 12.5l1.6-1.3M8.4 21.5l2-1.2M3.5 23l-1.9-.9" stroke="#0d4323" stroke-width="1.5" stroke-linecap="round"/><path d="M4 7.5c1-1.8 2.8-1.7 3.5 0-.8 1.3-2.7 1.5-3.5 0ZM4.9 16.7c.7-1.3 2-1.2 2.4 0-.5 1-1.9 1-2.4 0ZM5.1 26c.5-1 1.6-1 2 0-.5.8-1.6.8-2 0Z" fill="#e8472f" stroke="#7d1a0e" stroke-width=".45"/><path d="M3.3 5c.3-1.2 1.2-2 2.3-2.2" stroke="#d6ffc4" stroke-width=".8" fill="none" stroke-linecap="round"/></symbol>
</defs>`;
const use = (s, x, y, h, rot = 0) => { const w = s === 'o' || s === 'c' ? h : h / 3; return `<use href="#${s}" x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}"${rot ? ` transform="rotate(${rot} ${x} ${y})"` : ''}/>`; };

// ── Del as al 7 ──
const L = 33, R = 67;
const PIPS = {      // oros y copas: [x, y] · alto
    2: [[[50, 46], [50, 114]], 48], 3: [[[50, 37], [50, 80], [50, 123]], 39], 4: [[[L, 46], [R, 46], [L, 114], [R, 114]], 33], 5: [[[L, 42], [R, 42], [50, 80], [L, 118], [R, 118]], 32],
    6: [[[L, 38], [R, 38], [L, 80], [R, 80], [L, 122], [R, 122]], 30], 7: [[[L, 36], [R, 36], [50, 58], [L, 80], [R, 80], [L, 124], [R, 124]], 27]
};
const LONG = {      // espadas y bastos: [x, y, giro] · alto
    2: [[[50, 47], [50, 113]], 62], 3: [[[50, 46], [33, 113], [67, 113]], 60], 4: [[[L, 47], [R, 47], [L, 113], [R, 113]], 60], 5: [[[L, 44], [R, 44], [50, 80, 90], [L, 116], [R, 116]], 54],
    6: [[[29, 46], [50, 46], [71, 46], [29, 114], [50, 114], [71, 114]], 58], 7: [[[29, 43], [50, 43], [71, 43], [50, 80, 90], [29, 117], [50, 117], [71, 117]], 53]
};
function ace(s) {
    const rays = Array.from({ length: 24 }, (_, i) => `<path d="M50 ${i % 2 ? 40 : 34} 52.3 50 47.7 50Z" fill="${i % 2 ? '#e8b23a' : '#d9583c'}" opacity=".75" transform="rotate(${i * 15} 50 80)"/>`).join('');
    const leaf = [0, 180].map(a => `<g transform="rotate(${a} 50 80)"><path d="M24 30c9-4 17-3 26 3 9-6 17-7 26-3-8 5-17 8-26 7-9 1-18-2-26-7Z" fill="#3c8f52" stroke="#175230" stroke-width=".8"/><circle cx="50" cy="33" r="3" fill="#d9304a" stroke="#6b0f22" stroke-width=".7"/></g>`).join('');
    return `${s === 'o' || s === 'c' ? rays : ''}${leaf}${s === 'o' || s === 'c' ? use(s, 50, 80, 58) : use(s, 50, 80, 104)}`;
}

// ── Figuras: medio cuerpo reflejado ──
const PAL = { o: ['#e8a51d', '#8c3f0d', '#2d57b5'], c: ['#d32f49', '#6f1030', '#f0b833'], e: ['#2f6bd8', '#142f73', '#e8b23a'], b: ['#2f9a50', '#11502d', '#e0482f'] };
const SKIN = '#f3cda6', INK = '#2a1a12';
const face = (x, y) => `<path d="M${x - 11} ${y - 6}c0-14 22-14 22 0 0 11-4 20-11 20s-11-9-11-20Z" fill="${SKIN}" stroke="${INK}" stroke-width=".9"/><path d="M${x - 7.5} ${y - 3.5}q3-2.2 5.5-.4M${x + 2} ${y - 3.9}q2.5-1.8 5.5.4" stroke="${INK}" stroke-width="1.2" fill="none" stroke-linecap="round"/><ellipse cx="${x - 4.6}" cy="${y - .5}" rx="1.35" ry="1.55" fill="${INK}"/><ellipse cx="${x + 4.6}" cy="${y - .5}" rx="1.35" ry="1.55" fill="${INK}"/><path d="M${x} ${y - 1}l-1.5 5h2.6" stroke="#a8643a" stroke-width=".9" fill="none" stroke-linejoin="round"/>`;
const gem = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="#fff4c4" stroke-width=".5"/>`;
function king(p) {
    return `<path d="M10 82C11 62 28 53 50 53s39 9 40 29Z" fill="${p[0]}" stroke="${INK}" stroke-width="1"/><path d="M39 82 45 66h10l6 16Z" fill="${p[1]}"/><path d="M42 76h16M41 80h18" stroke="#ffd45c" stroke-width="1"/>
        <path d="M22 60c9 9 18 12 28 12s19-3 28-12l5 9C74 79 62 82 50 82S26 79 17 69Z" fill="#fffaf0" stroke="${INK}" stroke-width=".9"/>${[[26, 69], [34, 74], [43, 77], [57, 77], [66, 74], [74, 69]].map(([x, y]) => `<path d="M${x} ${y - 2}l1.3 3.6h-2.6Z" fill="${INK}"/>`).join('')}
        <path d="M37 34c-4 10-6 20-3 27 6 5 26 5 32 0 3-7 1-17-3-27Z" fill="#8c5a33" stroke="${INK}" stroke-width=".9"/>${face(50, 41)}
        <path d="M39 43c0 15 5 23 11 24 6-1 11-9 11-24-3 5-7 4-11 3.5C46 47 42 48 39 43Z" fill="#a9713f" stroke="${INK}" stroke-width=".9"/><path d="M43 48.5c3-2.5 5-1.8 7-.5 2-1.3 4-2 7 .5-3 1.2-5 1.5-7 .8-2 .7-4 .4-7-.8Z" fill="#6f4322"/><path d="M47.5 51.5h5" stroke="#b03a34" stroke-width="1.4" stroke-linecap="round"/><path d="M44 54l2 7M50 54v10M56 54l-2 7" stroke="#6f4322" stroke-width=".7"/>
        <path d="M36 32 32 14l9 8 9-12 9 12 9-8-4 18c-9-3-19-3-28 0Z" fill="url(#gl)" stroke="#6b3a05" stroke-width="1" stroke-linejoin="round"/><path d="M36.5 29c9-2.8 18-2.8 27 0" stroke="#fff4c4" stroke-width=".9" fill="none"/>${gem(50, 23, 2.6, '#d32f49')}${gem(41, 25.5, 1.7, '#2f6bd8')}${gem(59, 25.5, 1.7, '#2f9a50')}${gem(32, 13.5, 1.6, '#fff')}${gem(50, 9.5, 1.8, '#fff')}${gem(68, 13.5, 1.6, '#fff')}`;
}
function jack(p) {
    return `<path d="M15 82c1-17 15-24 35-24s34 7 35 24Z" fill="${p[0]}" stroke="${INK}" stroke-width="1"/><path d="M15 82c1-10 5-16 12-19.5L31 82ZM85 82c-1-10-5-16-12-19.5L69 82Z" fill="${p[1]}" stroke="${INK}" stroke-width=".8"/><path d="M50 66v16" stroke="#ffd45c" stroke-width="1.2"/>${gem(50, 71, 1.7, '#ffd45c')}${gem(50, 78, 1.7, '#ffd45c')}
        <path d="M31 62c5 3 9 6 11 10l8-5 8 5c2-4 6-7 11-10-6-5-32-5-38 0Z" fill="${p[2]}" stroke="${INK}" stroke-width=".9" stroke-linejoin="round"/>
        <path d="M36 30c-5 8-6 20-3 28 5 1 9 0 12-3h10c3 3 7 4 12 3 3-8 2-20-3-28Z" fill="#6b3d1f" stroke="${INK}" stroke-width=".9"/><path d="M45 52h10v8c-3 3-7 3-10 0Z" fill="#e2b184"/>${face(50, 42)}<path d="M46.5 49.5q3.5 2.2 7 0" stroke="#b03a34" stroke-width="1.5" fill="none" stroke-linecap="round"/><path d="M38.5 40c3-7 10-9 23-8-8-7-26-5-23 8Z" fill="#6b3d1f"/>
        <path d="M62 22C66 10 75 7 84 9c-1 4-3 4-3 6 2 0 2 1 1 3-5 3-13 3-19 7Z" fill="${p[2]}" stroke="${INK}" stroke-width=".8"/><path d="M64 22c5-6 10-9 17-11" stroke="#fff" stroke-opacity=".75" stroke-width=".8" fill="none"/>
        <path d="M33 32c-2-12 10-18 21-17 10 1 15 7 13 15-9-4-24-4-34 2Z" fill="${p[1]}" stroke="${INK}" stroke-width=".9"/><path d="M33 32c10-6 25-6 34-2l-.6 3.5c-10-3-23-3-33 1.8Z" fill="url(#gl)" stroke="#6b3a05" stroke-width=".7"/>${gem(62, 23.5, 2.2, '#ffd45c')}`;
}
function knight(p) {
    return `<path d="M8 82c1-15 11-22 28-22s26 7 27 22Z" fill="${p[0]}" stroke="${INK}" stroke-width="1"/><path d="M8 82c1-9 4-14 10-17.5L24 82Z" fill="${p[1]}"/><path d="M22 63c8 7 20 7 28 0l3 7c-10 7-24 7-34 0Z" fill="#c9d3e6" stroke="${INK}" stroke-width=".9"/>
        <path d="M31 53h10v9c-3 2.5-7 2.5-10 0Z" fill="#e2b184"/>${face(36, 43)}<path d="M32.5 50.5q3.5 1.6 7 0" stroke="#b03a34" stroke-width="1.4" fill="none" stroke-linecap="round"/>
        <path d="M36 20C34 9 42 5 53 8c-3 2-3 3-2 5-4 0-7 3-10 9Z" fill="${p[2]}" stroke="${INK}" stroke-width=".8"/><path d="M23 41c-3-14 3-22 13-22s16 8 13 22l-3 6c1-7 0-11-2-12-5-3-11-3-16 0-2 1-3 5-2 12Z" fill="#c9d3e6" stroke="${INK}" stroke-width=".9"/><path d="M27 34c6-4 12-4 18 0M36 19.5v12" stroke="#6b7da3" stroke-width="1" fill="none"/><path d="M24.5 36.5c6-5 17-5 23 0" stroke="url(#gl)" stroke-width="2.2" fill="none"/>
        <path d="M52 82c0-15 4-25 12-32l-1-10 6 6 5-7 2.5 8.5C83 52 88 59 91 66c1 5-3 7.5-7 6-3.5-1.5-6-3-9.5-3 0 5 1.5 9 3 13Z" fill="#f7efe0" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/><path d="M52 82c-1-15 3-26 12-32l3-1c-7 8-9 19-8 33Z" fill="${p[1]}" stroke="${INK}" stroke-width=".7"/><path d="M76.5 47.5C71 51 69 58 71 69M71 59c5 0 11-1 14.5-2.5" stroke="${p[0]}" stroke-width="1.8" fill="none"/>${gem(71, 59.5, 1.7, '#ffd45c')}<ellipse cx="77" cy="53.5" rx="1.5" ry="1.8" fill="${INK}"/><circle cx="87.5" cy="66" r="1.1" fill="${INK}"/><path d="M83 71.5c1.5-1 3-1.2 5-1" stroke="${INK}" stroke-width=".8" fill="none"/>`;
}
const mirror = (g) => `<clipPath id="h"><rect x="8" y="8" width="84" height="72"/></clipPath><g clip-path="url(#h)">${g}</g><g transform="rotate(180 50 80)"><g clip-path="url(#h)">${g}</g></g>`;
function figure(s, r) {
    const p = PAL[s];
    const g = (r === 12 ? king : r === 11 ? knight : jack)(p) + use(s, s === 'o' || s === 'c' ? 81 : 83, r === 10 ? 38 : 25, s === 'o' || s === 'c' ? 17 : 30);
    return `<rect x="8" y="8" width="84" height="144" rx="4" fill="${p[0]}" opacity=".13"/>${mirror(g)}<path d="M8 80h84" stroke="${p[1]}" stroke-width="3.6"/><path d="M8 80h84" stroke="#ffd45c" stroke-width="1.6"/><path d="M50 75.5 54.5 80 50 84.5 45.5 80Z" fill="#ffd45c" stroke="${p[1]}" stroke-width=".9"/>`;
}

// ── Comodín: bufón de Nexus ──
function joker() {
    const horn = (d, c, x, y) => `<path d="${d}" fill="${c}" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/><circle cx="${x}" cy="${y}" r="3.4" fill="url(#gl)" stroke="#6b3a05" stroke-width=".8"/>`;
    const g = `<path d="M12 82c2-15 16-23 38-23s36 8 38 23Z" fill="#6a3fe0" stroke="${INK}" stroke-width="1"/><path d="M50 59c22 0 36 8 38 23H50Z" fill="#d9304a"/>${[[20, 74], [35, 76], [65, 76], [80, 74]].map(([x, y]) => `<path d="M${x} ${y - 5}l3.5 5-3.5 5-3.5-5Z" fill="#ffd43b"/>`).join('')}
        <path d="M24 62 31 73l7-7 5 10 7-9 7 9 5-10 7 7 7-11c-14-7-38-7-52 0Z" fill="#ffd43b" stroke="${INK}" stroke-width=".9" stroke-linejoin="round"/>
        ${horn('M37 33C28 15 16 20 12 34c7-4 12 0 16 11Z', '#d9304a', 12, 36)}${horn('M63 33C72 15 84 20 88 34c-7-4-12 0-16 11Z', '#2f9a50', 88, 36)}${horn('M38 34C36 18 44 14 52 8c-1 7 9 13 10 26Z', '#6a3fe0', 52.5, 8.5)}
        ${face(50, 44)}<path d="M39 38c0-14 22-14 22 0-7-4-15-4-22 0Z" fill="#ffd43b" stroke="${INK}" stroke-width=".9"/><path d="M42.5 50.5c4 5.5 11 5.5 15 0-4 1.5-11 1.5-15 0Z" fill="#b3202f" stroke="${INK}" stroke-width=".7"/><circle cx="42.5" cy="48" r="1.9" fill="#f08a7c" opacity=".8"/><circle cx="57.5" cy="48" r="1.9" fill="#f08a7c" opacity=".8"/><path d="M45.4 40v7M54.6 40v7" stroke="#6a3fe0" stroke-width=".9" opacity=".7"/>`;
    return `<rect x="8" y="8" width="84" height="144" rx="4" fill="#8b5cf6" opacity=".14"/>${mirror(g)}<path d="M8 80h84" stroke="#3b1f8f" stroke-width="3.6"/><path d="M8 80h84" stroke="#ffd43b" stroke-width="1.6"/><path d="M50 74 56 80 50 86 44 80Z" fill="#ffd43b" stroke="#3b1f8f" stroke-width="1.2"/>`;
}

/** Marco con las pintas del palo. */
function frame(s) {
    const n = { o: 0, c: 1, e: 2, b: 3 }[s] || 0, col = s ? PAL[s][1] : '#3b1f8f';
    const gaps = [[], [50], [38, 62], [32, 50, 68]][n];
    const line = (y) => { let x = 11, d = ''; for (const g of gaps) { d += `M${x} ${y}H${g - 4}`; x = g + 4; } return d + `M${x} ${y}H89`; };
    return `<path d="${line(6)}${line(154)}M6 11V149M94 11V149M6 11Q6 6 11 6M89 6Q94 6 94 11M6 149Q6 154 11 154M89 154Q94 154 94 149" fill="none" stroke="${col}" stroke-width="1.3"/>`;
}

const cache = new Map();
/** Dibujo de la carta («o5», «c12z», «j1»…) como url() de CSS. */
function url(c) {
    const jk = K.isJoker(c), s = jk ? '' : K.suitOf(c), r = jk ? 0 : K.rankOf(c), key = s + r;
    if (cache.has(key)) return cache.get(key);
    let art;
    if (jk) art = joker();
    else if (r === 1) art = ace(s);
    else if (r >= 10) art = figure(s, r);
    else { const [pts, h] = (s === 'o' || s === 'c' ? PIPS : LONG)[r]; art = pts.map(([x, y, a]) => use(s, x, y, h, a)).join(''); }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 160">${DEFS}<rect width="100" height="160" fill="#fffdf5"/>${art}${frame(s)}</svg>`.replace(/>\s+</g, '><');
    const u = `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29')}")`;
    cache.set(key, u);
    return u;
}
export const spanishArt = { url };
