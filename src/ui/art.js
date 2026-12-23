/* ============================================================
   NEXUS ARCADE · ui/art.js — Ilustraciones SVG de cabecera
   Trofeo con laureles (Logros), diana con flecha y cofre con
   gemas (Misiones). Vectores propios en la paleta de la marca:
   amarillo Nexus, índigo y acentos cian / violeta / coral.
   Cada llamada usa ids de degradado únicos.
   ============================================================ */
import { Nexus } from '../core/namespace.js';
(function () {
    'use strict';

    let seq = 0;
    const uid = () => 'nxa' + (++seq);

    /** Hoja de laurel girada en (x, y). */
    const leaf = (x, y, rot, fill) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="5" transform="rotate(${rot} ${x} ${y})" fill="${fill}"/>`;
    const sparkle = (x, y, s, fill = '#FFE680') => `<path d="M${x} ${y - s}C${x + s * .18} ${y - s * .18} ${x + s * .18} ${y - s * .18} ${x + s} ${y}C${x + s * .18} ${y + s * .18} ${x + s * .18} ${y + s * .18} ${x} ${y + s}C${x - s * .18} ${y + s * .18} ${x - s * .18} ${y + s * .18} ${x - s} ${y}C${x - s * .18} ${y - s * .18} ${x - s * .18} ${y - s * .18} ${x} ${y - s}z" fill="${fill}"/>`;

    function trophy() {
        const i = uid();
        const L = [];
        for (let k = 0; k < 7; k++) {
            const th = (238 - k * 16) * Math.PI / 180, r = 76;
            const x = 100 + Math.cos(th) * r, y = 96 - Math.sin(th) * r;
            const rot = -(238 - k * 16) + 90 + 25;      // tangente al arco, algo abierta hacia fuera
            L.push(leaf(x.toFixed(1), y.toFixed(1), rot, `url(#${i}g)`));
            L.push(leaf((200 - x).toFixed(1), y.toFixed(1), -rot, `url(#${i}g)`));
        }
        return `<svg class="nx-art nx-art-trophy" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
            <defs>
                <radialGradient id="${i}h" cx="50%" cy="45%" r="50%"><stop offset="0" stop-color="#FFD43B" stop-opacity=".55"/><stop offset="1" stop-color="#FFD43B" stop-opacity="0"/></radialGradient>
                <linearGradient id="${i}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF1A8"/><stop offset=".45" stop-color="#FFD43B"/><stop offset="1" stop-color="#C98300"/></linearGradient>
                <linearGradient id="${i}c" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#B86F00"/><stop offset=".3" stop-color="#FFE680"/><stop offset=".55" stop-color="#FFD43B"/><stop offset="1" stop-color="#A86200"/></linearGradient>
                <linearGradient id="${i}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3fae"/><stop offset="1" stop-color="#1d2072"/></linearGradient>
            </defs>
            <circle cx="100" cy="96" r="92" fill="url(#${i}h)"/>
            <g>${L.join('')}</g>
            <path d="M62 50h-16c0 26 12 40 30 42M138 50h16c0 26-12 40-30 42" fill="none" stroke="url(#${i}c)" stroke-width="8" stroke-linecap="round"/>
            <path d="M58 40h84v18c0 30-18 50-42 50S58 88 58 58z" fill="url(#${i}c)"/>
            <path d="M58 40h84v8H58z" fill="#FFF1A8" opacity=".7"/>
            <path d="M72 50c0 26 8 40 20 46" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="5" stroke-linecap="round"/>
            <path d="M100 58l5.3 10.8 11.9 1.7-8.6 8.4 2 11.8L100 85.1l-10.6 5.6 2-11.8-8.6-8.4 11.9-1.7z" fill="#C98300" opacity=".85"/>
            <path d="M92 106h16l3 22H89z" fill="url(#${i}c)"/>
            <rect x="74" y="128" width="52" height="10" rx="4" fill="url(#${i}c)"/>
            <rect x="66" y="138" width="68" height="22" rx="6" fill="url(#${i}b)" stroke="#FFD43B" stroke-width="3"/>
            <rect x="86" y="145" width="28" height="8" rx="3" fill="#FFD43B" opacity=".85"/>
            ${sparkle(40, 36, 9)}${sparkle(164, 58, 7)}${sparkle(156, 150, 5, '#fff')}
        </svg>`;
    }

    function target() {
        const i = uid();
        return `<svg class="nx-art nx-art-target" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
            <defs>
                <radialGradient id="${i}h" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FF6584" stop-opacity=".45"/><stop offset="1" stop-color="#FF6584" stop-opacity="0"/></radialGradient>
                <linearGradient id="${i}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF8AA2"/><stop offset="1" stop-color="#C8193F"/></linearGradient>
                <linearGradient id="${i}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF1A8"/><stop offset=".5" stop-color="#FFD43B"/><stop offset="1" stop-color="#C98300"/></linearGradient>
            </defs>
            <circle cx="96" cy="104" r="92" fill="url(#${i}h)"/>
            <circle cx="96" cy="106" r="74" fill="url(#${i}g)"/>
            <circle cx="96" cy="104" r="68" fill="url(#${i}r)"/>
            <circle cx="96" cy="104" r="53" fill="#FFF3F5"/>
            <circle cx="96" cy="104" r="40" fill="url(#${i}r)"/>
            <circle cx="96" cy="104" r="26" fill="#FFF3F5"/>
            <circle cx="96" cy="104" r="13" fill="url(#${i}r)"/>
            <path d="M40 76a68 68 0 0 1 40-36" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"/>
            <path d="M98 102L166 34" stroke="#3a2a10" stroke-width="7" stroke-linecap="round"/>
            <path d="M98 102L166 34" stroke="url(#${i}g)" stroke-width="4.5" stroke-linecap="round"/>
            <path d="M98 102l14-4-10-10z" fill="#5b6276"/>
            <path d="M160 40l6-22 6 10 10 2-22 10zM166 34l22-6-6 10 2 10-18-14z" fill="url(#${i}g)" stroke="#C98300" stroke-width="1.5" stroke-linejoin="round"/>
            ${sparkle(34, 40, 8)}${sparkle(176, 120, 6, '#fff')}
        </svg>`;
    }

    function chest() {
        const i = uid();
        const gem = (x, y, s, a, b) => `<path d="M${x} ${y - s}l${s * .8} ${s * .55}-${s * .8} ${s * 1.2}-${s * .8}-${s * 1.2}z" fill="${a}"/><path d="M${x} ${y - s}l${s * .8} ${s * .55}H${x - s * .8}z" fill="${b}" opacity=".85"/>`;
        return `<svg class="nx-art nx-art-chest" viewBox="0 0 240 200" aria-hidden="true" focusable="false">
            <defs>
                <radialGradient id="${i}h" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="#FFD43B" stop-opacity=".6"/><stop offset="1" stop-color="#FFD43B" stop-opacity="0"/></radialGradient>
                <linearGradient id="${i}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a4dd8"/><stop offset="1" stop-color="#4a1f8f"/></linearGradient>
                <linearGradient id="${i}l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a06bf0"/><stop offset="1" stop-color="#6a33c0"/></linearGradient>
                <linearGradient id="${i}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF1A8"/><stop offset=".5" stop-color="#FFD43B"/><stop offset="1" stop-color="#C98300"/></linearGradient>
            </defs>
            <ellipse cx="120" cy="96" rx="110" ry="86" fill="url(#${i}h)"/>
            <ellipse cx="120" cy="180" rx="92" ry="12" fill="#090a2b" opacity=".45"/>
            <path d="M44 70c0-34 26-50 76-50s76 16 76 50z" fill="url(#${i}l)" stroke="url(#${i}g)" stroke-width="5"/>
            <path d="M82 24v46M158 24v46" stroke="url(#${i}g)" stroke-width="9"/>
            <path d="M48 76h144" stroke="#FFF1A8" stroke-width="3" opacity=".7"/>
            <g>${gem(96, 82, 16, '#3DE0F5', '#c9f8ff')}${gem(124, 76, 20, '#A879FF', '#e2d2ff')}${gem(150, 84, 14, '#FF6584', '#ffd0da')}${gem(110, 86, 10, '#00C9A7', '#bff5ea')}</g>
            <circle cx="138" cy="90" r="8" fill="url(#${i}g)"/><circle cx="82" cy="92" r="6" fill="url(#${i}g)"/>
            <rect x="40" y="88" width="160" height="84" rx="12" fill="url(#${i}w)" stroke="url(#${i}g)" stroke-width="5"/>
            <path d="M82 90v80M158 90v80" stroke="url(#${i}g)" stroke-width="9"/>
            <path d="M42 112h156" stroke="#2c0f5c" stroke-width="3" opacity=".6"/>
            <rect x="104" y="104" width="32" height="38" rx="7" fill="url(#${i}g)" stroke="#9a5d00" stroke-width="2"/>
            <path d="M120 116a5 5 0 0 1 3 9l2 8h-10l2-8a5 5 0 0 1 3-9z" fill="#5a3300"/>
            ${gem(26, 160, 12, '#3DE0F5', '#c9f8ff')}${gem(214, 154, 14, '#A879FF', '#e2d2ff')}
            ${sparkle(40, 34, 8)}${sparkle(206, 42, 9)}${sparkle(196, 110, 5, '#fff')}
        </svg>`;
    }

    // ── Nexito ──────────────────────────────────────────────
    // Bolita amarilla de ojos grandes con bracitos y piececitos, dentro de una cúpula de cristal sobre un pedestal.
    // Siempre el mismo diseño (sin estados de ánimo). Todo son IMÁGENES de 1254 px alineadas con la de Nexito:
    //   · base: assets/nexito/nexito-default.webp (con su parpadeo dibujado encima)
    //   · ropa (pet-scarf): Nexito entero vestido: SUSTITUYE a la base
    //   · sombrero y accesorio (pet-hat, pet-glasses): capa transparente ENCIMA de la base, en un lienzo de 640 × 960
    //     (el de Nexito abajo y 320 px libres arriba para prendas altas; las de 640 × 640 siguen valiendo)
    //   · cúpula (pet-dome): la cúpula entera (detrás de Nexito) + sus reflejos (delante); por defecto la de assets/
    // Las prendas y cúpulas que aún son SVG (cosmetics/svg/) se siguen dibujando como antes, en la escala de 240.
    // opts: { outfit: { 'pet-hat', 'pet-glasses', 'pet-scarf', 'pet-dome' }, scene }
    const K = .15;
    const ART = ((Nexus.ui && Nexus.ui.artBase) || '') + 'assets/nexito/';    // (el panel la carga desde /web/)
    const BASE = ART + 'nexito-default.webp';
    const DOME_IMG = { back: ART + 'cupula-default.webp', front: ART + 'cupula-default-front.webp' };
    const PET_AT = { x: 43.9, y: 77.6, s: 149.6 / 1254 };       // dónde cae la imagen de Nexito en el espacio de 240
    const PET_S = PET_AT.s * 1254;
    // Nexito dentro de la cúpula (imagen de 1254): sus pies (118.5, 211) en el centro del suelo (627, 945)
    // (nest: dónde y de qué tamaño va Nexito en una cúpula en imagen —sus pies en (x, y) del lienzo de 1254, escala s—;
    //  lo ajusta el panel para cada cúpula; sin nest, el de la cúpula por defecto)
    const IN_SCALE = 4.6, NEST_DEFAULT = { x: 627, y: 945, s: IN_SCALE };
    const nestTf = (n) => `translate(${n.x - 118.5 * n.s} ${n.y - 211 * n.s}) scale(${n.s})`;
    const IN_DOME = nestTf(NEST_DEFAULT);
    const NEST = {};                                             // id de cúpula en imagen → { x, y, s }
    // Parpadeo de la imagen por defecto: párpados sobre los ojos pintados (en píxeles de la imagen)
    const LID = '#fddf02', BR = '#6b2a00';
    const EYES = [[450, 488, 150], [832, 488, 158]];
    const BLINK = `<g transform="translate(${PET_AT.x} ${PET_AT.y}) scale(${PET_AT.s})">` + EYES.map(([x, y, r]) => `<g class="nxp-blink" transform="scale(1 0)"><ellipse cx="${x}" cy="${y}" rx="${r + 12}" ry="${r + 10}" fill="${LID}"/><path d="M${x - r * .7} ${y + 6}Q${x} ${y + 46} ${x + r * .7} ${y + 6}" fill="none" stroke="${BR}" stroke-width="22" stroke-linecap="round"/></g>`).join('') + '</g>';
    const layer = (href) => `<image href="${href}" x="${PET_AT.x}" y="${PET_AT.y}" width="${PET_S}" height="${PET_S}"/>`;
    // Sombreros y accesorios: lienzo de 640 × 960 (el de Nexito con media altura más por arriba, para prendas altas).
    // Las imágenes antiguas de 640 × 640 caen igual que antes: se ajustan por el ancho y se pegan abajo.
    const OVER_TOP = .5;
    const over = (href) => `<image href="${href}" x="${PET_AT.x}" y="${PET_AT.y - PET_S * OVER_TOP}" width="${PET_S}" height="${PET_S * (1 + OVER_TOP)}" preserveAspectRatio="xMidYMax meet"/>`;

    // Prendas y cúpulas registradas desde la base de datos
    const IMG = {};                                              // id → URL de su imagen (ropa, sombrero, accesorio)
    const DOME_PNG = {};                                         // id → { back, front }
    const HATS = {}, GLASSES = {}, SCARF = {}, XF = {}, BACK_WEAR = new Set();   // las que aún son SVG
    const HAT_AT = {};
    const SLOT_XF = { 'pet-hat': 'translate(-1.5 33)', 'pet-glasses': 'translate(117.5 146.5) scale(1.02) translate(-120 -128)', 'pet-scarf': 'translate(118.5 175) scale(.92 1) translate(-120 -164)', back: 'translate(0 12)' };
    // La imagen de Nexito tiene la cabeza más alta que el dibujo antiguo: las prendas SVG se suben para que caigan en su sitio
    const LIFT = { 'pet-hat': -15, 'pet-glasses': -11, 'pet-scarf': -6, back: -6 };
    const lift = (slot, tf, body) => `<g transform="translate(0 ${LIFT[slot]})"><g transform="${tf}">${body}</g></g>`;

    // ── Cúpulas antiguas en SVG (escala 1620) ───────────────
    // G: cristal [borde, sombra del borde, interior, sombra interior] · B: pedestal [oscuro, claro, aro claro, aro, disco]
    const DOME_IN = 'M252 1396L262 798C268 594 440 500 806 500C1172 500 1312 594 1318 798L1328 1396Z';
    const DOME_DEFAULT = { G: ['#d6e0f6', '#c4d2f2', '#eef3fc', '#e3ebfa'], B: ['#3c429e', '#5e69fc', '#b3c0f8', '#8494f5', '#58627c'] };
    const DOMES = {};

    function nexito(opts = {}) {
        const i = uid(), o = opts.outfit || {};
        const fillI = (t) => t.split('{i}').join(i);
        // Ropa: con imagen sustituye a Nexito entero; en SVG va encima como antes
        const wear = o['pet-scarf'] || '';
        const base = IMG[wear] || BASE;
        const cape = !IMG[wear] && BACK_WEAR.has(wear) && SCARF[wear] ? lift('back', XF[wear] || SLOT_XF.back, fillI(SCARF[wear])) : '';
        const scarf = !IMG[wear] && SCARF[wear] && !BACK_WEAR.has(wear) ? lift('pet-scarf', XF[wear] || SLOT_XF['pet-scarf'], fillI(SCARF[wear])) : '';
        const gl = o['pet-glasses'] || '';
        const glasses = IMG[gl] ? over(IMG[gl]) : GLASSES[gl] ? lift('pet-glasses', XF[gl] || SLOT_XF['pet-glasses'], fillI(GLASSES[gl])) : '';
        const hatId = o['pet-hat'] || '';
        const hat = IMG[hatId] ? over(IMG[hatId]) : HATS[hatId] ? lift('pet-hat', HAT_AT[hatId] || SLOT_XF['pet-hat'], fillI(HATS[hatId])) : '';
        const pet = `<g class="nxp-body">
            <ellipse cx="118.5" cy="211" rx="40" ry="5" fill="#000" opacity=".18"/>
            ${layer(base)}${base === BASE ? BLINK : ''}
        </g>${scarf}${glasses}${hat}`;
        const defs = `<defs><linearGradient id="${i}cap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5D67F8"/><stop offset="1" stop-color="#2a2f9a"/></linearGradient>
            <linearGradient id="${i}ski" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd84a"/><stop offset=".5" stop-color="#ff7a59"/><stop offset="1" stop-color="#c2185b"/></linearGradient>
            <linearGradient id="${i}rb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFD43B"/><stop offset=".33" stop-color="#FF6584"/><stop offset=".66" stop-color="#A879FF"/><stop offset="1" stop-color="#3DE0F5"/></linearGradient>
            <clipPath id="${i}in"><path d="${DOME_IN}"/></clipPath></defs>`;
        if (!opts.scene) {
            // Con un sombrero o accesorio en imagen se abre el encuadre hacia arriba (misma proporción) para que no se corte
            const tall = IMG[hatId] || IMG[gl];
            return `<svg class="nx-art nx-pet" viewBox="${tall ? '32 2 176 220' : '44 32 152 190'}" aria-hidden="true" focusable="false">${defs}${cape}${pet}</svg>`;
        }
        const domeId = o['pet-dome'] || '';
        const T = DOMES[domeId];
        if (!T) {
            // Cúpula en imagen (la de la base de datos o la de por defecto)
            const D = DOME_PNG[domeId] || DOME_IMG;
            return `<svg class="nx-art nx-scene" viewBox="100 0 1054 1254" aria-hidden="true" focusable="false">${defs}
                <image href="${D.back}" width="1254" height="1254"/>
                <g transform="${NEST[domeId] ? nestTf(NEST[domeId]) : IN_DOME}">${cape}<g class="nxp-float">${pet}</g></g>
                ${D.front ? `<image href="${D.front}" width="1254" height="1254"/>` : ''}
            </svg>`;
        }
        const G = T.G, B = T.B;
        const knob = `<rect x="771" y="398" width="70" height="70" rx="14" fill="${G[1]}"/><ellipse cx="806" cy="462" rx="70" ry="16" fill="${G[1]}"/>
                <circle cx="806" cy="380" r="46" fill="${G[0]}"/><path fill="${G[1]}" d="M852 380A46 46 0 0 1 772 411A46 38 0 0 0 852 380Z"/><circle cx="790" cy="364" r="12" fill="#fff"/>`;
        return `<svg class="nx-art nx-scene" viewBox="4 40 236 244" aria-hidden="true" focusable="false">${defs}
            <g transform="scale(${K})">
                <ellipse cx="810" cy="1848" rx="760" ry="28" fill="#000" opacity=".22"/>
                <path fill="${B[0]}" d="M110 1570H1510L1580 1790H40Z"/>
                <ellipse cx="810" cy="1790" rx="770" ry="72" fill="${B[0]}"/>
                <ellipse cx="806" cy="1572" rx="700" ry="100" fill="${B[1]}"/>
                <rect x="201" y="1396" width="1210" height="194" fill="${B[0]}"/>
                <ellipse cx="806" cy="1590" rx="605" ry="62" fill="${B[0]}"/>
                ${T.base ? T.base(i) : ''}
                ${T.knob ? '' : knob}
                <path fill="${G[0]}" d="M214 1396L226 790C232 560 420 462 806 462C1192 462 1380 560 1386 790L1398 1396Z"/>
                <path fill="${G[1]}" d="M1238 540C1334 593 1383 675 1386 790L1398 1396H1352L1342 800C1338 680 1300 600 1238 540Z"/>
                <path fill="${G[2]}" d="${DOME_IN}"/>
                <path fill="${G[3]}" d="M1197 572C1278 622 1315 696 1318 798L1328 1396H1288L1280 808C1278 700 1250 620 1197 572Z"/>
                ${T.back ? `<g clip-path="url(#${i}in)">${T.back(i)}</g>` : ''}
                <ellipse cx="806" cy="1396" rx="606" ry="102" fill="${B[2]}"/>
                <ellipse cx="806" cy="1400" rx="586" ry="92" fill="${B[3]}"/>
                <ellipse cx="806" cy="1388" rx="415" ry="96" fill="${B[4]}"/>
                ${T.floor ? T.floor(i) : ''}
            </g>
            <g transform="translate(118.5 211) scale(.9) translate(-118.5 -211)">${cape}<g class="nxp-float">${pet}</g></g>
            <g transform="scale(${K})">
                <path fill="#fff" d="M300 1120L306 800C310 660 380 586 500 548C410 600 352 690 348 800L342 1120A21 21 0 0 1 300 1120Z" opacity=".9"/>
                <circle cx="322" cy="1180" r="21" fill="#fff" opacity=".9"/>
                <path fill="#fff" d="M620 536C700 522 760 520 820 520A14 14 0 0 1 820 548C760 548 700 550 626 562A13 13 0 0 1 620 536Z"/>
                <rect x="1262" y="860" width="18" height="230" rx="9" fill="#fff" opacity=".9"/>
                <circle cx="1271" cy="1124" r="9" fill="#fff"/>
                <path fill="#fff" d="M257 1439A606 102 0 0 0 503 1484L513 1480A586 92 0 0 1 275 1439Z"/>
                ${T.front ? T.front(i) : ''}
                ${T.knob ? T.knob(i) : ''}
            </g>
        </svg>`;
    }

    /** Cúpulas y prendas registradas (desde la base de datos). */
    nexito.list = () => ({ HATS: [...new Set([...Object.keys(HATS), ...Object.keys(IMG).filter(k => KIND[k] === 'pet-hat')])], GLASSES: [...new Set([...Object.keys(GLASSES), ...Object.keys(IMG).filter(k => KIND[k] === 'pet-glasses')])],
        WEAR: [...new Set([...Object.keys(SCARF), ...Object.keys(IMG).filter(k => KIND[k] === 'pet-scarf')])], DOMES: [...Object.keys(DOMES), ...Object.keys(DOME_PNG)] });
    const KIND = {};

    // ── Registro desde el catálogo de la base de datos ─────
    const SLOT = { 'pet-hat': [70, 6, 100, 84], 'pet-glasses': [62, 100, 116, 56], 'pet-scarf': [74, 148, 92, 60] };
    const IMG_OK = /^(?:data:image\/(?:png|webp|jpeg|gif);base64,[A-Za-z0-9+/]+=*|https:\/\/[A-Za-z0-9._~:/?#@!$&()*+,;=%-]{4,400})$/;
    const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? m[1] : ''; };
    /** Contenido de la raíz <svg> y sus atributos. */
    function svgParts(text) {
        const open = String(text || '').match(/<svg\b[^>]*>/);
        if (!open) return null;
        const start = text.indexOf(open[0]) + open[0].length, end = text.lastIndexOf('</svg>');
        return { root: open[0], body: text.slice(start, end > start ? end : text.length) };
    }
    /** Grupos <g data-part="…"> de una cúpula (con sus <g> anidados). */
    function domeParts(body) {
        const out = {}, re = /<g\b[^>]*\sdata-part="(back|floor|front|knob|base)"[^>]*>/g;
        let m;
        while ((m = re.exec(body))) {
            let depth = 1, k = m.index + m[0].length;
            const tag = /<(\/?)g\b[^>]*?(\/?)>/g; tag.lastIndex = k;
            let n;
            while (depth && (n = tag.exec(body))) { if (n[1]) depth--; else if (!n[2]) depth++; if (!depth) { out[m[1]] = body.slice(k, n.index); re.lastIndex = tag.lastIndex; } }
        }
        return out;
    }
    const fill = (s) => (i) => s.split('{i}').join(i);
    /** Olvida todo lo registrado (al recibir un catálogo nuevo). */
    /** Alto extra del lienzo de sombreros y accesorios (640 × 960): el panel lo mira para saber si esta web ya lo entiende. */
    nexito.overTop = OVER_TOP;
    /** Sitio de Nexito en las cúpulas en imagen (el panel lo usa al ajustar una cúpula). */
    nexito.NEST_DEFAULT = NEST_DEFAULT;
    nexito.clear = () => {
        for (const o of [HATS, GLASSES, SCARF, XF, HAT_AT, IMG, DOME_PNG, KIND, DOMES, NEST]) for (const k of Object.keys(o)) delete o[k];
        BACK_WEAR.clear();
    };
    /** Registra una prenda o cúpula: con su imagen (WebP) o su SVG de la base de datos. */
    nexito.register = (it, svgText = '') => {
        if (!it || !it.id) return;
        // Imagen subida desde el panel (WebP en la base de datos): manda sobre el SVG
        const url = (name, sha) => /^[0-9a-f]{40}$/.test(sha || '') && Nexus.backend && Nexus.backend.url ? Nexus.backend.url(`/nximg/${name}.webp?v=${sha}`) : '';
        // (imgUrl / imgFrontUrl: vista previa del panel, con la imagen aún sin guardar)
        const own = it.imgUrl || url(it.id, it.img);
        if (own) {
            KIND[it.id] = it.kind;
            // Con imagen ya no vale su dibujo SVG anterior (p. ej. la vista previa del panel tras subir un PNG)
            for (const o of [HATS, GLASSES, SCARF, XF, HAT_AT, DOMES]) delete o[it.id];
            BACK_WEAR.delete(it.id);
            if (it.kind === 'pet-dome') {
                DOME_PNG[it.id] = { back: own, front: it.imgFrontUrl || url(it.id + '-front', it.imgFront) };
                const n = it.nest;
                if (n && [n.x, n.y, n.s].every(Number.isFinite) && n.s > 0) NEST[it.id] = { x: +n.x, y: +n.y, s: +n.s }; else delete NEST[it.id];
            }
            else IMG[it.id] = own;
            return;
        }
        const p = svgText ? svgParts(svgText) : null;
        if (SLOT[it.kind]) {
            let body = '';
            if (p) body = p.body;
            else if (it.image && IMG_OK.test(it.image)) {
                const [x, y, w, h] = SLOT[it.kind], f = it.fit || {}, s = f.s || 1;
                const cx = x + w / 2 + (f.x || 0), cy = y + h / 2 + (f.y || 0);
                body = `<image href="${it.image}" x="${cx - w * s / 2}" y="${cy - h * s / 2}" width="${w * s}" height="${h * s}" preserveAspectRatio="xMidYMid meet"/>`;
            }
            if (!body) return;
            const tf = p ? attr(p.root, 'data-transform') : '';
            if (it.kind === 'pet-hat') { HATS[it.id] = body; if (tf) HAT_AT[it.id] = tf; }
            else if (it.kind === 'pet-glasses') { GLASSES[it.id] = body; if (tf) XF[it.id] = tf; }
            else { SCARF[it.id] = body; if (tf) XF[it.id] = tf; if (p && attr(p.root, 'data-layer') === 'back') BACK_WEAR.add(it.id); }
        } else if (it.kind === 'pet-dome') {
            const d = it.dome || {}, c = Array.isArray(it.colors) ? it.colors : [];
            const G = d.glass && d.glass.length === 4 ? d.glass : c.length >= 5 ? [c[0], c[0], c[1], c[1]] : DOME_DEFAULT.G;
            const B = d.base && d.base.length === 5 ? d.base : c.length >= 5 ? [c[2], c[3], c[4], c[4], c[2]] : DOME_DEFAULT.B;
            const T = { G, B };
            if (p) for (const [k, v] of Object.entries(domeParts(p.body))) T[k] = fill(v);
            if (!T.back && it.image && IMG_OK.test(it.image)) T.back = () => `<image href="${it.image}" x="252" y="500" width="1076" height="900" preserveAspectRatio="xMidYMid slice"/>`;
            DOMES[it.id] = T;
        }
    };

    Nexus.ui.art = { trophy, target, chest, nexito };
})();
