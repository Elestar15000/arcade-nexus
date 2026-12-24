/* ============================================================
   NEXUS ARCADE · ui/pages/pet.js — Nexito (#/pet)
   Todo en una pantalla, sin desplazarse: a la izquierda Nexito en su
   cúpula (bocadillo, racha actual y «Jugar juntos»); a la derecha la
   racha (cifras, hoy y próximos hitos) y las pestañas Vestir (por
   huecos: sombrero, accesorio, ropa y cúpula), Cómo funciona y Ajustes.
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
            let bounce = false, slot = 'pet-hat', resetWear = false;

            // ── Escenario: Nexito en su cúpula, bocadillo, racha actual y «Jugar juntos» ──
            const stagePanel = () => {
                const p = P(), d = p.data(), st = d.streak, g = NX().suggestGame();
                return `<section class="nxt-main d-flex flex-column">
                    <header class="nxt-head d-flex align-items-center gap-3"><span class="nxt-logo">${Nexus.ui.brand.logo(44)}</span>
                        <div class="min-w-0"><h2>${esc(p.name())}</h2><p>Tu compañero en Nexus Arcade · <b>${formatNumber(d.caredDays)}</b> día${d.caredDays === 1 ? '' : 's'} juntos</p></div>
                        <button type="button" class="nxt-gear ms-auto d-grid" data-panel="settings" title="Ajustes de ${esc(p.name())}" aria-label="Ajustes">⚙️</button></header>
                    <div class="nxt-stage">
                        <span class="nxt-bubble z-2 text-center fw-bold" aria-live="polite">${esc(p.line())}</span>
                        <button type="button" class="nxt-scene z-1 p-0${bounce ? ' bounce' : ''}" data-poke aria-label="Acariciar a ${esc(p.name())}">${NX().mini({ scene: true })}</button>
                        <div class="nxt-streak d-flex z-2 align-items-center text-nowrap">
                            <span class="nxt-flame">🔥</span>
                            <span><small>Racha actual</small><b>${formatNumber(st.count)} día${st.count === 1 ? '' : 's'}</b></span>
                            <button type="button" class="nxt-info" data-panel="rules" title="Cómo funciona la racha" aria-label="Cómo funciona la racha">ℹ</button>
                        </div>
                    </div>
                    ${g ? `<a class="nxt-play text-decoration-none" href="#/info/${esc(g.id)}" title="Sugerencia: ${esc(g.name)}"><span class="nxt-play-ic">🎮</span><span><b>Jugar juntos</b><small>Sugerencia: ${esc(g.name)}</small></span><span class="nxt-play-go" aria-hidden="true">›</span></a>` : ''}
                </section>`;
            };

            // ── Racha: cifras, hoy y próximos hitos ──
            const streakCard = () => {
                const p = P(), d = p.data(), st = d.streak, today = p.visitedToday(), nm = p.nextMilestone();
                const ms = P().MILESTONES.slice().filter(x => !st.milestones.includes(x.days) || x.days > st.count).slice(0, 3);
                const prize = (x) => x.rombos ? rombos(x.rombos, 16) : `<span class="nxt-prize-item">${esc(x.items.map(id => (RW().item(id) || {}).name || id).join(' + '))}</span>`;
                const num = (v, l, cls = '') => `<span class="nxt-num ${cls}"><b>${formatNumber(v)}</b><small>${l}</small></span>`;
                return `<section class="nxt-card nxt-racha">
                    <h3><span>🔥</span>Racha${nm ? `<span class="nxt-count ms-auto">Próximo hito: ${nm.days} días</span>` : ''}</h3>
                    <div class="nxt-nums">${num(st.count, 'racha actual', 'gold')}${num(st.best, 'mejor racha')}${num(d.caredDays, 'días juntos')}</div>
                    <ul class="nxt-checks nxt-today${today ? ' done' : ''} m-0 p-0"><li class="${today ? 'on' : ''}"><i>${today ? '✓' : '1'}</i><span>Entrar en Nexus Arcade<small>${today ? '¡Hoy ya cuenta! Vuelve mañana para seguir sumando.' : 'Cada día que entras cuenta para la racha.'}</small></span></li></ul>
                    ${nm ? `<div class="nxt-next"><span>${formatNumber(st.count)} / ${nm.days}</span>${bar(pct(st.count, nm.days), 'c-gold')}</div>` : ''}
                    <div class="nxt-prizes d-grid">${ms.map(x => `<span class="${st.count >= x.days ? 'on' : ''}"><b>${x.days} días</b>${prize(x)}</span>`).join('')}</div>
                </section>`;
            };

            // ── Pestañas: Vestir, Cómo funciona y Ajustes ──
            const TABS = [['dress', '🎩', 'Vestir'], ['rules', '📖', 'Cómo funciona'], ['settings', '⚙️', 'Ajustes']];
            const dressPanel = () => {
                const o = P().outfit();
                const items = RW().CATALOG.filter(c => c.kind === slot && RW().owns(c.id));
                return `<div class="nxt-panel nxt-dress">
                    <div class="nxt-slots" role="tablist" aria-label="Qué vestir">${Object.entries(P().SLOTS).map(([k, label]) => {
                        const on = o[k] ? RW().item(o[k]) : null;
                        return `<button type="button" class="nxt-slot${k === slot ? ' on' : ''}" data-slot="${k}" role="tab" aria-selected="${k === slot}"><b>${esc(label)}</b><small>${on ? esc(on.name) : 'Nada'}</small></button>`; }).join('')}</div>
                    <div class="nxt-wear d-flex">
                        <button type="button" class="nxt-wear-it${!o[slot] ? ' on' : ''}" data-wear="${slot}" data-id=""><span class="nxt-wear-none d-grid text-body-tertiary">—</span><small>Nada</small></button>
                        ${items.map(it => { const on = o[slot] === it.id; const prev = Object.assign({}, o, { [slot]: it.id });
                            return `<button type="button" class="nxt-wear-it${on ? ' on' : ''}" data-wear="${slot}" data-id="${esc(it.id)}" title="${esc(it.desc)}">
                                <span class="nxt-wear-art d-grid">${NX().mini({ outfit: prev, scene: slot === 'pet-dome' })}</span><small>${esc(it.name)}</small></button>`; }).join('')}
                        <a class="nxt-wear-it shop text-decoration-none" href="#/cosmetics" data-cos-tab="tienda"><span class="nxt-wear-none d-grid">🛍</span><small>${items.length ? 'Más en la tienda' : 'Ver en la tienda'}</small></a>
                    </div>
                    <p class="nxt-sub m-0">Se compran en la Tienda de Cosméticos y algunos se ganan con la racha. La ropa cambia a ${esc(P().name())} entero; el sombrero y el accesorio van encima.</p></div>`;
            };
            const rulesPanel = () => `<div class="nxt-panel nxt-rules"><ul>
                    <li><span>✅</span><p><b>Un día cuenta</b> con sólo entrar en Nexus Arcade (con tu cuenta).</p></li>
                    <li><span>💤</span><p><b>Si pasa un día entero sin entrar</b>, la racha vuelve a empezar, pero conservas tu mejor racha y todo lo ganado.</p></li>
                    <li><span>🎁</span><p><b>Hitos:</b> a los 3, 7, 14, 30, 100 y 365 días seguidos ganas Rombos y cosméticos exclusivos (cada uno una sola vez).</p></li>
                    <li><span>🎩</span><p><b>Vestir:</b> la ropa cambia a ${esc(P().name())} entero; el sombrero y el accesorio van encima. Se compran en la Tienda.</p></li>
                </ul></div>`;
            const settingsPanel = () => {
                const d = P().data();
                return `<div class="nxt-panel nxt-settings d-flex flex-column">
                    <form class="nxt-form d-flex align-items-end flex-wrap" data-rename><label>Nombre<input class="form-control" name="name" value="${esc(P().name())}" maxlength="16" required></label><button class="btn btn-primary">Guardar</button></form>
                    <label class="nxt-toggle d-flex align-items-center"><input type="checkbox" data-alerts ${d.noAlerts ? '' : 'checked'}><span><b>Avisos de racha</b><small>Un día más, racha terminada…</small></span></label>
                    <label class="nxt-toggle d-flex align-items-center"><input type="checkbox" data-hidden ${d.hidden ? 'checked' : ''}><span><b>Ocultar a ${esc(P().name())}</b><small>No sale en Inicio ni en el menú (la racha sigue contando)</small></span></label>
                </div>`;
            };
            const tabsCard = () => `<section class="nxt-card nxt-tabs-card">
                    <nav class="nxt-tabs" role="tablist">${TABS.map(([id, ic, label]) => `<button type="button" class="nxt-act${panel === id ? ' on' : ''}" data-panel="${id}" role="tab" aria-selected="${panel === id}"><span aria-hidden="true">${ic}</span>${label}</button>`).join('')}</nav>
                    <div class="nxt-below">${({ dress: dressPanel, rules: rulesPanel, settings: settingsPanel }[panel] || dressPanel)()}</div>
                </section>`;

            const draw = () => {
                const p = P(); if (!p.data()) return;
                const keep = $('.nxt-wear', root), sx = keep ? keep.scrollLeft : 0;
                root.innerHTML = `<div class="page-body nxt-page">
                    ${p.isHidden() ? `<p class="nxt-alert fw-semibold calm m-0">${esc(p.name())} está oculto en Inicio y el menú. <button type="button" class="btn btn-ghost btn-sm" data-unhide>Mostrarlo otra vez</button></p>` : ''}
                    <div class="nxt-grid">${stagePanel()}<div class="nxt-col">${streakCard()}${tabsCard()}</div></div></div>`;
                bind();
                const w = $('.nxt-wear', root); if (w && sx && !resetWear) w.scrollLeft = sx;
                resetWear = false;
                bounce = false;
            };

            const bind = () => {
                $$('[data-panel]', root).forEach(b => b.addEventListener('click', () => { panel = b.dataset.panel; Nexus.audio.play('click'); draw(); }));
                $$('[data-slot]', root).forEach(b => b.addEventListener('click', () => { slot = b.dataset.slot; resetWear = true; Nexus.audio.play('click'); draw(); }));
                const wr = $('.nxt-wear', root);
                if (wr) wr.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || wr.scrollWidth <= wr.clientWidth) return; e.preventDefault(); wr.scrollBy({ left: e.deltaY }); }, { passive: false });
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
