/* ============================================================
   NEXUS ARCADE · ui/pages/pet.js — Nexito (#/pet)
   Escenario con cúpula y pedestal, bocadillo y racha · Racha de hoy
   · Hitos de racha · Actividades: Jugar juntos, Vestir, Cómo funciona
   y Ajustes (nombre, ocultar, avisos).
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
(function () {
    'use strict';

    const { esc, $, $$, pct, formatNumber } = Nexus.util;
    const P = () => Nexus.services.pet;
    const RW = () => Nexus.services.rewards;
    const NX = () => Nexus.ui.nexito;
    const dia = (n = 16) => Nexus.ui.celebrate.diamond(n);
    const rombos = (n, s = 16) => `<span class="rw-amount d-inline-flex align-items-center">${dia(s)}${formatNumber(n)}</span>`;
    const bar = (p, cls) => `<span class="nxt-bar d-block overflow-hidden ${cls}"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></span>`;

    Nexus.ui.pages.pet = {
        title: 'Nexito',

        render(root) {
            let panel = Nexus.ui.petPanel || 'dress';
            Nexus.ui.petPanel = null;
            let bounce = false;

            const stagePanel = () => {
                const p = P(), d = p.data(), st = d.streak;
                return `<section class="nxt-main d-flex flex-column">
                    <header class="nxt-head d-flex align-items-center gap-3"><span class="nxt-logo">${Nexus.ui.brand.logo(48)}</span>
                        <div><h2>${esc(p.name())}</h2><p>Tu compañero en Nexus Arcade · <b>${formatNumber(d.caredDays)}</b> día${d.caredDays === 1 ? '' : 's'} juntos</p></div>
                        <button type="button" class="nxt-gear ms-auto d-grid" data-panel="settings" title="Ajustes de ${esc(p.name())}" aria-label="Ajustes">⚙️</button></header>
                    <div class="nxt-stage d-grid">
                        <span class="nxt-bubble z-2 text-center fw-bold" aria-live="polite">${esc(p.line())}</span>
                        <button type="button" class="nxt-scene position-relative z-1 p-0${bounce ? ' bounce' : ''}" data-poke aria-label="Acariciar a ${esc(p.name())}">${NX().mini({ scene: true })}</button>
                        <div class="nxt-streak d-flex position-absolute z-2 align-items-center text-nowrap">
                            <span class="nxt-flame">🔥</span>
                            <span><small>Racha actual</small><b>${formatNumber(st.count)} día${st.count === 1 ? '' : 's'}</b></span>
                            <button type="button" class="nxt-info" data-panel="rules" title="Cómo funciona la racha" aria-label="Cómo funciona la racha">ℹ</button>
                        </div>
                    </div>
                    <section class="nxt-acts p-3" aria-label="Actividades con ${esc(p.name())}">
                        <h3><span>✨</span> Actividades con ${esc(p.name())}</h3>
                        <div class="nxt-acts-row d-grid">
                            ${(() => { const g = NX().suggestGame(); return g ? `<a class="nxt-act text-decoration-none text-center main" href="#/info/${esc(g.id)}" title="Sugerencia: ${esc(g.name)}"><span>🎮</span>Jugar juntos<small>${esc(g.name)}</small></a>` : ''; })()}
                            <button type="button" class="nxt-act text-decoration-none text-center${panel === 'dress' ? ' on' : ''}" data-panel="dress"><span>🎩</span>Vestir<small>${Object.values(p.outfit()).filter(Boolean).length}/4 puestos</small></button>
                            <button type="button" class="nxt-act text-decoration-none text-center${panel === 'rules' ? ' on' : ''}" data-panel="rules"><span>📖</span>Cómo funciona<small>Racha y premios</small></button>
                        </div>
                    </section>
                </section>`;
            };

            const side = () => {
                const p = P(), d = p.data(), st = d.streak, today = p.visitedToday();
                const nm = p.nextMilestone();
                const ms = P().MILESTONES.slice().filter(x => !st.milestones.includes(x.days) || x.days > st.count).slice(0, 3);
                const prize = (x) => x.rombos ? rombos(x.rombos, 18) : esc(x.items.map(id => (RW().item(id) || {}).name || id).join(' + '));
                return `<aside class="nxt-side flex-column">
                    <section class="nxt-card nxt-today${today ? ' done' : ''}"><h3><span>📅</span>Racha de hoy</h3>
                        <ul class="nxt-checks m-0 d-flex gap-2 p-0 flex-column"><li class="${today ? 'on' : ''}"><i>${today ? '✓' : '1'}</i>Entrar en Nexus Arcade</li></ul>
                        <p class="nxt-sub mt-2">${today ? '¡Hoy ya cuenta! Vuelve mañana para seguir sumando.' : 'Cada día que entras cuenta para la racha.'}</p></section>
                    <section class="nxt-card"><h3><span>🎁</span>Hitos de racha${nm ? `<span class="nxt-count ms-auto">${st.count}/${nm.days}</span>` : ''}</h3>
                        ${nm ? bar(pct(st.count, nm.days), 'c-gold') : ''}
                        <div class="nxt-prizes d-grid gap-2">${ms.map(x => `<span class="${st.count >= x.days ? 'on' : ''}"><b>${x.days} días</b>${prize(x)}</span>`).join('')}</div>
                        <p class="nxt-sub mt-2">Mejor racha: <b>${st.best}</b> · ${d.caredDays} días con ${esc(p.name())} en total</p></section>
                </aside>`;
            };

            // ── Paneles inferiores ──
            const dressPanel = () => {
                const o = P().outfit();
                return `<section class="nxt-panel"><h3><span>🎩</span>Vestir a ${esc(P().name())}<small>Se compran en la Tienda de Cosméticos y algunos se ganan con la racha.</small></h3>
                    ${Object.entries(P().SLOTS).map(([slot, label]) => {
                        const items = RW().CATALOG.filter(c => c.kind === slot && RW().owns(c.id));
                        return `<div class="nxt-slot mb-3"><b>${esc(label)}</b><div class="nxt-wear d-flex overflow-x-auto">
                            <button type="button" class="nxt-wear-it${!o[slot] ? ' on' : ''}" data-wear="${slot}" data-id=""><span class="nxt-wear-none d-grid text-body-tertiary">—</span><small>Nada</small></button>
                            ${items.map(it => { const on = o[slot] === it.id; const prev = Object.assign({}, o, { [slot]: it.id });
                                return `<button type="button" class="nxt-wear-it${on ? ' on' : ''}" data-wear="${slot}" data-id="${esc(it.id)}" title="${esc(it.desc)}">
                                    <span class="nxt-wear-art d-grid">${NX().mini({ outfit: prev, scene: slot === 'pet-dome' })}</span><small>${esc(it.name)}</small></button>`; }).join('')}
                            ${items.length ? '' : '<a class="nxt-wear-it text-decoration-none" href="#/cosmetics" data-cos-tab="tienda"><span class="nxt-wear-none d-grid text-body-tertiary">🛍</span><small>Ver en la tienda</small></a>'}
                        </div></div>`;
                    }).join('')}
                    <a class="btn btn-ghost" href="#/cosmetics" data-cos-tab="tienda">🛍 Ir a la tienda</a></section>`;
            };
            const rulesPanel = () => `<section class="nxt-panel nxt-rules"><h3><span>ℹ</span>Cómo funciona la racha</h3>
                <ul>
                    <li><b>Un día cuenta</b> con sólo entrar en Nexus Arcade (con tu cuenta).</li>
                    <li><b>Si pasa un día entero sin entrar</b>, la racha vuelve a empezar, pero conservas tu mejor racha y todo lo ganado.</li>
                    <li><b>Hitos:</b> a los 3, 7, 14, 30, 100 y 365 días seguidos ganas Rombos y cosméticos exclusivos (cada uno una sola vez).</li>
                    <li><b>Vestir:</b> la ropa cambia a ${esc(P().name())} entero; el sombrero y el accesorio van encima. Se compran en la Tienda.</li>
                </ul></section>`;
            const settingsPanel = () => {
                const d = P().data();
                return `<section class="nxt-panel nxt-settings d-flex flex-column"><h3><span>⚙️</span>Ajustes de ${esc(P().name())}</h3>
                    <form class="nxt-form d-flex align-items-center flex-wrap" data-rename><label>Nombre<input class="form-control" name="name" value="${esc(P().name())}" maxlength="16" required></label><button class="btn btn-primary btn-sm">Guardar</button></form>
                    <label class="nxt-toggle d-flex align-items-center text-body-secondary"><input type="checkbox" data-alerts ${d.noAlerts ? '' : 'checked'}><span>Avisos de racha (un día más, racha terminada)</span></label>
                    <label class="nxt-toggle d-flex align-items-center text-body-secondary"><input type="checkbox" data-hidden ${d.hidden ? 'checked' : ''}><span>Ocultar a ${esc(P().name())} en Inicio y el menú (la racha sigue contando)</span></label>
                </section>`;
            };

            const draw = () => {
                const p = P(); if (!p.data()) return;
                const body = { dress: dressPanel, rules: rulesPanel, settings: settingsPanel }[panel] || dressPanel;
                root.innerHTML = `<div class="page-body nxt-page">
                    ${p.isHidden() ? `<p class="nxt-alert fw-semibold calm">${esc(p.name())} está oculto en Inicio y el menú. <button type="button" class="btn btn-ghost btn-sm" data-unhide>Mostrarlo otra vez</button></p>` : ''}
                    <div class="nxt-grid d-grid">${stagePanel()}${side()}</div>
                    <div class="nxt-below">${body()}</div></div>`;
                bind();
                bounce = false;
            };

            const bind = () => {
                $$('[data-panel]', root).forEach(b => b.addEventListener('click', () => { panel = b.dataset.panel; Nexus.audio.play('click'); draw(); const el = $('.nxt-below', root), sc = Nexus.ui.router && Nexus.ui.router.container;
                    // Sólo se desplaza el contenedor de la página (scrollIntoView movería también el documento)
                    if (el && sc) { const dy = el.getBoundingClientRect().top - sc.getBoundingClientRect().bottom + 160; if (dy > 0) sc.scrollBy({ top: dy, behavior: 'smooth' }); } }));
                $$('[data-wear]', root).forEach(b => b.addEventListener('click', () => { if (P().equip(b.dataset.wear, b.dataset.id)) { bounce = true; draw(); } }));
                $$('[data-poke]', root).forEach(b => b.addEventListener('click', () => {
                    P().poke(); bounce = true; Nexus.audio.play('click'); draw();
                }));
                $$('[data-cos-tab]', root).forEach(a => a.addEventListener('click', () => { Nexus.ui.cosmeticsTab = a.dataset.cosTab; }));
                const rn = $('[data-rename]', root);
                if (rn) rn.addEventListener('submit', (e) => { e.preventDefault(); const r = P().rename(rn.name.value); Nexus.ui.toast(r.ok ? 'Nombre guardado' : r.error, { type: r.ok ? 'success' : 'warn' }); if (r.ok) draw(); });
                const al = $('[data-alerts]', root); if (al) al.addEventListener('change', () => P().setAlerts(al.checked));
                const hd = $('[data-hidden]', root); if (hd) hd.addEventListener('change', () => { P().setHidden(hd.checked); draw(); });
                const uh = $('[data-unhide]', root); if (uh) uh.addEventListener('click', () => { P().setHidden(false); draw(); });
            };

            const onChange = () => { if (root.isConnected) draw(); };
            Nexus.bus.on('pet:change', onChange);
            Nexus.bus.on('rewards:change', onChange);
            draw();
            return () => { if (Nexus.bus.off) { Nexus.bus.off('pet:change', onChange); Nexus.bus.off('rewards:change', onChange); } };
        }
    };
})();
