/* ============================================================
   NEXUS ARCADE · games/volleyball/nexito.js
   El Nexito de cada jugador, con lo que lleva puesto. Es el mismo
   dibujo del resto de la web (Nexus.ui.nexito, SVG con imágenes), en
   una capa entre el fondo y la bola; aquí se coloca y se anima:
   carrera, salto, aplastamiento al caer, remate, victoria y derrota.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';

const SLOTS = ['pet-hat', 'pet-glasses', 'pet-scarf'];
const FEET = [118.5, 209];                                  // los pies en el dibujo de Nexito (escala 1 = 1 unidad de la pista)

/** Lo que lleva puesto un Nexito, limpio (llega por la red): sólo ids de cosméticos. */
export function cleanOutfit(o) {
    const out = {};
    for (const k of SLOTS) { const v = o && typeof o === 'object' ? o[k] : ''; out[k] = typeof v === 'string' && /^[a-z]{2}-[a-z0-9-]{1,40}$/.test(v) ? v : ''; }
    return out;
}

/** Conjuntos de la CPU por nivel (los que no existan ya en el catálogo se cambian por otros que sí). */
const CPU_LOOK = {
    easy: ['nx-flores', '', 'nx-collar-flores'], normal: ['nx-gorra', 'nx-gafas-redondas', 'nx-bandana'],
    hard: ['nx-vaquero', 'nx-gafas-sol', 'nx-medalla'], master: ['nx-pirata', 'nx-parche', 'nx-capa']
};
export function cpuOutfit(level, mine = {}) {
    const art = Nexus.ui.art && Nexus.ui.art.nexito, have = art && art.list ? art.list() : { HATS: [], GLASSES: [], WEAR: [] };
    const lists = [have.HATS, have.GLASSES, have.WEAR], want = CPU_LOOK[level] || CPU_LOOK.normal, out = {};
    SLOTS.forEach((k, i) => {
        const free = lists[i].filter((id) => id !== mine[k]);
        out[k] = !want[i] ? '' : free.includes(want[i]) ? want[i] : i === 1 ? '' : free.length ? free[Math.floor(Math.random() * free.length)] : '';
    });
    return out;
}
/** Un conjunto cualquiera (el segundo jugador en el mismo dispositivo). */
export function randomOutfit(mine = {}) {
    const keys = Object.keys(CPU_LOOK); return cpuOutfit(keys[Math.floor(Math.random() * keys.length)], mine);
}

export class NexitoSprite {
    constructor(layer) {
        this.el = document.createElement('div'); this.el.className = 'vb-nx'; this.el.setAttribute('aria-hidden', 'true');
        layer.appendChild(this.el);
        this.k = 1; this.squash = 0; this.sv = 0; this.lean = 0; this.kick = 0; this.t = Math.random() * 9; this.key = null;
    }
    dress(outfit) {
        const o = cleanOutfit(outfit), key = SLOTS.map((s) => o[s]).join('|');
        if (key === this.key) return;
        this.key = key; this.outfit = o;
        this.el.innerHTML = Nexus.ui.nexito.mini({ outfit: o });
        this.resize(this.k);
    }
    /** k: píxeles CSS por unidad de la pista. */
    resize(k) {
        this.k = k;
        const svg = this.el.querySelector('svg'); if (!svg) return;
        const [x, y, w, h] = svg.getAttribute('viewBox').split(/\s+/).map(Number);
        // El origen del div son los pies: así se inclina y se aplasta apoyado en la arena
        svg.style.width = w * k + 'px'; svg.style.height = h * k + 'px';
        svg.style.left = (x - FEET[0]) * k + 'px'; svg.style.top = (y - FEET[1]) * k + 'px';
    }
    event(kind) {
        if (kind === 'land') this.sv = -5.5; else if (kind === 'jump') this.sv = 4.6; else if (kind === 'hit') this.sv = -2.4; else if (kind === 'smash') this.kick = 1;
    }
    /** x, y: pies en el lienzo (unidades); v: velocidad en pantalla; mood: '' | 'win' | 'lose'. */
    draw(dt, x, y, vx, vy, ground, dir, mood, still) {
        this.t += dt;
        // Muelle del aplastamiento
        this.sv += (-this.squash * 210 - this.sv * 15) * dt; this.squash += this.sv * dt;
        const run = ground ? Math.min(1, Math.abs(vx) / 260) : 0;
        this.lean += (vx / 365 * (ground ? 7 : 11) - this.lean) * Math.min(1, dt * 12);
        this.kick = Math.max(0, this.kick - dt * 3.4);
        let rot = this.lean + Math.sin(this.t * 19) * 4.5 * run + dir * Math.sin(this.kick * Math.PI) * 20, up = Math.abs(Math.sin(this.t * 19)) * 5 * run;
        let sq = this.squash + (ground ? 0 : Math.max(-0.05, Math.min(0.07, -vy / 9000)));
        if (!run && ground && !mood && !still) sq += Math.sin(this.t * 3.2) * 0.014;
        if (mood === 'win' && ground && !still) { const h = Math.abs(Math.sin(this.t * 7.5)); up += h * 34; sq += (h - 0.4) * 0.09; rot += Math.sin(this.t * 7.5) * 7; }
        if (mood === 'lose' && ground) { sq -= 0.1; rot += Math.sin(this.t * 2.4) * 2.5; }
        sq = Math.max(-0.3, Math.min(0.25, sq));
        this.el.style.transform = `translate3d(${(x * this.k).toFixed(2)}px,${((y - up) * this.k).toFixed(2)}px,0) rotate(${rot.toFixed(2)}deg) scale(${(1 - sq * 0.85).toFixed(4)},${(1 + sq).toFixed(4)})`;
    }
    show(on) { this.el.hidden = !on; }
    destroy() { this.el.remove(); }
}
