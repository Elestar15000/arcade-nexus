/* ============================================================
   NEXUS ARCADE · games/volleyball/scene.js
   La playa: fondo fijo (se pinta una vez por tamaño) y lo que se
   mueve encima (nubes, velero, destellos del mar, gaviotas,
   antorchas), la red, la bola y las sombras. Todo dibujado a mano
   en canvas. Las medidas son las de la pista (logic.js); el lienzo
   puede ser más ancho que ella: `ox` es dónde empieza la pista.
   ============================================================ */

const TAU = Math.PI * 2;

/** Los tres ambientes: día, atardecer y noche. */
export const SCENES = {
    day: {
        sky: ['#1583d6', '#4fb4ee', '#a9e1fb', '#e9f8ff'], sun: { x: 0.79, y: 92, r: 34, c: '#fffbe0', glow: '255,246,190' },
        cloud: ['255,255,255', '178,214,240'], far: ['#7fb9d6', '#5f9fc4'], sea: ['#1d8fc4', '#20b3c9', '#7fe3d8'], glint: '255,255,255',
        sand: ['#f7dfa6', '#efcb85', '#dcae62'], sandDark: '150,100,40', line: '#2f6bff', trunk: ['#8a5a2f', '#5d3a1c'], leaf: ['#3fae4e', '#1d7a3a', '#0f5429'],
        shade: 0, stars: 0, torch: 0
    },
    sunset: {
        sky: ['#3b1d6e', '#a83279', '#ff7a4f', '#ffd27a'], sun: { x: 0.66, y: 262, r: 50, c: '#fff2c0', glow: '255,190,90' },
        cloud: ['255,196,170', '168,72,120'], far: ['#7b3a78', '#54285f'], sea: ['#6a2f7d', '#c4557a', '#ffb06a'], glint: '255,226,150',
        sand: ['#f0b98a', '#d99468', '#a9644c'], sandDark: '90,30,50', line: '#fff1d6', trunk: ['#4a2340', '#2b1430'], leaf: ['#4a3a5c', '#33204a', '#1f1233'],
        shade: 0.08, stars: 14, torch: 0.7
    },
    night: {
        sky: ['#050a26', '#0e1a4a', '#233a7c', '#48619f'], sun: { x: 0.76, y: 96, r: 30, c: '#f4f7ff', glow: '170,200,255', moon: true },
        cloud: ['120,142,200', '46,62,118'], far: ['#1a2b5e', '#122049'], sea: ['#0c1f55', '#15408a', '#2f74b8'], glint: '190,220,255',
        sand: ['#a5946f', '#84744f', '#564a38'], sandDark: '10,14,40', line: '#7df2ff', trunk: ['#3a2c3f', '#1b1428'], leaf: ['#1f5a5a', '#123f49', '#0a2735'],
        shade: 0.16, stars: 90, torch: 1
    }
};

const seeded = (seed) => { let a = seed; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; };
const grad = (ctx, x0, y0, x1, y1, stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => g.addColorStop(Array.isArray(c) ? c[0] : i / (stops.length - 1), Array.isArray(c) ? c[1] : c)); return g; };
const blob = (ctx, x, y, rx, ry) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill(); };

const HORIZON = 306, SHORE = 398;

export class Scene {
    constructor(L) { this.L = L; this.id = 'day'; this.clouds = []; this.gulls = []; }

    /** Pinta el fondo fijo para un lienzo de lw × lh a `scale` píxeles por unidad. */
    prepare(id, lw, lh, scale) {
        this.id = SCENES[id] ? id : 'day'; this.P = SCENES[this.id];
        this.lw = lw; this.lh = lh; this.ox = (lw - this.L.W) / 2;
        // Dos capas fijas: el cielo y el mar (detrás de lo que se mueve) y la arena con todo lo que hay en ella (delante)
        const layer = (key, paint) => {
            const c = this[key] || (this[key] = document.createElement('canvas'));
            c.width = Math.max(1, Math.round(lw * scale)); c.height = Math.max(1, Math.round(lh * scale));
            const ctx = c.getContext('2d');
            ctx.setTransform(scale, 0, 0, scale, 0, 0);
            paint(ctx);
        };
        layer('far', (ctx) => this.paintFar(ctx)); layer('near', (ctx) => this.paintNear(ctx));
        const r = seeded(77);
        this.clouds = Array.from({ length: 5 }, (_, i) => ({ x: (i + r() * 0.7) / 5 * lw * 1.2, y: 34 + r() * 120, s: 0.6 + r() * 0.7, v: 3 + r() * 5, k: i }));
        this.gulls = Array.from({ length: this.id === 'night' ? 0 : 3 }, (_, i) => ({ x: r() * lw, y: 120 + r() * 80, v: 16 + r() * 12, p: r() * TAU, s: 0.7 + r() * 0.5 }));
        this.glints = Array.from({ length: 54 }, () => ({ x: r() * lw, y: HORIZON + 6 + r() ** 1.5 * (SHORE - HORIZON - 16), w: 6 + r() * 20, p: r() * TAU, v: 0.8 + r() * 1.8 }));
        this.sprites = this.clouds.map((k) => this.cloudSprite(k.k));
    }

    paintFar(ctx) {
        const { P, lw } = this, r = seeded(4242);
        // Cielo
        ctx.fillStyle = grad(ctx, 0, 0, 0, HORIZON, P.sky); ctx.fillRect(0, 0, lw, HORIZON + 2);
        for (let i = 0; i < P.stars; i++) { ctx.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.7})`; const s = 0.5 + r() * 1.3; blob(ctx, r() * lw, r() * 210, s, s); }
        // Sol o luna con su halo
        const sx = P.sun.x * lw, sy = P.sun.y;
        for (const [k, a] of [[9, 0.32], [4.2, 0.42], [2, 0.5]]) {
            const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, P.sun.r * k);
            g.addColorStop(0, `rgba(${P.sun.glow},${a})`); g.addColorStop(1, `rgba(${P.sun.glow},0)`);
            ctx.fillStyle = g; ctx.fillRect(0, 0, lw, HORIZON);
        }
        ctx.fillStyle = P.sun.c; blob(ctx, sx, sy, P.sun.r, P.sun.r);
        if (P.sun.moon) { ctx.fillStyle = 'rgba(150,170,215,.35)'; for (const [x, y, q] of [[-9, -6, 6], [8, 4, 8], [-3, 12, 4], [10, -12, 3.5]]) blob(ctx, sx + x, sy + y, q, q); }
        // Islas a lo lejos, dos planos
        const ridge = (seed, y, h, col, x0, x1) => {
            const q = seeded(seed), n = 26; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x0, HORIZON + 2);
            for (let i = 0; i <= n; i++) { const t = i / n, env = Math.sin(t * Math.PI) ** 0.7; ctx.lineTo(x0 + (x1 - x0) * t, y - env * h * (0.55 + 0.45 * Math.sin(t * 9 + seed) * 0.5 + q() * 0.22)); }
            ctx.lineTo(x1, HORIZON + 2); ctx.fill();
        };
        ridge(31, HORIZON, 62, P.far[0], -80, lw * 0.36); ridge(57, HORIZON, 40, P.far[1], -120, lw * 0.22); ridge(83, HORIZON, 34, P.far[0], lw * 0.86, lw * 1.2);
        // Mar, con la estela del sol
        ctx.fillStyle = grad(ctx, 0, HORIZON, 0, SHORE, P.sea); ctx.fillRect(0, HORIZON, lw, SHORE - HORIZON + 16);
        ctx.fillStyle = `rgba(${P.glint},.5)`; ctx.fillRect(0, HORIZON, lw, 1.2);
        for (let i = 0; i < 46; i++) {
            const y = HORIZON + 3 + (i / 46) * (SHORE - HORIZON - 14), w = (14 + i * 1.5) * (0.5 + r());
            ctx.fillStyle = `rgba(${P.sun.glow},${0.36 * (1 - i / 60)})`; ctx.fillRect(sx - w / 2 + (r() - 0.5) * i * 0.9, y, w, 1.6);
        }
        for (let i = 0; i < 90; i++) { ctx.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.1})`; const y = HORIZON + 8 + r() * 80; ctx.fillRect(r() * lw, y, 20 + r() * 70, 1 + (y - HORIZON) / 60); }
    }
    paintNear(ctx) {
        const { P, lw, lh, ox } = this, { GROUND, W } = this.L, r = seeded(2121);
        // Orilla: arena mojada, espuma y arena seca
        const shore = (dy, amp, seed) => { ctx.beginPath(); ctx.moveTo(0, lh); for (let x = 0; x <= lw + 20; x += 20) ctx.lineTo(x, SHORE + dy + Math.sin(x / 88 + seed) * amp + Math.sin(x / 37 + seed * 2) * amp * 0.45); ctx.lineTo(lw + 20, lh); ctx.closePath(); };
        ctx.fillStyle = 'rgba(255,255,255,.88)'; shore(-7, 5, 1); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.45)'; shore(-14, 6, 2.4); ctx.fill();
        ctx.fillStyle = P.sand[1]; shore(-3, 5, 1); ctx.fill();
        ctx.fillStyle = `rgba(${P.sandDark},.2)`; shore(-3, 5, 1); ctx.fill();
        ctx.save(); shore(9, 5, 1); ctx.clip();
        ctx.fillStyle = grad(ctx, 0, SHORE, 0, lh, P.sand); ctx.fillRect(0, SHORE - 10, lw, lh);
        // Ondas y granos de la arena
        for (let i = 0; i < 70; i++) {
            const y = SHORE + 14 + r() ** 0.8 * (lh - SHORE), x = r() * lw, w = 24 + r() * 70, k = (y - SHORE) / 160;
            ctx.strokeStyle = `rgba(${P.sandDark},${0.05 + r() * 0.08})`; ctx.lineWidth = 1 + k * 1.6;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + w / 2, y - 4 - k * 4, x + w, y); ctx.stroke();
            ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.quadraticCurveTo(x + w / 2, y - 2 - k * 4, x + w, y + 2); ctx.stroke();
        }
        for (let i = 0; i < 900; i++) { const y = SHORE + 10 + r() * (lh - SHORE); ctx.fillStyle = r() < 0.5 ? `rgba(${P.sandDark},.16)` : 'rgba(255,255,255,.22)'; const s = 0.6 + (y - SHORE) / 170; ctx.fillRect(r() * lw, y, s, s); }
        ctx.restore();

        // Al fondo de la arena: caseta del socorrista, sombrillas y tablas
        this.lifeguard(ctx, ox + 112, 434); this.umbrella(ctx, ox + 842, 438, ['#ff5d73', '#fff4e4']);
        this.boards(ctx, ox + 745, 432); this.umbrella(ctx, ox + 292, 420, ['#ffc629', '#ffffff'], 0.72);
        this.flags(ctx);
        // Pista: el rectángulo de cintas, en perspectiva
        const yb = GROUND - 24, yf = GROUND + 30, i0 = 26;
        const court = () => { ctx.beginPath(); ctx.moveTo(ox + i0 + 14, yb); ctx.lineTo(ox + W - i0 - 14, yb); ctx.lineTo(ox + W - i0 + 14, yf); ctx.lineTo(ox + i0 - 14, yf); ctx.closePath(); };
        ctx.fillStyle = 'rgba(255,255,255,.1)'; court(); ctx.fill();
        ctx.lineJoin = 'round';
        ctx.strokeStyle = `rgba(${P.sandDark},.4)`; ctx.lineWidth = 6; ctx.save(); ctx.translate(0, 2.5); court(); ctx.stroke(); ctx.restore();
        ctx.strokeStyle = P.line; ctx.lineWidth = 4.5; court(); ctx.stroke();
        // Huellas
        ctx.fillStyle = `rgba(${P.sandDark},.13)`;
        for (let i = 0; i < 60; i++) { const x = ox + 60 + r() * (W - 120), y = yb + 8 + r() * (yf - yb - 14); blob(ctx, x, y, 7 + r() * 5, 2.2 + r() * 1.2); }
        // Conchas, estrella y cangrejo en primer plano
        this.starfish(ctx, ox + 176, 543, 13, '#ff7f50'); this.shell(ctx, ox + 402, 548, 11, '#ffd9e0'); this.shell(ctx, ox + 838, 545, 13, '#fff0d8');
        this.starfish(ctx, ox + 648, 550, 10, '#ffb347'); this.crab(ctx, ox + 930, 540);
        // Palmeras a los lados
        this.palm(ctx, ox - 6, 470, 1.12, 1); this.palm(ctx, ox + W + 4, 474, 1.02, -1);
        if (ox > 40) { this.palm(ctx, ox - 92, 500, 0.92, 1); this.palm(ctx, ox + W + 96, 502, 1.05, -1); }
        if (P.shade) { ctx.fillStyle = `rgba(12,8,50,${P.shade})`; ctx.fillRect(0, SHORE - 30, lw, lh); }
        this.sideNet(ctx, ox); this.sideNet(ctx, ox + W, true);
        this.net(ctx);
        // Viñeta
        const v = ctx.createRadialGradient(lw / 2, lh * 0.46, lh * 0.55, lw / 2, lh / 2, lw * 0.68);
        v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(8,6,40,.28)'); ctx.fillStyle = v; ctx.fillRect(0, 0, lw, lh);
    }

    lifeguard(ctx, x, y) {
        ctx.save(); ctx.translate(x, y);
        ctx.fillStyle = `rgba(${this.P.sandDark},.25)`; blob(ctx, 6, 2, 62, 8);
        ctx.strokeStyle = '#f3e7d2'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        const leg = (a, b, c) => { ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(a, 0); ctx.lineTo(b, -66); ctx.stroke(); };
        leg(-34, -26, '#c9b48f'); leg(44, 34, '#c9b48f'); leg(-44, -34, '#f6ead3'); leg(34, 26, '#f6ead3');
        ctx.lineWidth = 3.5; ctx.strokeStyle = '#d8c49f'; ctx.beginPath(); ctx.moveTo(-40, -20); ctx.lineTo(28, -52); ctx.moveTo(32, -20); ctx.lineTo(-36, -52); ctx.stroke();
        // Escalera
        ctx.strokeStyle = '#e9d9b8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(74, 0); ctx.lineTo(38, -64); ctx.moveTo(60, 2); ctx.lineTo(26, -62);
        for (let i = 1; i < 6; i++) { const t = i / 6; ctx.moveTo(74 - 36 * t, -64 * t); ctx.lineTo(60 - 34 * t, 2 - 64 * t); } ctx.stroke();
        // Caseta
        ctx.fillStyle = '#b99e72'; ctx.fillRect(-48, -72, 96, 8);
        ctx.fillStyle = grad(ctx, -38, 0, 38, 0, ['#ff6b5e', '#e23b43', '#b51f35']); ctx.fillRect(-38, -124, 76, 52);
        ctx.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 5; i++) ctx.fillRect(-38, -116 + i * 10, 76, 1.6);
        ctx.fillStyle = '#16314f'; ctx.fillRect(-24, -114, 34, 26); ctx.fillStyle = 'rgba(150,215,255,.4)'; ctx.beginPath(); ctx.moveTo(-24, -88); ctx.lineTo(-8, -114); ctx.lineTo(2, -114); ctx.lineTo(-14, -88); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.strokeRect(-24, -114, 34, 26);
        ctx.fillStyle = '#fff'; ctx.fillRect(20, -106, 5, 17); ctx.fillRect(14, -100, 17, 5);
        ctx.fillStyle = grad(ctx, 0, -146, 0, -122, ['#ffffff', '#d5dfea']); ctx.beginPath(); ctx.moveTo(-52, -122); ctx.lineTo(-34, -146); ctx.lineTo(34, -146); ctx.lineTo(52, -122); ctx.fill();
        // Barandilla y flotador
        ctx.strokeStyle = '#f6ead3'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-48, -72); ctx.lineTo(-48, -92); ctx.lineTo(-38, -92); ctx.stroke();
        ctx.lineWidth = 6; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(-30, -58, 9, 0, TAU); ctx.stroke(); ctx.strokeStyle = '#ff5d4d'; ctx.setLineDash([7, 7.1]); ctx.beginPath(); ctx.arc(-30, -58, 9, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        // Mástil
        ctx.strokeStyle = '#e8eef5'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-28, -146); ctx.lineTo(-28, -186); ctx.stroke();
        ctx.restore();
        this.flagAt = { x: x - 28, y: y - 186 };
    }
    umbrella(ctx, x, y, [a, b], s = 1) {
        ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
        ctx.fillStyle = `rgba(${this.P.sandDark},.28)`; blob(ctx, 22, 3, 62, 9);
        ctx.fillStyle = '#4b8dff'; ctx.beginPath(); ctx.moveTo(-6, 4); ctx.lineTo(56, -2); ctx.lineTo(74, 7); ctx.lineTo(10, 14); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.75)'; for (const t of [0.25, 0.6]) { ctx.beginPath(); ctx.moveTo(-6 + 62 * t, 4 - 6 * t); ctx.lineTo(-6 + 62 * (t + 0.1), 4 - 6 * (t + 0.1)); ctx.lineTo(10 + 64 * (t + 0.1), 14 - 7 * (t + 0.1)); ctx.lineTo(10 + 64 * t, 14 - 7 * t); ctx.fill(); }
        ctx.rotate(0.13); ctx.strokeStyle = '#f0f3f7'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, -92); ctx.stroke();
        const R = 58;
        for (let i = 0; i < 6; i++) {
            const x0 = -R + i * R / 3, x1 = x0 + R / 3;
            ctx.fillStyle = i % 2 ? b : a; ctx.beginPath(); ctx.moveTo(0, -112); ctx.quadraticCurveTo(x0 * 0.86, -106, x0, -66); ctx.quadraticCurveTo((x0 + x1) / 2, -58, x1, -66); ctx.quadraticCurveTo(x1 * 0.86, -106, 0, -112); ctx.fill();
        }
        const g = grad(ctx, -R, 0, R, 0, ['rgba(255,255,255,.28)', 'rgba(255,255,255,0)', 'rgba(20,0,40,.3)']);
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-R, -66); ctx.quadraticCurveTo(-R * 0.86, -108, 0, -112); ctx.quadraticCurveTo(R * 0.86, -108, R, -66); ctx.quadraticCurveTo(0, -56, -R, -66); ctx.fill();
        ctx.fillStyle = '#fff'; blob(ctx, 0, -113, 3.5, 4.5);
        ctx.restore();
    }
    boards(ctx, x, y) {
        const board = (dx, tilt, c1, c2) => {
            ctx.save(); ctx.translate(x + dx, y); ctx.rotate(tilt);
            ctx.fillStyle = grad(ctx, -11, 0, 11, 0, [c1, c2]); ctx.beginPath(); ctx.moveTo(0, -96); ctx.bezierCurveTo(16, -72, 14, -20, 8, 4); ctx.lineTo(-8, 4); ctx.bezierCurveTo(-14, -20, -16, -72, 0, -96); ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -92); ctx.lineTo(0, 3); ctx.stroke();
            ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(-12, -44, 24, 5);
            ctx.restore();
        };
        ctx.fillStyle = `rgba(${this.P.sandDark},.28)`; blob(ctx, x + 14, y + 4, 36, 6);
        board(0, -0.1, '#2fd3c4', '#0d7f8f'); board(26, 0.08, '#ff9a3c', '#d9483b');
    }
    /** Ristra de banderines entre las palmeras. */
    flags(ctx) {
        const { ox } = this, W = this.L.W, C = ['#ff5d73', '#ffc629', '#2fd3c4', '#7b5cff', '#ffffff'];
        const a = [ox + 26, 214], b = [ox + W - 26, 214], sag = 62, n = 30;
        const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + 4 * sag * t * (1 - t)];
        ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i <= 40; i++) ctx.lineTo(...at(i / 40)); ctx.stroke();
        for (let i = 0; i < n; i++) { const [x0, y0] = at((i + 0.18) / n), [x1, y1] = at((i + 0.82) / n); ctx.globalAlpha = 0.92; ctx.fillStyle = C[i % C.length]; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo((x0 + x1) / 2 + 2, (y0 + y1) / 2 + 20); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.13)'; ctx.beginPath(); ctx.moveTo((x0 + x1) / 2, (y0 + y1) / 2); ctx.lineTo(x1, y1); ctx.lineTo((x0 + x1) / 2 + 2, (y0 + y1) / 2 + 20); ctx.fill(); }
        ctx.globalAlpha = 1;
    }
    palm(ctx, x, y, s, dir) {
        const P = this.P, r = seeded(Math.round(Math.abs(x) * 7 + 13));
        ctx.save(); ctx.translate(x, y); ctx.scale(s * dir, s);
        ctx.fillStyle = `rgba(${P.sandDark},.26)`; blob(ctx, 20, 2, 58, 8);
        const at = (t) => [58 * t * t - 14 * t, -286 * t];
        const w = (t) => 13 - 6 * t + (t < 0.06 ? 7 : 0);
        ctx.fillStyle = grad(ctx, -14, 0, 44, 0, P.trunk);
        ctx.beginPath(); for (let i = 0; i <= 24; i++) { const [a, b] = at(i / 24); ctx.lineTo(a - w(i / 24), b); } for (let i = 24; i >= 0; i--) { const [a, b] = at(i / 24); ctx.lineTo(a + w(i / 24), b); } ctx.fill();
        for (let i = 1; i < 22; i++) { const [a, b] = at(i / 22), q = w(i / 22); ctx.strokeStyle = 'rgba(0,0,0,.24)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a - q, b + 1); ctx.quadraticCurveTo(a, b + 7, a + q, b - 1); ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(a - q, b + 3); ctx.quadraticCurveTo(a, b + 9, a + q, b + 1); ctx.stroke(); }
        const [tx, ty] = at(1);
        // Hojas: nervio curvo con foliolos a los dos lados, de atrás a delante
        const frond = (ang, len, col, droop) => {
            const pt = (t) => [tx + Math.cos(ang) * len * t, ty + Math.sin(ang) * len * t + droop * t * t];
            ctx.fillStyle = col; const N = 17;
            for (const sd of [-1, 1]) for (let i = 1; i <= N; i++) {
                const t = i / N, [a, b] = pt(t), [c, d] = pt(Math.min(1, t + 0.05)), dx = c - a || 0.1, dy = d - b, m = Math.hypot(dx, dy) || 1, ll = Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.12)) * 34 * (0.88 + r() * 0.24);
                const nx = -dy / m * sd, ny = dx / m * sd, ex = a + nx * ll * 0.72 + dx / m * ll * 0.75, ey = b + ny * ll * 0.72 + dy / m * ll * 0.75 + ll * 0.25;
                ctx.beginPath(); ctx.moveTo(a - dx / m * 4, b - dy / m * 4); ctx.quadraticCurveTo(a + nx * ll * 0.5, b + ny * ll * 0.45, ex, ey); ctx.quadraticCurveTo(a + dx / m * 9 + nx * ll * 0.2, b + dy / m * 9 + ny * ll * 0.2, a + dx / m * 5, b + dy / m * 5); ctx.fill();
            }
            ctx.strokeStyle = 'rgba(255,255,220,.22)'; ctx.lineWidth = 1.6; ctx.beginPath(); for (let i = 0; i <= 10; i++) ctx.lineTo(...pt(i / 10)); ctx.stroke();
        };
        for (const [a, l, c, q] of [[-2.75, 118, 2, 78], [-0.42, 126, 2, 84], [-1.9, 104, 2, 40], [-1.15, 110, 2, 48], [-3.05, 128, 1, 92], [-0.12, 134, 1, 88], [-2.35, 116, 1, 46], [-0.75, 122, 1, 58], [-2.7, 96, 0, 88], [-0.5, 102, 0, 86], [-1.6, 88, 0, 26]]) frond(a, l, P.leaf[c], q);
        ctx.fillStyle = '#6b4022'; for (const [a, b] of [[-8, 8], [8, 11], [0, 16]]) { blob(ctx, tx + a, ty + b, 8, 8.6); } ctx.fillStyle = 'rgba(255,255,255,.25)'; for (const [a, b] of [[-10, 5], [6, 8], [-2, 13]]) blob(ctx, tx + a, ty + b, 2.4, 2.4);
        ctx.restore();
    }
    starfish(ctx, x, y, s, c) {
        ctx.fillStyle = `rgba(${this.P.sandDark},.3)`; blob(ctx, x + 2, y + 3, s, s * 0.5);
        ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.62); ctx.fillStyle = c; ctx.beginPath();
        for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.3, q = i % 2 ? s * 0.45 : s * 1.1; ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); } ctx.closePath(); ctx.lineJoin = 'round'; ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.stroke(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3; blob(ctx, Math.cos(a) * s * 0.55, Math.sin(a) * s * 0.55, 1.4, 1.4); } ctx.restore();
    }
    shell(ctx, x, y, s, c) {
        ctx.fillStyle = `rgba(${this.P.sandDark},.3)`; blob(ctx, x + 2, y + 2, s, 3);
        ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.arc(x, y - s * 0.25, s, Math.PI * 0.95, TAU * 1.025); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(190,90,90,.5)'; ctx.lineWidth = 1.1; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.lineTo(x + i * s * 0.4, y - s * (1.12 - Math.abs(i) * 0.14)); ctx.stroke(); }
    }
    crab(ctx, x, y) {
        ctx.fillStyle = `rgba(${this.P.sandDark},.3)`; blob(ctx, x, y + 8, 18, 4);
        ctx.strokeStyle = '#d8402f'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
        for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x + s * 8, y + 1 + i * 2); ctx.quadraticCurveTo(x + s * 17, y - 2 + i * 3, x + s * (19 - i), y + 8); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(x + s * 9, y - 2); ctx.lineTo(x + s * 16, y - 10); ctx.stroke(); ctx.fillStyle = '#f05a41'; blob(ctx, x + s * 17, y - 13, 5, 4); }
        ctx.fillStyle = grad(ctx, 0, y - 8, 0, y + 7, ['#ff7a5a', '#d63f2e']); blob(ctx, x, y, 12, 8);
        for (const s of [-1, 1]) { ctx.fillStyle = '#fff'; blob(ctx, x + s * 4, y - 9, 3, 3.4); ctx.fillStyle = '#1b1030'; blob(ctx, x + s * 4, y - 8.6, 1.5, 1.8); }
    }
    /** Mallas de los lados (la bola rebota en ellas). */
    sideNet(ctx, x, right) {
        const s = right ? 1 : -1, top = 60, G = this.L.GROUND + 6;
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1; const w = 26;
        ctx.beginPath(); for (let y = top; y < G; y += 15) { ctx.moveTo(x, y); ctx.lineTo(x + s * w, y - 9); } for (let k = 0; k <= 2; k++) { ctx.moveTo(x + s * w * k / 2, top - 9 * k / 2); ctx.lineTo(x + s * w * k / 2, G - 9 * k / 2); } ctx.stroke();
        ctx.strokeStyle = grad(ctx, x - 3, 0, x + 3, 0, ['#ffffff', '#9fb3c8']); ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, G); ctx.stroke();
        ctx.restore();
    }
    net(ctx) {
        const { NET_X, NET_TOP, GROUND } = this.L, x = this.ox + NET_X, back = [x + 15, GROUND - 24], front = [x - 17, GROUND + 28], top = NET_TOP - 2;
        const up = 20;                                                      // el poste de atrás se ve más alto por la perspectiva
        ctx.save();
        ctx.fillStyle = `rgba(${this.P.sandDark},.32)`; ctx.beginPath(); ctx.moveTo(back[0], back[1]); ctx.lineTo(front[0], front[1]); ctx.lineTo(front[0] + 46, front[1] + 5); ctx.lineTo(back[0] + 46, back[1] + 3); ctx.fill();
        const post = (px, py, h, w) => { ctx.fillStyle = grad(ctx, px - w, 0, px + w, 0, ['#fff7e0', '#ffc629', '#c57a00']); ctx.beginPath(); ctx.roundRect(px - w, py - h, w * 2, h + 3, w); ctx.fill(); ctx.fillStyle = '#fff'; for (let i = 0; i < 3; i++) ctx.fillRect(px - w, py - 22 - i * 24, w * 2, 9); blob(ctx, px, py - h, w + 2, w + 1.4); };
        const hB = back[1] - top + up, hF = front[1] - top - 2;
        post(back[0], back[1], hB, 4);
        // Malla entre los dos postes
        const bt = [back[0], back[1] - hB + 8], bb = [back[0], back[1] - hB + 124], ft = [front[0], front[1] - hF + 8], fb = [front[0], front[1] - hF + 138];
        const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        ctx.fillStyle = 'rgba(20,30,70,.16)'; ctx.beginPath(); ctx.moveTo(...bt); ctx.lineTo(...ft); ctx.lineTo(...fb); ctx.lineTo(...bb); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.82)'; ctx.lineWidth = 1.2; ctx.beginPath();
        for (let i = 0; i <= 11; i++) { ctx.moveTo(...lerp(bt, bb, i / 11)); ctx.lineTo(...lerp(ft, fb, i / 11)); } for (let i = 1; i < 5; i++) { ctx.moveTo(...lerp(bt, ft, i / 5)); ctx.lineTo(...lerp(bb, fb, i / 5)); } ctx.stroke();
        const tape = (a, b, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); };
        tape(bb, fb, 4, '#e7ecf7'); tape(bt, ft, 11, '#ffffff'); tape([bt[0], bt[1] + 2.4], [ft[0], ft[1] + 2.4], 3.4, '#5d67f8');
        post(front[0], front[1], hF, 5);
        ctx.restore();
    }
    cloudSprite(k) {
        const c = document.createElement('canvas'); c.width = 420; c.height = 170; const ctx = c.getContext('2d'), r = seeded(91 + k * 17), [lit, dark] = this.P.cloud;
        ctx.scale(2, 2);
        const puffs = Array.from({ length: 11 }, (_, i) => { const t = (i + 0.5) / 11, e = Math.sin(t * Math.PI); return [22 + t * 166, 58 - e * 18 * (0.7 + r() * 0.5), 11 + e * 17 * (0.7 + r() * 0.5)]; });
        for (const [x, y, q] of puffs) { const g = ctx.createRadialGradient(x, y + 5, 0, x, y + 5, q); g.addColorStop(0, `rgba(${dark},.62)`); g.addColorStop(1, `rgba(${dark},0)`); ctx.fillStyle = g; blob(ctx, x, y + 5, q, q); }
        for (const [x, y, q] of puffs) { const g = ctx.createRadialGradient(x - 2, y - 4, 0, x - 2, y - 4, q); g.addColorStop(0, `rgba(${lit},.95)`); g.addColorStop(0.55, `rgba(${lit},.6)`); g.addColorStop(1, `rgba(${lit},0)`); ctx.fillStyle = g; blob(ctx, x - 2, y - 4, q, q * 0.92); }
        return c;
    }

    /** El fondo de este fotograma (t: segundos; still: sin movimiento). */
    drawBack(ctx, t, still) {
        const { P, lw } = this; if (still) t = 0;
        ctx.drawImage(this.far, 0, 0, lw, this.lh);
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, lw, HORIZON); ctx.clip();
        this.clouds.forEach((c, i) => { const w = 210 * c.s, x = ((c.x + t * c.v) % (lw + w * 2)) - w; ctx.globalAlpha = 0.72; ctx.drawImage(this.sprites[i], x, c.y - 30, w, 85 * c.s); });
        ctx.restore();
        ctx.save();
        const bx = lw * 0.32 + Math.sin(t * 0.05) * 60, by = HORIZON + 9 + Math.sin(t * 1.1) * 1.2;
        ctx.translate(bx, by); ctx.rotate(Math.sin(t * 0.9) * 0.035);
        ctx.fillStyle = `rgba(${P.glint},.3)`; blob(ctx, 0, 5, 24, 2);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(1, -43); ctx.quadraticCurveTo(22, -20, 19, -5); ctx.lineTo(1, -5); ctx.fill();
        ctx.fillStyle = '#ff6b5e'; ctx.beginPath(); ctx.moveTo(-2, -36); ctx.quadraticCurveTo(-15, -16, -14, -5); ctx.lineTo(-2, -5); ctx.fill();
        ctx.fillStyle = '#23355f'; ctx.beginPath(); ctx.moveTo(-20, -2); ctx.lineTo(23, -2); ctx.quadraticCurveTo(18, 6, 12, 6); ctx.lineTo(-12, 6); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(-20, -3, 43, 1.8);
        ctx.restore();
        for (const g of this.glints) { const a = Math.max(0, Math.sin(t * g.v + g.p)); if (a > 0.05) { ctx.fillStyle = `rgba(${P.glint},${a * 0.6})`; ctx.fillRect(g.x - g.w * a / 2, g.y, g.w * a, 1.6); } }
        ctx.strokeStyle = P.stars ? 'rgba(40,16,60,.75)' : 'rgba(40,60,90,.75)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
        for (const g of this.gulls) { const x = ((g.x + t * g.v) % (lw + 80)) - 40, y = g.y + Math.sin(t * 0.7 + g.p) * 9, f = Math.sin(t * 6 + g.p) * 5, s = g.s; ctx.beginPath(); ctx.moveTo(x - 12 * s, y - f * s); ctx.quadraticCurveTo(x - 5 * s, y - 6 * s, x, y); ctx.quadraticCurveTo(x + 5 * s, y - 6 * s, x + 12 * s, y - f * s); ctx.stroke(); }
        ctx.drawImage(this.near, 0, 0, lw, this.lh);
        // Bandera del socorrista
        const f = this.flagAt; ctx.fillStyle = '#ffc629'; ctx.beginPath(); ctx.moveTo(f.x, f.y);
        for (let i = 0; i <= 8; i++) ctx.lineTo(f.x + i * 4, f.y + Math.sin(t * 5 - i * 0.8) * i * 0.4); for (let i = 8; i >= 0; i--) ctx.lineTo(f.x + i * 4, f.y + 17 + Math.sin(t * 5 - i * 0.8) * i * 0.4); ctx.fill();
        if (P.torch) for (const [x, y] of [[this.ox + 402, 450], [this.ox + 648, 450]]) this.torch(ctx, x, y, t);
    }
    torch(ctx, x, y, t) {
        const a = this.P.torch, k = 1 + Math.sin(t * 9 + x) * 0.08 + Math.sin(t * 23 + x) * 0.05;
        const g = ctx.createRadialGradient(x, y - 66, 0, x, y - 66, 92 * k); g.addColorStop(0, `rgba(255,170,70,${0.42 * a})`); g.addColorStop(1, 'rgba(255,120,40,0)'); ctx.fillStyle = g; ctx.fillRect(x - 100, y - 166, 200, 200);
        ctx.fillStyle = `rgba(255,170,80,${0.16 * a})`; blob(ctx, x, y + 2, 62 * k, 11);
        ctx.fillStyle = '#5b3a22'; ctx.fillRect(x - 2.5, y - 54, 5, 56); ctx.fillStyle = '#8a5a2f'; ctx.beginPath(); ctx.moveTo(x - 8, y - 62); ctx.lineTo(x + 8, y - 62); ctx.lineTo(x + 4, y - 46); ctx.lineTo(x - 4, y - 46); ctx.fill();
        for (const [c, s] of [['#ff6a1f', 1], ['#ffb52e', 0.68], ['#fff1b0', 0.36]]) { ctx.fillStyle = c; const h = 28 * s * k, sw = Math.sin(t * 7 + x + s) * 3; ctx.beginPath(); ctx.moveTo(x - 7 * s, y - 62); ctx.quadraticCurveTo(x - 9 * s, y - 62 - h * 0.5, x + sw, y - 62 - h); ctx.quadraticCurveTo(x + 9 * s, y - 62 - h * 0.5, x + 7 * s, y - 62); ctx.fill(); }
    }
}

/** Balón de playa: gajos de colores que giran, con volumen y brillo. (x, y) en el lienzo. */
export function drawBall(ctx, x, y, r, a, hot = 0) {
    ctx.save(); ctx.translate(x, y);
    if (hot > 0) { const g = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 2); g.addColorStop(0, `rgba(255,170,40,${0.75 * hot})`); g.addColorStop(1, 'rgba(255,80,20,0)'); ctx.fillStyle = g; blob(ctx, 0, 0, r * 2, r * 2); }
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.save(); ctx.clip();
    ctx.fillStyle = '#fff'; ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.rotate(a);
    const C = ['#5d67f8', '#ffffff', '#ffc629', '#ffffff', '#ff5d73', '#ffffff'], px = -r * 0.3, py = -r * 0.26;
    for (let i = 0; i < 6; i++) {
        const a0 = i / 6 * TAU, a1 = (i + 1) / 6 * TAU, bend = 0.42;
        ctx.fillStyle = C[i]; ctx.beginPath(); ctx.moveTo(px, py);
        ctx.quadraticCurveTo(Math.cos(a0 + bend) * r * 0.62, Math.sin(a0 + bend) * r * 0.62, Math.cos(a0) * r * 1.05, Math.sin(a0) * r * 1.05);
        ctx.arc(0, 0, r * 1.05, a0, a1);
        ctx.quadraticCurveTo(Math.cos(a1 + bend) * r * 0.62, Math.sin(a1 + bend) * r * 0.62, px, py); ctx.fill();
        ctx.strokeStyle = 'rgba(20,20,70,.18)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    ctx.fillStyle = '#fff'; blob(ctx, px, py, r * 0.2, r * 0.2); ctx.fillStyle = '#5d67f8'; blob(ctx, px, py, r * 0.1, r * 0.1);
    ctx.restore();
    let g = ctx.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r * 1.05); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(0.4, 'rgba(255,255,255,0)'); g.addColorStop(0.72, 'rgba(30,10,70,.1)'); g.addColorStop(1, 'rgba(30,10,70,.48)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.save(); ctx.rotate(-0.7); blob(ctx, 0, -r * 0.68, r * 0.26, r * 0.11); ctx.restore();
    ctx.restore();
}
