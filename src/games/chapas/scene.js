/* ============================================================
   NEXUS ARCADE · games/chapas/scene.js
   El estadio y las piezas de Fútbol chapas, dibujados en canvas.
   Lo fijo (gradas, vallas luminosas, césped, líneas, porterías) se
   pinta una vez por tamaño en dos capas: `base`, debajo de las
   chapas, y `top` (la red), encima del balón. Las chapas y su
   sombra también son imágenes guardadas por equipo y tamaño.
   Todo se dibuja en unidades del lienzo ya derecho: en vertical el
   campo se gira, pero la luz, los letreros y los escudos no.
   ============================================================ */
import { chapasLogic as L } from './logic.js';

const { W, H, RC, RB, GD, GY0, GY1, MID_X, MID_Y } = L;
const TAU = Math.PI * 2;

/** Aclara (k > 0) u oscurece (k < 0) un color #rrggbb. */
export function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16), ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    const out = ch.map(c => Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k)));
    return `rgb(${out[0]}, ${out[1]}, ${out[2]})`;
}
/** Color #rrggbb con transparencia. */
export function alpha(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }
const seeded = (seed) => { let a = seed; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; };
const grad = (ctx, x0, y0, x1, y1, stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
const glow = (ctx, x, y, r, c0, c1) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c0); g.addColorStop(1, c1); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };

export class Stadium {
    /** v: { lw, lh, mx, my, vertical, scale }; teams: los dos equipos (para los colores del estadio). */
    prepare(v, teams) {
        const key = [v.lw, v.lh, v.mx, v.my, v.vertical, v.scale.toFixed(3), teams[0].id, teams[1].id].join();
        if (key === this.key) return;
        this.key = key; this.v = v; this.teams = teams;
        const layer = (name, paint) => {
            const c = this[name] || (this[name] = document.createElement('canvas'));
            c.width = Math.max(1, Math.round(v.lw * v.scale)); c.height = Math.max(1, Math.round(v.lh * v.scale));
            const ctx = c.getContext('2d'); ctx.setTransform(v.scale, 0, 0, v.scale, 0, 0); paint(ctx);
        };
        layer('base', (ctx) => this.paintBase(ctx)); layer('top', (ctx) => this.paintTop(ctx));
    }
    /** Pasa a coordenadas del campo (0–W, 0–H). */
    toField(ctx) {
        const { mx, my, vertical } = this.v;
        if (vertical) { ctx.translate(0, W + mx * 2); ctx.rotate(-Math.PI / 2); }
        ctx.translate(mx, my);
    }
    /** El campo en el lienzo: { x, y, w, h } (derecho). */
    rect() { const { mx, my, vertical } = this.v; return vertical ? { x: my, y: mx, w: H, h: W } : { x: mx, y: my, w: W, h: H }; }

    paintBase(ctx) {
        const { lw, lh, vertical } = this.v, F = this.rect(), r = seeded(911), [A, B] = this.teams;
        // Noche alrededor
        ctx.fillStyle = grad(ctx, 0, 0, 0, lh, [[0, '#0b1026'], [0.5, '#070a18'], [1, '#0b1026']]); ctx.fillRect(0, 0, lw, lh);
        const ends = GD + 8, sides = Math.min(vertical ? F.x : F.y, 40) < 30 ? 4 : 12, th = 15;
        // Margen de césped oscuro (P) y valla luminosa pegada a él
        const px = vertical ? sides : ends, py = vertical ? ends : sides;
        const P = { x: F.x - px, y: F.y - py, w: F.w + px * 2, h: F.h + py * 2 };
        this.stands(ctx, P, th, r);
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 24 * this.v.scale; ctx.fillStyle = '#0a2415'; ctx.fillRect(P.x - th, P.y - th, P.w + th * 2, P.h + th * 2); ctx.restore();
        ctx.fillStyle = '#123f22'; ctx.fillRect(P.x, P.y, P.w, P.h);
        this.boards(ctx, P, th);

        // ── Césped (en coordenadas del campo) ──
        ctx.save(); this.toField(ctx);
        const n = 14;
        for (let k = 0; k < n; k++) { ctx.fillStyle = k % 2 ? '#1f7a38' : '#2a9147'; ctx.fillRect(k * W / n, 0, W / n + 0.6, H); }
        for (let k = 0; k < 8; k++) { ctx.fillStyle = k % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,20,10,.05)'; ctx.fillRect(0, k * H / 8, W, H / 8); }
        // Briznas: miles de trazos cortos, claros y oscuros
        const blades = (count, a) => { for (const [c, m] of [['200,255,170', 1], ['0,26,10', 1.6]]) { ctx.strokeStyle = `rgba(${c},${a * m})`; ctx.lineWidth = 0.9; ctx.beginPath(); for (let i = 0; i < count; i++) { const x = r() * W, y = r() * H, q = 3 + r() * 5, t = r() * TAU; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } ctx.stroke(); } };
        blades(5200, 0.085);
        // Zonas gastadas: áreas pequeñas y centro
        for (const [x, y, rx, ry, a] of [[34, MID_Y, 70, 90, 0.26], [W - 34, MID_Y, 70, 90, 0.26], [MID_X, MID_Y, 74, 60, 0.16], [118, MID_Y, 26, 22, 0.2], [W - 118, MID_Y, 26, 22, 0.2]]) {
            ctx.save(); ctx.translate(x, y); ctx.scale(rx, ry); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(150,128,66,${a})`); g.addColorStop(1, 'rgba(150,128,66,0)'); ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2); ctx.restore();
        }
        // Rombo de Nexus segado en el círculo central
        ctx.save(); ctx.translate(MID_X, MID_Y); ctx.rotate(Math.PI / 4); ctx.fillStyle = 'rgba(190,255,190,.07)'; ctx.beginPath(); ctx.roundRect(-44, -44, 88, 88, 12); ctx.roundRect(-17, -17, 34, 34, 5); ctx.fill('evenodd'); ctx.restore();
        this.lines(ctx);
        // Briznas por encima de la cal, para que las líneas estén «en» el césped
        blades(2600, 0.07);
        // Luz de los focos y penumbra en los bordes
        ctx.globalCompositeOperation = 'screen';
        for (const [x, y] of [[W * 0.24, H * 0.24], [W * 0.76, H * 0.24], [W * 0.24, H * 0.76], [W * 0.76, H * 0.76]]) glow(ctx, x, y, 330, 'rgba(120,180,110,.3)', 'rgba(120,180,110,0)');
        ctx.globalCompositeOperation = 'source-over';
        // Tinte del equipo que defiende cada portería
        for (const [x, t, d] of [[0, A, 1], [W, B, -1]]) { ctx.fillStyle = grad(ctx, x, 0, x + d * 210, 0, [[0, alpha(t.c1, 0.19)], [1, alpha(t.c1, 0)]]); ctx.fillRect(Math.min(x, x + d * 210), 0, 210, H); }
        const v = ctx.createRadialGradient(MID_X, MID_Y, 260, MID_X, MID_Y, 640); v.addColorStop(0, 'rgba(0,10,20,0)'); v.addColorStop(1, 'rgba(0,8,24,.36)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
        this.goals(ctx, false);
        ctx.restore();
    }

    /** Gradas llenas de gente a los lados que tengan sitio. */
    stands(ctx, P, th, r) {
        const { lw, lh } = this.v, [A, B] = this.teams, x0 = P.x - th, y0 = P.y - th, x1 = P.x + P.w + th, y1 = P.y + P.h + th;
        const crowd = [A.c1, A.c2, B.c1, B.c2, '#8b93b8', '#4a5279', '#c9cfe8', '#2c3358'], step = 11;
        const deep = Math.max(x0, y0, 60);
        for (let y = step / 2; y < lh; y += step) for (let x = step / 2; x < lw; x += step) {
            const d = Math.max(x0 - x, x - x1, y0 - y, y - y1);          // lo lejos que está del campo
            if (d < 7) continue;
            const f = 1 - Math.min(1, d / (deep + 40)), jx = (r() - 0.5) * 3.4, jy = (r() - 0.5) * 3.4;
            if (Math.floor(d / 66) !== Math.floor((d + step) / 66) || r() < 0.07) continue;                             // pasillos y asientos vacíos
            // Cada afición, detrás de su portería
            const mine = this.v.vertical ? y > lh / 2 : x < lw / 2, q = r(), c = q < 0.42 ? (mine ? A.c1 : B.c1) : q < 0.6 ? (mine ? A.c2 : B.c2) : crowd[4 + Math.floor(r() * 4)];
            ctx.globalAlpha = 0.2 + f * 0.42; ctx.fillStyle = shade(c, -0.25); ctx.beginPath(); ctx.arc(x + jx, y + jy + 1.6, 4.4, 0, TAU); ctx.fill();
            ctx.globalAlpha = 0.24 + f * 0.4; ctx.fillStyle = ['#e8b98f', '#c98f63', '#8a5a3c', '#f1cda8'][Math.floor(r() * 4)]; ctx.beginPath(); ctx.arc(x + jx, y + jy - 1.6, 2.3, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
        // Flashes de cámaras
        for (let i = 0; i < 26; i++) { const x = r() * lw, y = r() * lh; if (Math.max(x0 - x, x - x1, y0 - y, y - y1) > 12) glow(ctx, x, y, 7 + r() * 7, 'rgba(230,240,255,.85)', 'rgba(230,240,255,0)'); }
        // Penumbra hacia fuera
        for (const [a, b, c, d, w, h, x, y] of [[0, 0, 0, y0, lw, y0, 0, 0], [0, lh, 0, y1, lw, lh - y1, 0, y1], [0, 0, x0, 0, x0, lh, 0, 0], [lw, 0, x1, 0, lw - x1, lh, x1, 0]]) if (w > 0 && h > 0) { ctx.fillStyle = grad(ctx, a, b, c, d, [[0, 'rgba(4,6,18,.72)'], [1, 'rgba(4,6,18,0)']]); ctx.fillRect(x, y, w, h); }
    }

    /** Vallas luminosas alrededor del campo, con el texto siempre derecho o hacia arriba. */
    boards(ctx, P, th) {
        const [A, B] = this.teams, { vertical } = this.v;
        const word = (x, y, w, h, text, c, turn) => {
            const g = turn ? grad(ctx, x, y, x, y + h, [[0, shade(c, -0.62)], [0.5, shade(c, -0.3)], [1, shade(c, -0.62)]]) : grad(ctx, x, y, x + w, y, [[0, shade(c, -0.62)], [0.5, shade(c, -0.3)], [1, shade(c, -0.62)]]);
            ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
            ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x + w / 2, y + h / 2); if (turn) ctx.rotate(-Math.PI / 2);
            ctx.font = `800 ${th * 0.72}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; try { ctx.letterSpacing = '2.5px'; } catch (e) { /* no lo tiene */ }
            ctx.shadowColor = '#fff'; ctx.shadowBlur = 5 * this.v.scale; ctx.fillStyle = 'rgba(255,255,255,.94)'; ctx.fillText(text, 1, 0.6); ctx.restore();
            // Trama de luces y reflejo
            ctx.fillStyle = 'rgba(0,0,0,.16)'; if (turn) for (let q = x; q < x + w; q += 2.4) ctx.fillRect(q, y, 0.8, h); else for (let q = y; q < y + h; q += 2.4) ctx.fillRect(x, q, w, 0.8);
        };
        const row = (x, y, len, turn, set) => { const n = Math.max(1, Math.round(len / 235)), q = len / n; for (let k = 0; k < n; k++) { const [t, c] = set[k % set.length]; word(turn ? x : x + k * q + 1, turn ? y + k * q + 1 : y, turn ? th : q - 2, turn ? q - 2 : th, t, c, turn); } };
        const sidesTxt = [['NEXUS ARCADE', '#4f5bf5'], ['FÚTBOL CHAPAS', '#0f9d58'], [A.name.toUpperCase(), A.c1], [B.name.toUpperCase(), B.c1]];
        const e0 = [[B.name.toUpperCase(), B.c1], ['NEXUS ARCADE', '#4f5bf5']], e1 = [[A.name.toUpperCase(), A.c1], ['NEXUS ARCADE', '#4f5bf5']];
        row(P.x, P.y - th, P.w, false, vertical ? e0 : sidesTxt); row(P.x, P.y + P.h, P.w, false, vertical ? e1 : sidesTxt.slice().reverse());
        row(P.x - th, P.y, P.h, true, vertical ? sidesTxt : e1); row(P.x + P.w, P.y, P.h, true, vertical ? sidesTxt.slice().reverse() : e0);
        // Resplandor de las vallas sobre el césped
        const s = 20; for (const [x, y, w, h, a, b, c, d] of [[P.x, P.y, P.w, s, 0, P.y, 0, P.y + s], [P.x, P.y + P.h - s, P.w, s, 0, P.y + P.h, 0, P.y + P.h - s], [P.x, P.y, s, P.h, P.x, 0, P.x + s, 0], [P.x + P.w - s, P.y, s, P.h, P.x + P.w, 0, P.x + P.w - s, 0]]) { ctx.fillStyle = grad(ctx, a, b, c, d, [[0, 'rgba(150,170,255,.2)'], [1, 'rgba(150,170,255,0)']]); ctx.fillRect(x, y, w, h); }
    }

    lines(ctx) {
        const draw = () => {
            ctx.strokeRect(1.5, 1.5, W - 3, H - 3);
            ctx.beginPath(); ctx.moveTo(MID_X, 0); ctx.lineTo(MID_X, H); ctx.stroke();
            ctx.beginPath(); ctx.arc(MID_X, MID_Y, L.CIRCLE, 0, TAU); ctx.stroke();
            ctx.beginPath(); ctx.arc(MID_X, MID_Y, 5, 0, TAU); ctx.fill();
            for (const s of [0, 1]) {
                const x0 = s ? W : 0, d = s ? -1 : 1, pa = Math.acos(45 / 80);
                ctx.strokeRect(Math.min(x0, x0 + d * 160), MID_Y - 165, 160, 330); ctx.strokeRect(Math.min(x0, x0 + d * 60), MID_Y - 112, 60, 224);
                ctx.beginPath(); ctx.arc(x0 + d * 115, MID_Y, 4, 0, TAU); ctx.fill();
                ctx.beginPath(); if (s) ctx.arc(W - 115, MID_Y, 80, Math.PI - pa, Math.PI + pa); else ctx.arc(115, MID_Y, 80, -pa, pa); ctx.stroke();
                for (const y of [0, H]) { const a0 = s ? (y ? Math.PI : Math.PI / 2) : (y ? Math.PI * 1.5 : 0); ctx.beginPath(); ctx.arc(x0, y, 16, a0, a0 + Math.PI / 2); ctx.stroke(); }
            }
        };
        ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(255,255,255,.09)'; ctx.fillStyle = 'rgba(255,255,255,.09)'; draw();
        ctx.lineWidth = 3.2; ctx.strokeStyle = 'rgba(246,252,244,.86)'; ctx.fillStyle = 'rgba(246,252,244,.9)'; draw();
    }

    /** Porterías: el suelo y la sombra debajo; la red y los postes, encima del balón. */
    goals(ctx, top) {
        for (const s of [0, 1]) {
            const gx = s ? W : 0, d = s ? 1 : -1, bx = gx + d * GD, x0 = Math.min(gx, bx), gh = GY1 - GY0;
            if (!top) {
                ctx.fillStyle = '#17582c'; ctx.fillRect(x0, GY0, GD, gh);
                ctx.fillStyle = grad(ctx, gx, 0, bx, 0, [[0, 'rgba(0,10,20,.12)'], [1, 'rgba(0,10,20,.62)']]); ctx.fillRect(x0, GY0, GD, gh);
                ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(Math.min(gx, gx - d * 9), GY0 + 3, 9, gh - 6);
                continue;
            }
            // Red en rombos, más cerrada hacia el fondo
            ctx.save(); ctx.beginPath(); ctx.rect(x0, GY0, GD, gh); ctx.clip();
            ctx.strokeStyle = 'rgba(255,255,255,.42)'; ctx.lineWidth = 0.9; ctx.beginPath();
            for (let y = GY0 - GD; y < GY1 + GD; y += 9) { ctx.moveTo(x0, y); ctx.lineTo(x0 + GD, y + GD); ctx.moveTo(x0, y + GD); ctx.lineTo(x0 + GD, y); }
            ctx.stroke();
            ctx.fillStyle = grad(ctx, gx, 0, bx, 0, [[0, 'rgba(255,255,255,.02)'], [1, 'rgba(255,255,255,.18)']]); ctx.fillRect(x0, GY0, GD, gh); ctx.restore();
            // Bastidor de atrás y postes
            const tube = (w, c, ox = 0, oy = 0) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(gx + ox, GY0 + oy); ctx.lineTo(bx + ox, GY0 + oy); ctx.lineTo(bx + ox, GY1 + oy); ctx.lineTo(gx + ox, GY1 + oy); ctx.stroke(); };
            ctx.lineJoin = 'round'; ctx.lineCap = 'round'; tube(5, 'rgba(0,0,0,.4)', 2, 3); tube(4.4, '#9aa6bd'); tube(1.8, '#eef3fb');
            ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.moveTo(gx + 2, GY0 + 4); ctx.lineTo(gx + 2, GY1 + 4); ctx.stroke();
            ctx.lineWidth = 7; ctx.strokeStyle = '#b8c3d8'; ctx.beginPath(); ctx.moveTo(gx, GY0); ctx.lineTo(gx, GY1); ctx.stroke(); ctx.lineWidth = 3.4; ctx.strokeStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(gx - 0.8, GY0); ctx.lineTo(gx - 0.8, GY1); ctx.stroke();
            for (const y of [GY0, GY1]) { const g = ctx.createRadialGradient(gx - 2, y - 2, 0.5, gx, y, 7); g.addColorStop(0, '#fff'); g.addColorStop(0.6, '#dfe6f2'); g.addColorStop(1, '#8c98b0'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(gx, y, 7, 0, TAU); ctx.fill(); }
            ctx.lineCap = 'butt';
        }
    }
    paintTop(ctx) { ctx.save(); this.toField(ctx); this.goals(ctx, true); ctx.restore(); }
}

// ── Chapas ──────────────────────────────────────────────
const PAD = 12, SIZE = (RC + PAD) * 2, cache = new Map();
/** La chapa de un equipo como imagen (con su sombra), a `scale` píxeles por unidad. */
export function capSprite(t, scale, flat = false) {
    const key = t.id + ':' + scale.toFixed(2) + (flat ? 'f' : '');
    let c = cache.get(key);
    if (!c) {
        if (cache.size > 60) cache.clear();
        c = document.createElement('canvas'); c.width = c.height = Math.ceil(SIZE * scale);
        const ctx = c.getContext('2d'); ctx.scale(scale, scale); ctx.translate(RC + PAD, RC + PAD); paintCap(ctx, t, flat);
        cache.set(key, c);
    }
    return c;
}
export function drawCap(ctx, x, y, t, scale) { ctx.drawImage(capSprite(t, scale), x - RC - PAD, y - RC - PAD, SIZE, SIZE); }

/** Chapón de botella: faldón dentado de metal, borde pulido, esmalte con el color del equipo y escudo en relieve. */
function paintCap(ctx, t, flat) {
    const R = RC, teeth = 21;
    const skirt = (r, amp, oy) => { ctx.beginPath(); for (let i = 0; i <= teeth * 8; i++) { const a = i / (teeth * 8) * TAU, q = r + Math.cos(a * teeth) * amp; ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q + oy); } ctx.closePath(); };
    if (!flat) { const g = ctx.createRadialGradient(3, 6, R * 0.6, 3, 6, R + 9); g.addColorStop(0, 'rgba(0,6,14,.62)'); g.addColorStop(0.65, 'rgba(0,6,14,.4)'); g.addColorStop(1, 'rgba(0,6,14,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(3, 6, R + 9, 0, TAU); ctx.fill(); }
    // Faldón: canto oscuro y dientes de metal teñido
    for (let k = 4; k >= 1; k--) { ctx.fillStyle = shade(t.c1, -0.72 + (4 - k) * 0.07); skirt(R - 0.9, 1.1, k); ctx.fill(); }
    const metal = (r) => {
        if (!ctx.createConicGradient) return grad(ctx, -r, -r, r, r, [[0, '#ffffff'], [0.5, '#7d889e'], [1, '#e2e8f3']]);
        const g = ctx.createConicGradient(-0.9, 0, 0); [[0, '#f8fbff'], [0.12, '#8e9ab2'], [0.27, '#e9eef8'], [0.4, '#67728a'], [0.52, '#f1f5fd'], [0.66, '#7d89a2'], [0.8, '#dde4f1'], [0.9, '#8994ab'], [1, '#f8fbff']].forEach(([o, c]) => g.addColorStop(o, c)); return g;
    };
    ctx.fillStyle = metal(R); skirt(R - 0.9, 1.1, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(10,14,34,.42)'; ctx.lineWidth = 0.7; ctx.beginPath(); for (let i = 0; i < teeth; i++) { const a = (i + 0.5) / teeth * TAU; ctx.moveTo(Math.cos(a) * (R - 4.6), Math.sin(a) * (R - 4.6)); ctx.lineTo(Math.cos(a) * (R - 1.6), Math.sin(a) * (R - 1.6)); } ctx.stroke();
    // Esmalte
    ctx.fillStyle = shade(t.c1, -0.6); ctx.beginPath(); ctx.arc(0, 0, R - 4.2, 0, TAU); ctx.fill();
    let g = ctx.createRadialGradient(-R * 0.3, -R * 0.4, 1, 0, 0, R - 5); g.addColorStop(0, shade(t.c1, 0.34)); g.addColorStop(0.55, t.c1); g.addColorStop(1, shade(t.c1, -0.42));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0.3, R - 5, 0, TAU); ctx.fill();
    // Vetas finas del metal bajo el esmalte
    ctx.lineWidth = 0.35; for (let q = 3; q < R - 6; q += 1.5) { ctx.strokeStyle = `rgba(255,255,255,${q % 3 ? 0.05 : 0.1})`; ctx.beginPath(); ctx.arc(0, 0, q, 0, TAU); ctx.stroke(); }
    // Aro del segundo color, hundido
    ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(0,0,0,.42)'; ctx.beginPath(); ctx.arc(0, 0.9, R - 7.6, 0, TAU); ctx.stroke();
    ctx.lineWidth = 1.7; ctx.strokeStyle = t.c2; ctx.beginPath(); ctx.arc(0, 0, R - 7.6, 0, TAU); ctx.stroke();
    // Escudo en relieve
    const s = R * 0.5;
    ctx.save(); ctx.translate(0.5, 1.5); ctx.globalAlpha = 0.5; emblem(ctx, t.sym, s, '#000000'); ctx.restore();
    ctx.save(); ctx.translate(-0.4, -0.6); ctx.globalAlpha = 0.75; emblem(ctx, t.sym, s, shade(t.c2, 0.7)); ctx.restore();
    emblem(ctx, t.sym, s, grad(ctx, 0, -s, 0, s, [[0, shade(t.c2, 0.28)], [1, shade(t.c2, -0.2)]]));
    // Brillo del barniz: media luna arriba, filo de luz y reflejo abajo
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R - 5, 0, TAU); ctx.clip();
    ctx.fillStyle = grad(ctx, 0, -R, 0, R * 0.1, [[0, 'rgba(255,255,255,.52)'], [1, 'rgba(255,255,255,.03)']]); ctx.beginPath(); ctx.ellipse(-2, -R * 0.62, R * 0.86, R * 0.52, -0.16, 0, TAU); ctx.fill();
    g = ctx.createRadialGradient(R * 0.3, R * 0.75, 0, R * 0.3, R * 0.75, R * 0.6); g.addColorStop(0, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(-R, -R, R * 2, R * 2); ctx.restore();
    ctx.lineCap = 'round'; ctx.lineWidth = 1.1; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(0, 0, R - 4.6, Math.PI * 1.08, Math.PI * 1.5); ctx.stroke();
}
/** Escudo de un equipo centrado en (0, 0). */
function emblem(ctx, sym, s, fill) {
    ctx.fillStyle = fill; ctx.strokeStyle = fill; ctx.beginPath();
    if (sym === 'bolt') { [[0.15, -1], [-0.55, 0.12], [-0.02, 0.12], [-0.18, 1], [0.58, -0.18], [0.06, -0.18]].forEach(([x, y]) => ctx.lineTo(x * s, y * s)); ctx.closePath(); ctx.fill(); }
    else if (sym === 'flame') {
        ctx.moveTo(0, -s); ctx.bezierCurveTo(s * 0.9, -s * 0.2, s * 0.8, s, 0, s); ctx.bezierCurveTo(-s * 0.8, s, -s * 0.9, -s * 0.1, -s * 0.25, -s * 0.35);
        ctx.bezierCurveTo(-s * 0.2, s * 0.1, s * 0.1, s * 0.1, 0, -s); ctx.fill();
    } else if (sym === 'wave') {
        ctx.lineWidth = s * 0.28; ctx.lineCap = 'round';
        for (const o of [-0.4, 0.3]) { ctx.moveTo(-s * 0.9, o * s); ctx.bezierCurveTo(-s * 0.45, (o - 0.55) * s, -s * 0.05, (o + 0.55) * s, s * 0.4, o * s); ctx.quadraticCurveTo(s * 0.7, (o - 0.3) * s, s * 0.9, o * s); }
        ctx.stroke(); ctx.lineCap = 'butt';
    } else if (sym === 'leaf') {
        ctx.moveTo(-s * 0.85, s * 0.85); ctx.bezierCurveTo(-s, -s * 0.6, s * 0.2, -s, s * 0.85, -s * 0.85); ctx.bezierCurveTo(s, s * 0.2, -s * 0.1, s, -s * 0.85, s * 0.85); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-s * 0.7, s * 0.7); ctx.lineTo(s * 0.55, -s * 0.55); ctx.stroke();
    } else if (sym === 'moon') { ctx.arc(0, 0, s * 0.9, Math.PI * 0.3, Math.PI * 1.7, false); ctx.arc(s * 0.42, -s * 0.05, s * 0.72, Math.PI * 1.45, Math.PI * 0.55, true); ctx.closePath(); ctx.fill(); }
    else { for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? s * 0.42 : s; ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); } ctx.closePath(); ctx.fill(); }
}

// ── Balón ───────────────────────────────────────────────
/** Balón de fútbol que rueda de verdad: los 12 pentágonos giran en 3D con el recorrido. */
export class Ball {
    constructor() {
        const p = (1 + Math.sqrt(5)) / 2, n = Math.hypot(1, p); this.v = [];
        for (const a of [-1, 1]) for (const b of [-p, p]) this.v.push([0, a / n, b / n], [a / n, b / n, 0], [b / n, 0, a / n]);
        this.roll(0.5, 0.9);
    }
    /** Rueda dx, dy unidades (en el lienzo derecho). */
    roll(dx, dy) {
        const d = Math.hypot(dx, dy); if (d < 1e-4) return;
        const a = Math.min(d / RB, 1.2), c = Math.cos(a), s = Math.sin(a), kx = -dy / d, ky = dx / d;     // eje en el plano, perpendicular al avance
        this.v = this.v.map(([x, y, z]) => { const k = (kx * x + ky * y) * (1 - c); return [x * c + ky * z * s + kx * k, y * c - kx * z * s + ky * k, z * c + (kx * y - ky * x) * s]; });
    }
    draw(ctx, x, y) {
        const r = RB; ctx.save(); ctx.translate(x, y);
        let g = ctx.createRadialGradient(2.5, 4.5, r * 0.4, 2.5, 4.5, r + 5); g.addColorStop(0, 'rgba(0,6,14,.6)'); g.addColorStop(1, 'rgba(0,6,14,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(2.5, 4.5, r + 5, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = '#f7f9fd'; ctx.fill(); ctx.save(); ctx.clip();
        // Costuras entre pentágonos vecinos
        ctx.strokeStyle = 'rgba(40,48,72,.55)'; ctx.lineWidth = 0.7; ctx.beginPath();
        for (let i = 0; i < 12; i++) for (let k = i + 1; k < 12; k++) { const a = this.v[i], b = this.v[k]; if (a[2] + b[2] < 0.1 || a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < 0.4) continue; ctx.moveTo(a[0] * r, a[1] * r); ctx.quadraticCurveTo((a[0] + b[0]) * r * 0.59, (a[1] + b[1]) * r * 0.59, b[0] * r, b[1] * r); }
        ctx.stroke();
        ctx.fillStyle = '#171c30';
        for (const c of this.v) {
            if (c[2] < -0.3) continue;
            // Pentágono sobre la esfera, orientado hacia un vecino
            const nb = this.v.find((q) => q !== c && q[0] * c[0] + q[1] * c[1] + q[2] * c[2] > 0.4), dot = nb[0] * c[0] + nb[1] * c[1] + nb[2] * c[2];
            let u = [nb[0] - c[0] * dot, nb[1] - c[1] * dot, nb[2] - c[2] * dot]; const m = Math.hypot(...u); u = u.map((q) => q / m);
            const w = [c[1] * u[2] - c[2] * u[1], c[2] * u[0] - c[0] * u[2]];
            ctx.beginPath(); for (let k = 0; k < 5; k++) { const a = k * TAU / 5, ca = Math.cos(a) * 0.36, sa = Math.sin(a) * 0.36; ctx.lineTo((c[0] * 0.93 + u[0] * ca + w[0] * sa) * r, (c[1] * 0.93 + u[1] * ca + w[1] * sa) * r); } ctx.closePath(); ctx.fill();
        }
        ctx.restore();
        g = ctx.createRadialGradient(-r * 0.38, -r * 0.45, r * 0.05, 0, 0, r * 1.04); g.addColorStop(0, 'rgba(255,255,255,.85)'); g.addColorStop(0.32, 'rgba(255,255,255,.08)'); g.addColorStop(0.7, 'rgba(12,18,48,.12)'); g.addColorStop(1, 'rgba(12,18,48,.62)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.restore();
    }
}
