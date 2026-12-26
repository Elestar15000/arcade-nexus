/* ============================================================
   NEXUS ARCADE · games/sdk.js
   Contrato de los juegos (fase 5b): cada juego es un PLUGIN.

   Un juego tiene dos partes:
     · games/<juego>/meta.js  FICHA, siempre cargada: { meta } (o
       { metas } si el archivo trae varios juegos) y achievements(A),
       que devuelve sus logros. La leen el catálogo, las páginas, los
       logros y el servidor (tools/build/web-catalog.mjs).
     · games/<juego>/game.js  CÓDIGO, que se descarga al abrir el
       juego (import() desde games/catalog.js). Exporta por defecto
       definePlugin({ <id>: (raíz, ctx) => instancia }).
       La instancia tiene destroy() y, si quiere, getSnapshot().

   El juego no ve servicios, almacenes ni la API: sólo su contexto
   (ctx, aquí `arcade`), una fachada mínima que monta el controlador
   de la partida (controllers/game-session.js):
     arcade.finish(resultado)       registra la partida (antes progress.recordGame)
     arcade.stats(juego) · modeStats(juego, modo) · level()
     arcade.settings.get/set/getUI/setUI/betaOn
     arcade.player() · identity()   cuenta actual y su ficha pública
     arcade.pet()                   su Nexito: { name, outfit } (lo que lleva puesto)
     arcade.data() · save()          partidas guardadas del jugador (en su cuenta)
     arcade.local.get/set/remove     partidas a medias (en este dispositivo)
     arcade.audio.play(sonido)
     arcade.on(evento, fn) · emit()  eventos (se sueltan solos al salir)
     arcade.net · leaderboard        multijugador y ranking (placas)
   Un juego puede usar además los componentes de interfaz (Nexus.ui)
   y las utilidades puras (Nexus.util, Nexus.clock, Nexus.core.hash).
   ============================================================ */

/** El contexto con el que se montó la última partida (lo pone el controlador antes de montar). */
let host = null;
const need = () => {
    if (!host) throw new Error('El juego no tiene contexto: se monta desde GameSessionController');
    return host;
};

/** Contexto de la partida (ctx). Es siempre el mismo objeto: delega en el contexto de la partida en curso. */
export const arcade = {
    get gameId() { return host ? host.gameId : null; },
    finish: (result) => need().finish(result),
    stats: (game) => need().stats(game),
    modeStats: (game, mode) => need().modeStats(game, mode),
    level: () => need().level(),
    player: () => (host ? host.player() : null),
    identity: () => need().identity(),
    pet: () => need().pet(),
    data: () => (host ? host.data() : null),
    save: () => need().save(),
    on: (event, fn) => need().on(event, fn),
    emit: (event, payload) => need().emit(event, payload),
    settings: {
        get: (key) => need().settings.get(key),
        set: (key, value) => need().settings.set(key, value),
        getUI: (key, fallback) => need().settings.getUI(key, fallback),
        setUI: (key, value) => need().settings.setUI(key, value),
        betaOn: (id) => need().settings.betaOn(id),
        betaUnlocked: (id) => need().settings.betaUnlocked(id),
        /** Modos BETA que existen ({ id, game, key, name, icon, desc }). */
        get BETA() { return host ? host.settings.BETA : []; }
    },
    audio: { play: (name, opts) => { if (host) host.audio.play(name, opts); } },
    /** Almacén local del dispositivo (partidas a medias): get(clave, def) · set(clave, valor) · remove(clave). */
    local: {
        get: (key, fallback) => need().local.get(key, fallback),
        set: (key, value) => need().local.set(key, value),
        remove: (key) => need().local.remove(key)
    },
    get net() { return need().net; },
    get leaderboard() { return need().leaderboard; }
};

/** Lo usa el controlador de la partida: fija el contexto antes de montar el juego. */
export function bindContext(context) { host = context; }

/**
 * Define el plugin de un archivo de juego. mounts: { id: (raíz, ctx) → instancia }.
 * Devuelve { ids, mount(id, raíz, ctx) }: lo que carga games/catalog.js.
 */
export function definePlugin(mounts) {
    const ids = Object.keys(mounts);
    if (!ids.length) throw new Error('definePlugin: sin juegos');
    return Object.freeze({
        ids,
        mount(id, root, ctx = arcade) {
            const fn = mounts[id];
            if (typeof fn !== 'function') throw new Error('Este archivo no trae el juego ' + id);
            return fn(root, ctx);
        }
    });
}
