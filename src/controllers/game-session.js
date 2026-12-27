/* ============================================================
   NEXUS ARCADE · controllers/game-session.js
   GameSessionController: abre y cierra una partida.
     · trae el código del juego si aún no está (registry.load)
     · abre la partida en el servidor (billete con la hora de inicio)
     · monta el juego con su CONTEXTO (games/sdk.js): una fachada
       mínima sobre los servicios; el juego no ve nada más
     · al salir, lo desmonta y suelta sus suscripciones
   El router le pasa la raíz de la página: open(id, raíz) → cerrar().
   ============================================================ */
import { Nexus } from '../core/namespace.js';
import { arcade, bindContext } from '../games/sdk.js';

const S = Nexus.services;

/** Contexto de una partida (lo que hay detrás de `arcade`). */
function createHost(gameId) {
    const subs = [];
    const settings = S.settings;
    return {
        gameId,
        finish: (result) => S.progress.recordGame(result),
        stats: (game) => S.progress.stats(game || gameId),
        modeStats: (game, mode) => S.progress.modeStats(game || gameId, mode),
        level: () => S.progress.level(),
        player: () => (S.users ? S.users.current() : null),
        identity() {
            const u = (S.users && S.users.current()) || {};
            const RW = S.rewards, on = RW && RW.data();
            return {
                id: u.id || '', name: u.name || 'Jugador', avatar: u.avatar || 'nx-nexo', color: u.color || '#8b5cf6',
                level: S.progress.level().level,
                title: on ? RW.title() : '', frame: on ? RW.frame() : '', banner: on ? RW.equipped('banner') : ''
            };
        },
        /** La mascota del jugador: { name, outfit } (outfit: ids de lo que lleva puesto Nexito). */
        pet: () => (S.pet && S.pet.data() ? { name: S.pet.name(), outfit: S.pet.outfit() } : { name: 'Nexito', outfit: {} }),
        data: () => (S.users ? S.users.data() : null),
        save: () => S.users.saveData(),
        on(event, fn) { const off = Nexus.bus.on(event, fn); subs.push(off); return off; },
        emit: (event, payload) => Nexus.bus.emit(event, payload),
        settings: {
            get: (k) => settings.get(k), set: (k, v) => settings.set(k, v),
            getUI: (k, d) => settings.getUI(k, d), setUI: (k, v) => settings.setUI(k, v),
            betaOn: (id) => !!(settings.betaOn && settings.betaOn(id)),
            betaUnlocked: (id) => !!(settings.betaUnlocked && settings.betaUnlocked(id)),
            get BETA() { return settings.BETA || []; }
        },
        audio: Nexus.audio,
        net: Nexus.net,
        leaderboard: S.leaderboard,
        local: { get: (k, d) => Nexus.storage.get(k, d), set: (k, v) => Nexus.storage.set(k, v), remove: (k) => Nexus.storage.remove(k) },
        /** Suelta las suscripciones que hizo el juego (al salir). */
        dispose() { while (subs.length) { try { subs.pop()(); } catch (e) { /* ya estaba suelta */ } } }
    };
}

const esc = (s) => Nexus.util.esc(String(s));

Nexus.controllers.game = {
    /** La partida montada ahora (para el resto de la interfaz): { id, instance } o null. */
    current: null,

    /** Monta el juego en `root`. Devuelve la función que lo cierra. */
    open(id, root) {
        const entry = Nexus.games.registry.get(id);
        if (!entry) throw new Error('Juego desconocido: ' + id);
        let closed = false, inst = null, host = null;
        if (S.users) S.users.prepareGame(id);           // abre la partida en el servidor mientras se carga

        const mount = () => {
            if (closed) return;
            root.innerHTML = '';
            host = createHost(id);
            bindContext(host);
            inst = entry.mount(root, arcade);
            // Todos los juegos llevan la piel de la identidad (fondo, tarjetas, menús y botones)
            const g = root.querySelector('.game'); if (g) g.classList.add('nx-skin');
            Nexus.ui.gameSettings.attach(root, id);
            Nexus.ui.gameBar.attach(root, id);           // nombre, cifras y ⚙️ en la barra superior
            this.current = { id, instance: inst };
        };
        const fail = (e) => {
            if (closed) return;
            console.error('[juego] no se pudo cargar', id, e);
            root.innerHTML = `<div class="empty-state d-flex flex-column align-items-center gap-2 text-center text-body-secondary"><div class="empty-emoji mb-1">📡</div><h2>No se pudo cargar ${esc(entry.name)}</h2>
                <p>Revisa la conexión y vuelve a intentarlo.</p><button class="btn btn-primary" type="button" data-retry>Reintentar</button></div>`;
            const b = root.querySelector('[data-retry]');
            if (b) b.addEventListener('click', () => { root.innerHTML = ''; load(); });
        };
        const load = () => {
            root.innerHTML = '<div class="game-loading" role="status" aria-live="polite"><span class="spinner-border" aria-hidden="true"></span> Cargando…</div>';
            entry.load().then(mount).catch(fail);
        };
        if (entry.loaded) mount(); else load();         // ya descargado: se monta al momento, como antes (y un error lo ve el router)

        return () => {
            closed = true;
            if (!this.current || this.current.instance === inst) Nexus.ui.gameBar.detach();
            if (S.users) S.users.prepareGame(null);
            if (this.current && this.current.instance === inst) this.current = null;
            try { if (inst && inst.destroy) inst.destroy(); }
            finally { if (host) host.dispose(); }
        };
    }
};
