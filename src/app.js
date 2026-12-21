/* ============================================================
   NEXUS ARCADE · app.js
   Punto de entrada: conecta servicios y UI, restaura la sesión
   y decide si mostrar el acceso (login) o la aplicación.
   ============================================================ */
(function () {
    'use strict';

    const { $ } = Nexus.util;

    Nexus.app = {
        /** Cierra la sesión limpiando antes la página activa (guarda partidas en curso). */
        logout() {
            Nexus.ui.router.reset();
            Nexus.services.users.logout();
        }
    };

    function showApp() {
        Nexus.ui.auth.hide();
        $('#shell').hidden = false;
        Nexus.ui.sidebar.renderUser();
        Nexus.services.achievements.evaluateSilently();
        Nexus.ui.router.start();
    }

    function showAuth() {
        Nexus.ui.router.reset();
        Nexus.ui.sidebar.closeMobile();
        Nexus.services.settings.apply();
        document.title = 'Nexus Arcade';
        Nexus.ui.auth.show();
    }

    function boot() {
        const users = Nexus.services.users;
        Nexus.services.settings.apply();

        new Nexus.ui.BackgroundParticles($('#bg-particles'));
        Nexus.ui.sidebar.init();
        Nexus.ui.router.init($('#view'));

        Nexus.bus.on('user:login', showApp);
        Nexus.bus.on('user:logout', showAuth);
        // Aviso de nivel al subir (los logros ya tienen el suyo)
        Nexus.bus.on('settings:change', () => Nexus.ui.sidebar.renderUser());
        Nexus.bus.on('user:update', () => Nexus.ui.sidebar.renderUser());
        Nexus.bus.on('sync:state', () => Nexus.ui.sidebar.renderSync());
        // Datos traídos del servidor (otro dispositivo): refresca la página abierta
        Nexus.bus.on('progress:update', (e) => {
            const inGame = Nexus.ui.router.current && Nexus.ui.router.current.name === 'game';
            // Datos nuevos del servidor: se repinta la página (salvo dentro de un juego, que ya enseña su resultado)
            if (e && (e.synced || (e.adopted && !inGame))) { Nexus.ui.sidebar.renderUser(); Nexus.ui.router.render(); }
        });

        // Sesión persistente: si la hay, se entra directamente sin pasar por el login
        if (!users.restoreSession()) showAuth();
        // Mantenimiento, pop-ups del administrador y suspensiones
        Nexus.services.notices.start();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();
