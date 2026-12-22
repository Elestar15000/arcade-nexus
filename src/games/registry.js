/* ============================================================
   NEXUS ARCADE · games/registry.js
   Registro de juegos. Cada entrada es la FICHA del juego (meta.js:
   id, nombre, modos, métricas…) y su cargador: el código se trae
   la primera vez que se abre (load) y entonces se puede montar.
     register(meta, load)  lo hace games/catalog.js
     get(id)               ficha (+ mount(raíz, ctx) cuando está cargado)
     load(id) → Promise    trae el código (una vez) y devuelve la entrada
     preload(id)           lo mismo, sin esperar (al pasar por encima…)
   Contrato del juego: games/sdk.js.
   ============================================================ */
import { Nexus } from '../core/namespace.js';
(function () {
    'use strict';

    const games = new Map();

    /** Juegos anunciados pero aún no disponibles. */
    const COMING_SOON = [];

    Nexus.games.registry = {
        register(meta, load) {
            if (games.has(meta.id)) throw new Error('Juego duplicado: ' + meta.id);
            // Cada juego se muestra con su logotipo de línea (ui/icons.js) en lugar de su emoji
            const def = Object.assign({ tags: [], modes: [], metrics: [{ id: 'score', label: 'Puntuación' }] }, meta);
            if (Nexus.ui && Nexus.ui.icons) def.emoji = Nexus.ui.icons.logo(meta.id, meta.emoji);
            let plugin = null, pending = null;
            def.loaded = false;
            /** Monta el juego (ya cargado). Las pruebas lo pueden envolver para capturar la instancia. */
            def.mount = (root, ctx) => {
                if (!plugin) throw new Error(`El juego ${meta.id} aún no está cargado`);
                return plugin.mount(meta.id, root, ctx);
            };
            def.load = () => {
                if (plugin) return Promise.resolve(def);
                if (!pending) {
                    if (typeof load !== 'function') return Promise.reject(new Error('Juego sin código: ' + meta.id));
                    pending = load().then((mod) => {
                        const p = mod && mod.default;
                        if (!p || !p.ids || !p.ids.includes(meta.id)) throw new Error(`El código de ${meta.id} no define su plugin`);
                        plugin = p; def.loaded = true;
                        return def;
                    }).catch((e) => { pending = null; throw e; });
                }
                return pending;
            };
            games.set(meta.id, def);
        },
        get: (id) => games.get(id),
        available: () => Array.from(games.values()),
        comingSoon: () => COMING_SOON.slice(),
        load(id) {
            const g = games.get(id);
            return g ? g.load() : Promise.reject(new Error('Juego desconocido: ' + id));
        },
        preload(id) { const g = games.get(id); if (g && !g.loaded) g.load().catch(() => { /* se reintenta al abrirlo */ }); }
    };
})();
