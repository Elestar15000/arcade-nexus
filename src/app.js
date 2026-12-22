/* ============================================================
   NEXUS ARCADE · app.js
   Arranque (lo importa main.js el último): conecta las vistas con
   los controladores, restaura la sesión y decide si mostrar el
   acceso (login) o la aplicación.
   ============================================================ */
import { Nexus } from './core/namespace.js';
(function () {
    'use strict';

    const { $ } = Nexus.util;

    Nexus.app = {
        /** Cierra la sesión (el controlador desmonta antes la página activa: guarda partidas en curso). */
        logout() { Nexus.controllers.session.logout(); }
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
        Nexus.services.settings.apply();

        new Nexus.ui.BackgroundParticles($('#bg-particles'));
        Nexus.ui.sidebar.init();
        Nexus.ui.router.init($('#view'));

        Nexus.bus.on('user:login', showApp);
        Nexus.bus.on('user:logout', showAuth);
        // Aviso de nivel al subir (los logros ya tienen el suyo)
        Nexus.bus.on('settings:change', () => Nexus.ui.sidebar.renderUser());
        // La tarjeta de la cuenta se repinta con el modelo (cuenta, nivel, Rombos y estado del guardado)
        Nexus.model.session.subscribe((s, prev) => { if (s.user && s.sync !== prev.sync) Nexus.ui.sidebar.renderSync(); });
        // Datos traídos del servidor (otro dispositivo): refresca la página abierta
        Nexus.bus.on('progress:update', (e) => {
            const inGame = Nexus.ui.router.current && Nexus.ui.router.current.name === 'game';
            // Datos nuevos del servidor: se repinta la página (salvo dentro de un juego, que ya enseña su resultado)
            if (e && (e.synced || (e.adopted && !inGame))) { Nexus.ui.sidebar.renderUser(); Nexus.ui.router.render(); }
        });

        // Sesión persistente: si la hay, se entra directamente sin pasar por el login
        if (!Nexus.controllers.session.restore()) showAuth();
        // Mantenimiento, pop-ups del administrador y suspensiones
        Nexus.services.notices.start();
    }

    Nexus.app.boot = boot;
})();

/** Arranca la interfaz (lo llama main.js, la raíz de composición). */
export const boot = () => {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => Nexus.app.boot(), { once: true });
    else Nexus.app.boot();
};
