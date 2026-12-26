/* ============================================================
   NEXUS ARCADE · ui/sidebar.js
   Barra lateral desplegable.
   - Escritorio: se pliega a una columna de iconos (con tooltips)
     y se vuelve a desplegar; el estado se recuerda.
   - Móvil/tablet: cajón deslizante con fondo oscuro.
   - Al entrar en un juego se pliega sola para dar
     más espacio al tablero, y se restaura al salir.
   - Atajo: Ctrl/Cmd + B.
   ============================================================ */
import { Nexus } from '../core/namespace.js';
(function () {
    'use strict';

    const { esc, $, $$ } = Nexus.util;
    const MOBILE_QUERY = '(max-width: 820px)';

    /*
     * Iconos propios de la barra: dibujo de línea fina (trazo 1.8) con una capa de relleno suave («duotono»)
     * dentro de una pastilla con el color de cada sección. Cuadrícula 24×24.
     */
    const D = 'fill="currentColor" fill-opacity=".22" stroke="none"';       // capa de relleno suave
    const NAV_SVG = {
        home: `<path ${D} d="M5 10.2 12 4.5l7 5.7V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19z"/>
            <path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 9.8V19a1.5 1.5 0 0 0 1.5 1.5h10A1.5 1.5 0 0 0 18.5 19V9.8"/><path d="M10 20.5v-5a2 2 0 0 1 4 0v5"/>`,
        library: `<rect ${D} x="3.5" y="3.5" width="7" height="7" rx="2"/><rect ${D} x="13.5" y="13.5" width="7" height="7" rx="2"/>
            <rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>`,
        achievements: `<circle ${D} cx="12" cy="14.5" r="5.5"/><path d="M8.2 3.5h7.6l-2.3 6.2M8.2 3.5l2.3 6.2"/><circle cx="12" cy="14.5" r="5.5"/>
            <path d="m12 11.9.8 1.6 1.8.3-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.3z" fill="currentColor" stroke="none"/>`,
        pet: `<path ${D} d="M12 20c-4.4 0-7.5-2.7-7.5-6.6C4.5 9 7.6 5 12 5s7.5 4 7.5 8.4c0 3.9-3.1 6.6-7.5 6.6z"/>
            <path d="M12 20c-4.4 0-7.5-2.7-7.5-6.6C4.5 9 7.6 5 12 5s7.5 4 7.5 8.4c0 3.9-3.1 6.6-7.5 6.6z"/><path d="M7.3 7.2 5.6 3.8M16.7 7.2l1.7-3.4"/>
            <circle cx="9.3" cy="12.6" r="1.15" fill="currentColor" stroke="none"/><circle cx="14.7" cy="12.6" r="1.15" fill="currentColor" stroke="none"/><path d="M10.6 15.6a2 2 0 0 0 2.8 0"/>`,
        cosmetics: `<path ${D} d="M7 4h10l4 5.2-9 10.8L3 9.2z"/><path d="M7 4h10l4 5.2-9 10.8L3 9.2z"/><path d="M3 9.2h18M9.5 9.2 12 20l2.5-10.8M9.5 9.2 12 4l2.5 5.2"/>`,
        rankings: `<rect ${D} x="9" y="7.5" width="6" height="13" rx="1"/><path d="M9 20.5V8.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v12"/><path d="M3.5 20.5v-6a1 1 0 0 1 1-1H9M15 11.5h4.5a1 1 0 0 1 1 1v8M2.5 20.5h19"/>
            <path d="m12 2.6.6 1.2 1.3.2-.9.9.2 1.3-1.2-.6-1.2.6.2-1.3-.9-.9 1.3-.2z" fill="currentColor" stroke="none"/>`,
        profile: `<circle ${D} cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3.2"/><path d="M6.3 18.6c1.2-2.2 3.3-3.4 5.7-3.4s4.5 1.2 5.7 3.4"/>`,
        settings: `<path ${D} d="M10.3 3.6a1.8 1.8 0 0 1 3.4 0l.3.9a1.8 1.8 0 0 0 2.4 1l.9-.4a1.8 1.8 0 0 1 2.4 2.4l-.4.9a1.8 1.8 0 0 0 1 2.4l.9.3a1.8 1.8 0 0 1 0 3.4l-.9.3a1.8 1.8 0 0 0-1 2.4l.4.9a1.8 1.8 0 0 1-2.4 2.4l-.9-.4a1.8 1.8 0 0 0-2.4 1l-.3.9a1.8 1.8 0 0 1-3.4 0l-.3-.9a1.8 1.8 0 0 0-2.4-1l-.9.4a1.8 1.8 0 0 1-2.4-2.4l.4-.9a1.8 1.8 0 0 0-1-2.4l-.9-.3a1.8 1.8 0 0 1 0-3.4l.9-.3a1.8 1.8 0 0 0 1-2.4l-.4-.9a1.8 1.8 0 0 1 2.4-2.4l.9.4a1.8 1.8 0 0 0 2.4-1z"/>
            <path d="M10.3 3.6a1.8 1.8 0 0 1 3.4 0l.3.9a1.8 1.8 0 0 0 2.4 1l.9-.4a1.8 1.8 0 0 1 2.4 2.4l-.4.9a1.8 1.8 0 0 0 1 2.4l.9.3a1.8 1.8 0 0 1 0 3.4l-.9.3a1.8 1.8 0 0 0-1 2.4l.4.9a1.8 1.8 0 0 1-2.4 2.4l-.9-.4a1.8 1.8 0 0 0-2.4 1l-.3.9a1.8 1.8 0 0 1-3.4 0l-.3-.9a1.8 1.8 0 0 0-2.4-1l-.9.4a1.8 1.8 0 0 1-2.4-2.4l.4-.9a1.8 1.8 0 0 0-1-2.4l-.9-.3a1.8 1.8 0 0 1 0-3.4l.9-.3a1.8 1.8 0 0 0 1-2.4l-.4-.9a1.8 1.8 0 0 1 2.4-2.4l.9.4a1.8 1.8 0 0 0 2.4-1z"/><circle cx="12" cy="12" r="3"/>`
    };
    const navSvg = (k) => `<svg class="nav-svg d-block overflow-visible" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NAV_SVG[k]}</svg>`;

    const NAV_MAIN = [
        { route: 'home', icon: '🏠', svg: 'home', tone: '#8b9bff', label: 'Inicio' },
        { route: 'library', icon: '🎮', svg: 'library', tone: '#38d9f5', label: 'Biblioteca' },
        { route: 'achievements', icon: '🏅', svg: 'achievements', tone: '#ffc93c', label: 'Logros', badge: true },
        { route: 'pet', icon: '💛', svg: 'pet', tone: '#ff7ac6', label: 'Nexito' },
        { route: 'cosmetics', icon: '💎', svg: 'cosmetics', tone: '#b18cff', label: 'Cosméticos', badge: true },
        { route: 'rankings', icon: '🏆', svg: 'rankings', tone: '#ff9f43', label: 'Rankings' }
    ];
    const NAV_BOTTOM = [
        { route: 'profile', icon: '👤', svg: 'profile', tone: '#3ee0a1', label: 'Perfil' },
        { route: 'settings', icon: '⚙️', svg: 'settings', tone: '#a9b4d0', label: 'Ajustes' }
    ];

    const Sidebar = {
        pref: false,        // preferencia guardada (plegada o no)
        temp: null,         // plegado temporal (modo juego)
        inGame: false,
        mobileOpen: false,
        over: false,        // abierta como cajón encima de un juego a pantalla completa

        init() {
            this.shell = $('#shell');
            this.el = $('#sidebar');
            this.pref = !!Nexus.services.settings.getUI('sidebarCollapsed', false);
            this.mq = window.matchMedia(MOBILE_QUERY);

            $('#sidebar-toggle').addEventListener('click', () => this.toggle());
            $('#sidebar-collapse').addEventListener('click', () => this.toggle());
            document.addEventListener('click', (e) => { if (e.target.closest('[data-nav-open]')) this.openOver(); });
            $('#sidebar-backdrop').addEventListener('click', () => this.closeMobile());
            $('#btn-switch-user').addEventListener('click', () => Nexus.controllers.session.logout());

            document.addEventListener('keydown', (e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && this.shell && !this.shell.hidden) {
                    e.preventDefault(); this.toggle();
                } else if (e.key === 'Escape' && this.mobileOpen) {
                    this.closeMobile();
                }
            });
            this.mq.addEventListener('change', () => { this.closeMobile(); this.apply(); });

            // Avisa a los juegos cuando termina la animación para que reajusten su tamaño
            this.el.addEventListener('transitionend', (e) => {
                if (e.propertyName === 'width' || e.propertyName === 'transform') Nexus.bus.emit('layout:change');
            });

            // Vista del modelo: la tarjeta de la cuenta se repinta cuando cambian la cuenta, el nivel o los Rombos
            const repaint = (s, prev) => { if (s !== prev) this.renderUser(); };
            Nexus.model.session.subscribe((s, prev) => { if (s.user !== prev.user || s.look !== prev.look) repaint(s, prev); });
            Nexus.model.progress.subscribe(repaint);
            Nexus.model.wallet.subscribe(repaint);
            Nexus.bus.on('favs:change', () => this.buildNav());
            Nexus.bus.on('user:login', () => this.buildNav());
            Nexus.bus.on('user:update', () => this.buildNav());
            Nexus.bus.on('rewards:change', () => this.paintBadges());
            Nexus.bus.on('rewards:catalog', () => this.paintBadges());
            ['rewards:missions', 'rewards:claimable', 'rewards:claim', 'progress:update'].forEach(ev => Nexus.bus.on(ev, () => this.paintBadges()));
            Nexus.ui.launcher.topbar.init();

            this.buildNav();
            this.apply();
        },

        isMobile() { return this.mq.matches; },
        effective() { return this.temp !== null ? this.temp : this.pref; },

        buildNav() {
            const link = (n) => `
                <a class="nav-item${n.svg ? ' nav-main' : ''}" href="#/${esc(n.route)}" data-route="${esc(n.route)}" data-tooltip="${esc(n.label)}"${n.tone ? ` style="--tone:${esc(n.tone)}"` : ''}>
                    <span class="nav-icon text-center flex-shrink-0" aria-hidden="true">${n.svg ? navSvg(n.svg) : esc(n.icon)}</span>
                    <span class="nav-label overflow-hidden">${esc(n.label)}</span>${n.badge ? `<span class="nav-badge rounded-pill" data-nav-badge="${esc(n.route)}" hidden></span>` : ''}
                </a>`;
            const CO = Nexus.games.collections;
            const gameLink = (g) => link({ route: 'game/' + g.id, icon: g.emoji, label: g.name });
            const favs = CO.favs().map(id => Nexus.games.registry.get(id)).filter(Boolean);
            const open = Nexus.services.settings.getUI('navOpen', null) || {};
            const groups = CO.withGames().map(c => `
                <details class="nav-col" data-col="${esc(c.id)}" style="--col:${esc(c.color)}" ${open[c.id] === true ? 'open' : ''}>
                    <summary class="nav-col-head fw-medium position-relative align-items-center user-select-none text-nowrap" data-tooltip="${esc(c.name)}"><span class="nav-col-emo" aria-hidden="true">${esc(c.emoji)}</span><span class="nav-label overflow-hidden">${esc(c.name)}</span><small>${c.list.length}</small></summary>
                    ${c.list.map(gameLink).join('')}
                </details>`).join('');

            $('#sidebar-nav').innerHTML = `
                <div class="d-flex flex-column gap-1">${NAV_MAIN.map(link).join('')}</div>
                ${favs.length ? `<div class="d-flex flex-column gap-1 nav-favs"><span class="nav-heading d-flex align-items-center gap-2 fw-bold text-uppercase text-nowrap"><span class="nav-col-emo">★</span><span class="nav-label overflow-hidden">Favoritos</span></span>${favs.map(gameLink).join('')}</div>` : ''}
                <div class="d-flex flex-column gap-1 nav-games"><span class="nav-heading d-flex align-items-center gap-2 fw-bold text-uppercase text-nowrap nav-heading-main"><span class="nav-label overflow-hidden">Categorías</span></span>${groups}</div>
                <div class="d-flex flex-column gap-1 nav-group-bottom mt-auto">${NAV_BOTTOM.map(link).join('')}</div>`;

            this.paintBadges();
            $$('#sidebar-nav .nav-item').forEach(a => a.addEventListener('click', () => this.closeMobile()));
            $$('#sidebar-nav .nav-col').forEach(d => d.addEventListener('toggle', () => {
                const st = Nexus.services.settings.getUI('navOpen', null) || {};
                st[d.dataset.col] = d.open; Nexus.services.settings.setUI('navOpen', st);
            }));
            if (this.current) this.setActive(this.current);
        },

        /** Avisos del menú: paquetes nuevos de la Tienda por descubrir (Cosméticos) y misiones por reclamar (Logros). */
        paintBadges() {
            const RW = Nexus.services.rewards, on = !!(RW && Nexus.services.users.current());
            const paint = (route, fn, label) => {
                const b = $(`[data-nav-badge="${route}"]`); if (!b) return;
                let n = 0;
                try { n = on ? fn() : 0; } catch (e) { n = 0; }
                b.hidden = !n; b.textContent = n ? String(n) : ''; b.title = n ? label(n) : '';
            };
            paint('cosmetics', () => RW.packsToReveal(), n => `${n} paquete${n === 1 ? '' : 's'} nuevo${n === 1 ? '' : 's'} por descubrir`);
            paint('achievements', () => RW.pendingClaims(), n => `${n} recompensa${n === 1 ? '' : 's'} por reclamar en Misiones`);
        },

        setActive(routeKey) {
            this.current = routeKey;
            $$('#sidebar-nav .nav-item').forEach(a => {
                const on = a.dataset.route === routeKey;
                a.classList.toggle('active', on);
                if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
            });
        },

        renderUser() {
            const M = Nexus.model, user = M.session.get().user;      // vista del modelo (lo rellena SessionController)
            if (!user) return;
            const lv = M.progress.get();
            const card = $('#user-card');
            card.style.setProperty('--user-color', Nexus.ui.avatar.accent(user.avatar));
            Nexus.ui.avatar.set($('#user-avatar'), user.avatar, Nexus.ui.avatar.pick(42));
            Nexus.ui.avatar.applyFrame($('#user-avatar').parentElement);
            $('#user-name').textContent = user.name;
            const tt = $('#user-title'), tid = M.session.get().look ? M.session.get().look.title : '';
            const tchip = tid && Nexus.ui.titleChip ? Nexus.ui.titleChip(tid, 'sm') : '';
            if (tt) { tt.innerHTML = tchip; tt.hidden = !tchip; }
            $('#user-rank').textContent = `${lv.rank ? `${lv.rank.icon} ${lv.rank.name} · ` : ''}Nivel ${lv.level}`;
            $('#user-xp-fill').style.width = lv.pct + '%';
            $('#user-xp-text').textContent = `${Nexus.util.formatNumber(lv.xp)} / ${Nexus.util.formatNumber(lv.next)} XP`;
            const chip = $('#topbar-level');
            if (chip) chip.textContent = `Nivel ${lv.level}`;
            card.title = `${user.name} · ver perfil`;
            Nexus.ui.launcher.topbar.renderUser();
            this.renderSync();
        },

        renderSync() {
            const dot = $('#sync-dot');
            if (!dot) return;
            const st = Nexus.model.session.get().sync;
            const labels = { synced: 'Guardado en el servidor', pending: 'Cambios pendientes de guardar', syncing: 'Guardando…',
                offline: 'Sin conexión: se guardará al volver', error: 'Error al guardar', idle: '' };
            dot.dataset.state = st;
            dot.title = labels[st] || '';
        },

        // ── Plegar / desplegar ──────────────────────────────
        toggle() {
            if (this.isMobile()) {
                this.mobileOpen ? this.closeMobile() : this.openMobile();
                return;
            }
            const next = !this.effective();
            if (this.inGame) this.temp = next;
            else { this.pref = next; Nexus.services.settings.setUI('sidebarCollapsed', next); }
            this.apply();
        },

        setCollapsed(value) {
            this.pref = !!value;
            Nexus.services.settings.setUI('sidebarCollapsed', this.pref);
            this.apply();
        },

        openMobile() { this.mobileOpen = true; this.apply(); },
        closeMobile() { if (this.mobileOpen) { this.mobileOpen = this.over = false; this.apply(); } },
        /** Navegación como cajón por encima de un juego a pantalla completa (a cualquier ancho). La abre cualquier botón con data-nav-open. */
        openOver() { this.over = this.mobileOpen = true; this.apply(); const a = $('#sidebar-nav .nav-item'); if (a) a.focus({ preventScroll: true }); },

        enterGame() {
            this.inGame = true;
            this.temp = !this.pref ? true : null;   // al jugar se pliega sola (y se restaura al salir)
            this.apply();
        },
        exitGame() {
            this.inGame = false;
            this.temp = null;
            this.apply();
        },

        apply() {
            if (!this.shell) return;
            const mobile = this.isMobile() || !!this.over;
            const collapsed = !mobile && this.effective();
            this.shell.classList.toggle('collapsed', collapsed);
            this.shell.classList.toggle('mobile-open', mobile && this.mobileOpen);
            this.shell.classList.toggle('nav-over', !!this.over);
            document.body.classList.toggle('no-scroll', mobile && this.mobileOpen);

            const expanded = mobile ? this.mobileOpen : !collapsed;
            ['sidebar-toggle', 'sidebar-collapse'].forEach(id => {
                const b = document.getElementById(id);
                if (!b) return;
                b.setAttribute('aria-expanded', String(expanded));
                b.setAttribute('aria-label', expanded ? 'Plegar barra lateral' : 'Desplegar barra lateral');
            });
            // En móvil, el contenido del cajón no debe recibir foco mientras está oculto
            if (mobile) {
                if (this.mobileOpen) this.el.removeAttribute('inert'); else this.el.setAttribute('inert', '');
            } else this.el.removeAttribute('inert');
            // Sin animación (p. ej. al cambiar entre móvil/escritorio) también hay que avisar
            clearTimeout(this._t);
            this._t = setTimeout(() => Nexus.bus.emit('layout:change'), 350);
        }
    };

    Nexus.ui.sidebar = Sidebar;
})();
