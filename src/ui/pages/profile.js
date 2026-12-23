/* ============================================================
   NEXUS ARCADE · ui/pages/profile.js — Perfil
   Avatar y color, contraseña, estado de sincronización,
   reinicio de progreso y borrado de la cuenta.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
(function () {
    'use strict';

    const { esc, $, $$, formatNumber, formatDuration, formatDate } = Nexus.util;
    const C = Nexus.ui.components;
    const users = () => Nexus.services.users;

    /** Ejecuta una operación asíncrona de un modal mostrando el error en línea. */
    async function attempt(api, err, fn) {
        try { await fn(); api.close(true); return true; }
        catch (e) { err.textContent = e.message || 'No se pudo completar la operación.'; err.hidden = false; return false; }
    }

    /** Selector de avatares a pantalla completa; al guardar se vuelve a pintar el perfil. */
    function openEdit(user, rerender) {
        Nexus.ui.avatarPicker.open().then((saved) => { if (saved) rerender(); });
    }

    function openPassword(rerender) {
        const body = document.createElement('div');
        body.innerHTML = `
            <label class="field"><span class="form-label">Contraseña actual</span>
                <input class="form-control" id="pw-cur" type="password" autocomplete="current-password" /></label>
            <label class="field"><span class="form-label">Nueva contraseña <small>(mínimo ${users().limits.PASS_MIN} caracteres)</small></span>
                <input class="form-control" id="pw-new" type="password" autocomplete="new-password" /></label>
            <label class="field"><span class="form-label">Repite la nueva contraseña</span>
                <input class="form-control" id="pw-new2" type="password" autocomplete="new-password" /></label>
            <p class="alert alert-danger d-flex align-items-start gap-2 fw-semibold text-start form-error" role="alert" hidden></p>`;
        const err = $('.form-error', body);

        const m = Nexus.ui.modal.open({
            title: 'Cambiar contraseña', icon: '🔐', className: 'modal-sm', body,
            actions: [
                { label: 'Cancelar', kind: 'ghost' },
                { label: 'Guardar contraseña', kind: 'primary', keepOpen: true, onClick: async (api) => {
                    const cur = $('#pw-cur', body).value, n1 = $('#pw-new', body).value, n2 = $('#pw-new2', body).value;
                    err.hidden = true;
                    const fail = (t) => { err.textContent = t; err.hidden = false; return false; };
                    if (!cur) return fail('Escribe tu contraseña actual.');
                    if (n1 !== n2) return fail('Las contraseñas nuevas no coinciden.');
                    const ok = await attempt(api, err, () => users().changePassword(cur, n1));
                    if (ok) Nexus.ui.toast('Contraseña actualizada', { type: 'success' });
                    return false;
                } }
            ]
        });
        body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); m.el.querySelector('.modal-buttons .btn:last-child').click(); } });
    }

    /** Nuevo código de recuperación: pide la contraseña y lo enseña una vez. */
    function openRecovery(rerender) {
        const has = !!users().current().recovery;
        const body = document.createElement('div');
        body.innerHTML = `
            <p class="modal-text left">${has ? 'Se creará un código nuevo y <b>el anterior dejará de valer</b>.' : 'Con este código podrás poner una contraseña nueva si algún día la olvidas.'}</p>
            <label class="field"><span class="form-label">Escribe tu contraseña para confirmar</span>
                <input class="form-control" id="rc-pw" type="password" autocomplete="current-password" /></label>
            <p class="alert alert-danger d-flex align-items-start gap-2 fw-semibold text-start form-error" role="alert" hidden></p>`;
        const err = $('.form-error', body);
        let code = '';
        const m = Nexus.ui.modal.open({
            title: has ? 'Nuevo código de recuperación' : 'Crear código de recuperación', icon: '🔑', className: 'modal-sm', body,
            actions: [
                { label: 'Cancelar', kind: 'ghost' },
                { label: 'Generar código', kind: 'primary', keepOpen: true, onClick: async (api) => {
                    const pw = $('#rc-pw', body).value;
                    err.hidden = true;
                    if (!pw) { err.textContent = 'Escribe tu contraseña.'; err.hidden = false; return false; }
                    await attempt(api, err, async () => { code = await users().newRecoveryCode(pw); });
                    return false;
                } }
            ]
        });
        m.closed.then(async () => {
            if (!code) return;
            await Nexus.ui.auth.showRecoveryCode(code, users().current().name, { intro: 'Este es tu nuevo código de recuperación. El anterior ya no vale.' });
            rerender();
        });
        body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); m.el.querySelector('.modal-buttons .btn:last-child').click(); } });
    }

    function openDelete() {
        const body = document.createElement('div');
        body.innerHTML = `
            <p class="modal-text left">Se borrarán tu cuenta, tu progreso, tus logros y tu puesto en el ranking. No se puede deshacer.</p>
            <label class="field"><span class="form-label">Escribe tu contraseña para confirmar</span>
                <input class="form-control" id="del-pw" type="password" autocomplete="current-password" /></label>
            <p class="alert alert-danger d-flex align-items-start gap-2 fw-semibold text-start form-error" role="alert" hidden></p>`;
        const err = $('.form-error', body);
        const m = Nexus.ui.modal.open({
            title: 'Eliminar cuenta', icon: '🗑️', className: 'modal-sm', body,
            actions: [
                { label: 'Cancelar', kind: 'ghost' },
                { label: 'Eliminar para siempre', kind: 'danger', keepOpen: true, onClick: async (api) => {
                    const pw = $('#del-pw', body).value;
                    err.hidden = true;
                    if (!pw) { err.textContent = 'Escribe tu contraseña.'; err.hidden = false; return false; }
                    const ok = await attempt(api, err, () => users().deleteAccount(pw));
                    if (ok) Nexus.ui.toast('Cuenta eliminada', { icon: '🗑️' });
                    return false;
                } }
            ]
        });
        body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); m.el.querySelector('.modal-buttons .btn:last-child').click(); } });
    }

    const SYNC_TEXT = { synced: '✅ Sincronizada con el servidor', pending: '⏳ Cambios pendientes de guardar', syncing: '🔄 Guardando…',
        offline: '📡 Sin conexión: se guardará al volver', error: '⚠️ Error al guardar', idle: '' };

    Nexus.ui.pages.profile = {
        title: 'Perfil',
        openRecovery,

        render(root) {
            const rerender = () => { Nexus.ui.sidebar.renderUser(); this.render(root); };
            const U = users();
            const user = U.current();
            const data = U.data();
            const lv = Nexus.services.progress.level();
            const A = Nexus.services.achievements;
            const recent = Object.entries(data.achievements).filter(([id]) => A.get(id)).sort((a, b) => b[1] - a[1]).slice(0, 6);
            const RW = Nexus.services.rewards, showcase = RW ? RW.showcase() : [];

            root.innerHTML = `
                <div class="page-body">
                    <section class="profile-hero card card-body${RW && RW.equipped('banner') ? ' banner b-' + esc(RW.equipped('banner')) : ''}" style="--user-color:${esc(Nexus.ui.avatar.accent(user.avatar))}">
                        ${RW && RW.equipped('banner') ? '' : Nexus.ui.brand.decor('hero')}
                        ${C.avatar(user, 'xl')}
                        <div class="profile-hero-info d-flex gap-2 flex-column">
                            <h2>${esc(user.name)}</h2>
                            ${RW && RW.equipped('title') ? Nexus.ui.titleChip(RW.equipped('title'), 'lg') : ''}
                            <p class="text-body-tertiary">${esc(lv.rank.icon)} ${esc(lv.rank.name)} · Nivel ${lv.level} · Miembro desde ${esc(formatDate(user.createdAt))}</p>
                            ${C.progressBar(lv.pct)}
                            <small class="text-body-tertiary">${formatNumber(lv.xp)} / ${formatNumber(lv.next)} XP · ${formatNumber(lv.total)} XP totales · ${esc(formatDuration(data.meta.playTime))} jugados</small>
                        </div>
                        <div class="pf-hero-side d-flex flex-column align-items-stretch gap-2">
                            <a class="rw-wallet" href="#/cosmetics" data-cos-tab="tienda" title="Rombos">${Nexus.ui.celebrate.diamond(18)}<b>${formatNumber(RW ? RW.balance() : 0)}</b><small>Rombos</small></a>
                            <button class="btn btn-ghost" id="pf-edit" type="button">✏️ Cambiar avatar</button>
                            <a class="btn btn-ghost" href="#/cosmetics" data-cos-tab="coleccion">🎨 Personalizar</a>
                        </div>
                    </section>

                    <section class="section card card-body pf-showcase">
                        <div class="section-head mb-3 d-flex align-items-center justify-content-between"><h2 class="section-title"><span>⭐</span> Escaparate</h2>
                            <span class="text-body-tertiary small">${formatNumber(A.points())} puntos de logro</span></div>
                        ${showcase.length ? `<div class="pf-show d-grid">${showcase.map(id => { const d = A.get(id); return `<div class="pf-show-item d-flex flex-column align-items-center text-center rarity-${esc(d.rarity)}">${Nexus.ui.celebrate.badge(d, 'lg')}<b>${esc(d.name)}</b><small>${esc(A.RARITY[d.rarity].label)}</small></div>`; }).join('')}</div>`
                            : C.empty('⭐', 'Tu escaparate está vacío', 'En Logros, pulsa ☆ en hasta 3 logros conseguidos para enseñarlos aquí, en el ranking y en las salas online.')}
                    </section>

                    ${(() => { const PT = Nexus.services.pet; if (!PT || !PT.data() || PT.isHidden()) return ''; const st = PT.streak();
                        return `<section class="section card card-body pf-pet">
                        <div class="section-head mb-3 d-flex align-items-center justify-content-between"><h2 class="section-title"><span>💛</span> ${esc(PT.name())}</h2><a class="link" href="#/pet">Ver a ${esc(PT.name())}</a></div>
                        <div class="pf-pet-row d-flex align-items-center flex-wrap"><span class="pf-pet-art">${Nexus.ui.nexito.mini()}</span>
                            <div class="pf-pet-stats d-grid"><span><b>${formatNumber(st.count)}</b><small>Racha actual</small></span><span><b>${formatNumber(st.best)}</b><small>Mejor racha</small></span>
                            <span><b>${formatNumber(PT.data().caredDays)}</b><small>Días con Nexito</small></span></div></div></section>`; })()}

                    <section class="section card card-body">
                        <div class="section-head mb-3 d-flex align-items-center justify-content-between"><h2 class="section-title"><span>🏅</span> Logros destacados</h2>
                            <a class="link" href="#/achievements">${A.countUnlocked()}/${A.visible().length} · Ver todos</a></div>
                        ${recent.length ? `<div class="ach-list flex-column">${recent.map(([id, at]) => C.achievementCard(A.get(id), at, true)).join('')}</div>`
                            : C.empty('🏅', 'Sin logros aún', 'Juega para empezar tu colección.')}
                    </section>

                    <section class="section card card-body">
                        <h2 class="section-title"><span>🔐</span> Cuenta y seguridad</h2>
                        <p class="text-body-tertiary" id="pf-sync">${esc(SYNC_TEXT[U.sync] || '')}</p>
                        <div class="pf-rc${user.recovery ? '' : ' is-missing'}"><span>${user.recovery
                            ? '🔑 Tienes un <b>código de recuperación</b>. Si lo has perdido, crea otro (el anterior dejará de valer).'
                            : '⚠️ No tienes <b>código de recuperación</b>: si olvidas la contraseña no podrás entrar. Créalo y guárdalo.'}</span>
                            <button class="btn ${user.recovery ? 'btn-ghost' : 'btn-primary'} btn-sm" id="pf-rc" type="button">${user.recovery ? 'Nuevo código' : 'Crear código'}</button></div>
                        <div class="btn-row d-flex flex-wrap">
                            <button class="btn btn-ghost" id="pf-pass" type="button">Cambiar contraseña</button>
                            <button class="btn btn-ghost" id="pf-logout" type="button">Cerrar sesión</button>
                        </div>
                    </section>

                    <section class="section card card-body danger-zone">
                        <h2 class="section-title"><span>⚠️</span> Zona de peligro</h2>
                        <div class="btn-row d-flex flex-wrap">
                            <button class="btn btn-outline-danger" id="pf-reset" type="button">Reiniciar progreso</button>
                            <button class="btn btn-outline-danger" id="pf-delete" type="button">Eliminar cuenta</button>
                        </div>
                    </section>
                </div>`;

            const on = (id, fn) => { const el = $('#' + id, root); if (el) el.addEventListener('click', fn); };
            on('pf-edit', () => openEdit(user, rerender));
            $$('[data-cos-tab]', root).forEach(a => a.addEventListener('click', () => { Nexus.ui.cosmeticsTab = a.dataset.cosTab; }));
            on('pf-pass', () => openPassword(rerender));
            on('pf-rc', () => openRecovery(rerender));
            on('pf-logout', () => Nexus.controllers.session.logout());
            on('pf-reset', async () => {
                const ok = await Nexus.ui.modal.confirm({
                    title: 'Reiniciar progreso', icon: '♻️', danger: true, confirmLabel: 'Reiniciar',
                    message: 'Se borrarán tus estadísticas, historial, XP y logros (también en el ranking). Tus ajustes y tu cuenta se mantienen.'
                });
                if (ok) { U.resetProgress(); Nexus.ui.toast('Progreso reiniciado', { icon: '♻️' }); rerender(); }
            });
            on('pf-delete', openDelete);

            const off = Nexus.bus.on('sync:state', () => { const el = $('#pf-sync', root); if (el) el.textContent = SYNC_TEXT[U.sync] || ''; });
            return () => off();
        }
    };
})();
