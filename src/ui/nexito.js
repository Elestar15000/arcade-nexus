/* ============================================================
   NEXUS ARCADE · ui/nexito.js — Nexito fuera de su página
   · Nexus.ui.nexito.mini(): Nexito pequeño con su ropa
   · card(): tarjeta de Inicio (frase y racha)
   · suggestGame(): el juego al que hace más que no juegas
   · avisos (toasts / celebración) de los eventos pet:*
   Respeta «ocultar a Nexito» y «sin avisos de racha».
   ============================================================ */
import { Nexus } from '../core/namespace.js';
(function () {
    'use strict';

    const { esc, formatNumber } = Nexus.util;
    const P = () => Nexus.services.pet;

    function mini(opts = {}) {
        return Nexus.ui.art.nexito(Object.assign({ outfit: P().outfit() }, opts));
    }

    /** Juego sugerido: el disponible al que hace más que no juegas (estable durante el día). */
    function suggestGame() {
        const games = Nexus.games.registry.available();
        const hist = (Nexus.services.users.data() || {}).history || [];
        const last = {};
        hist.forEach(h => { if (!(h.game in last)) last[h.game] = h.at || 0; });
        const never = games.filter(g => !(g.id in last));
        if (never.length) return never[Math.abs(Nexus.util.dayKey().split('-').reduce((a, b) => a + +b, 0)) % never.length];
        return games.slice().sort((a, b) => (last[a.id] || 0) - (last[b.id] || 0))[0] || games[0];
    }

    /** Tarjeta de Inicio. */
    function card() {
        const p = P(); if (!p.data() || p.isHidden()) return '';
        const st = p.streak(), next = p.nextMilestone();
        return `<section class="nh-pet" aria-label="${esc(p.name())}">
            <a class="nh-pet-art d-block" href="#/pet" aria-label="Ir con ${esc(p.name())}">${mini()}</a>
            <div class="nh-pet-body d-flex flex-column"><span class="nh-pet-bubble fw-bold">${esc(p.line())}</span>
                <b>${esc(p.name())}</b><span class="nxt-todo d-inline-flex flex-wrap gap-2 fw-bold ok">✓ Hoy ya cuenta para la racha${next ? ` · próximo hito: ${next.days} días` : ''}</span></div>
            <div class="nh-pet-streak d-flex"><span>🔥 <b>${formatNumber(st.count)}</b></span><small>día${st.count === 1 ? '' : 's'} de racha</small></div>
            <div class="nh-pet-acts d-flex gap-2"><a class="btn btn-ghost btn-sm" href="#/pet">Ver a ${esc(p.name())}</a></div>
        </section>`;
    }

    // ── Avisos ──────────────────────────────────────────────
    const quiet = () => !P().data() || P().isHidden();
    const alertsOff = () => quiet() || P().data().noAlerts;
    const toast = (kicker, title, sub, cls = '', ms = 4500) => Nexus.ui.toastHtml(`<span class="toast-icon nxt-toast-art">${mini()}</span><div class="toast-body"><span class="toast-kicker">${kicker}</span><strong>${title}</strong>${sub ? `<span class="toast-sub text-body-secondary fw-medium">${sub}</span>` : ''}</div>`, { duration: ms, className: 'toast-pet ' + cls });
    const later = (fn, ms = 600) => setTimeout(fn, ms);

    Nexus.bus.on('pet:cared', ({ count }) => {
        if (alertsOff() || count < 2) return;
        later(() => toast('¡Un día más juntos!', `Racha de ${count} días`, esc(P().line())), 900);
    });
    Nexus.bus.on('pet:milestone', ({ days, got }) => {
        if (P().isHidden()) return;
        later(() => toast(`Hito de racha · ${days} días`, `¡${days} días con ${esc(P().name())}!`, got.map(g => esc(g.name)).join(' · '), 'big', 6500), 1400);
    });
    Nexus.bus.on('pet:broken', ({ lost }) => { if (!alertsOff()) later(() => toast('¡Empezamos otra!', `Tu racha de ${lost} día${lost === 1 ? '' : 's'} ha terminado`, `Nada de lo ganado se pierde. Mejor racha: ${P().streak().best}.`, '', 6500), 1400); });
    Nexus.bus.on('pet:change', () => { document.documentElement.toggleAttribute('data-pet-hidden', !!(P().data() && P().isHidden())); });
    Nexus.bus.on('user:logout', () => document.documentElement.removeAttribute('data-pet-hidden'));

    Nexus.ui.nexito = { mini, card, suggestGame };
})();
