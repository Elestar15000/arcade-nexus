/* ============================================================
   NEXUS ARCADE · services/avatars.js
   Catálogo de avatares PNG (assets/avatars/manifest.js).
   · list(), collections(), get(id)      → entradas del catálogo
   · resolve(valor)                       → id válido a partir de un id, un emoji antiguo o nada
   · url(id, 256|512)                     → ruta del PNG
   · isValid(id), fromLegacy(emoji)
   · isUnlocked(avatar)                   → para avatares de recompensa (campo `unlock`)
   · applyDb({ default, collections, avatars }) → los iconos de perfil de la BASE DE DATOS
   · syncRewards(items)                  → los de recompensa: los del catálogo de cosméticos, en su orden
                                            (avatars/catalog.json del repo de datos, vía el catálogo
                                            de cosméticos): nombres, colecciones, ocultos, nuevos y
                                            PNG subidos desde el panel (se sirven en /app/avatars/<id>.png)
   · add({ id, name, src })               → avatar de recompensa nuevo del catálogo editable
                                            (panel de administración; imagen en `src`)
   ============================================================ */
import { Nexus } from '../core/namespace.js';
(function () {
    'use strict';

    const M = (Nexus.data && Nexus.data.avatars) || { base: 'assets/avatars/', default: 'nx-nexo', collections: [], avatars: [], legacy: {} };
    const ID_RE = /^[a-z]{2}-[a-z0-9-]{2,24}$/;
    const noVS = (s) => String(s).replace(/[️\u{1F3FB}-\u{1F3FF}]/gu, '');

    let COLS = new Map(M.collections.map(c => [c.id, c]));
    /** Carpeta original de cada PNG de la web (si en la base de datos se mueve de colección, el archivo sigue ahí). */
    const ORIG_COL = new Map(M.avatars.map(a => [a.id, a.collection]));
    const BY_ID = new Map();
    for (const a of M.avatars) {
        const col = COLS.get(a.collection) || {};
        BY_ID.set(a.id, Object.freeze(Object.assign({ accent: col.accent || '#FFD43B', tags: [] }, a, {
            collectionName: col.name || a.collection
        })));
    }
    const LEGACY = new Map(Object.entries(M.legacy || {}).map(([k, v]) => [noVS(k), v]));

    const Avatars = {
        DEFAULT: M.default,
        ID_RE,
        manifest: M,

        list: () => Array.from(BY_ID.values()),
        collections: () => M.collections.map(c => Object.assign({}, c, { avatars: Avatars.list().filter(a => a.collection === c.id && !a.hidden) })),
        get: (id) => BY_ID.get(id) || null,
        isValid: (id) => typeof id === 'string' && BY_ID.has(id),
        fromLegacy: (emoji) => LEGACY.get(noVS(emoji || '')) || null,

        /** Id válido para cualquier valor guardado: id actual, emoji de la versión anterior o vacío. */
        resolve(value) {
            if (Avatars.isValid(value)) return value;
            return Avatars.fromLegacy(value) || M.default;
        },
        /** Entrada del catálogo para cualquier valor (nunca null). */
        info: (value) => BY_ID.get(Avatars.resolve(value)) || BY_ID.get(M.default),

        add({ id, name, src }) {
            if (!ID_RE.test(id || '') || !src) return null;
            const col = COLS.get('recompensas') || {};
            const a = Object.freeze({ id, name: name || id, collection: 'recompensas', collectionName: col.name || 'Recompensas', accent: col.accent || '#FFD43B', tags: [], src, unlock: { reward: 'av:' + id } });
            // También sustituye la imagen de un icono que ya existe (se cambió su PNG desde el panel)
            const prev = BY_ID.get(id), entry = prev ? Object.freeze({ ...prev, name: name || prev.name, src }) : a;
            BY_ID.set(id, entry);
            const i = M.avatars.findIndex(x => x.id === id);
            if (i >= 0) M.avatars[i] = { ...M.avatars[i], src }; else M.avatars.push({ id, collection: 'recompensas', name: a.name, src, unlock: a.unlock });
            return entry;
        },

        /**
         * Iconos de perfil de la base de datos. Sustituye los de serie (manifest.js) y mantiene los de recompensa
         * (colección «recompensas», que van con el catálogo de cosméticos). img = sha del PNG subido desde el panel.
         */
        applyDb(db) {
            if (!db || !Array.isArray(db.avatars) || !db.avatars.length) return false;
            const rewards = M.avatars.filter(a => a.collection === 'recompensas');
            const cols = (Array.isArray(db.collections) && db.collections.length ? db.collections : M.collections).filter(c => c && c.id);
            if (!cols.some(c => c.id === 'recompensas')) { const rc = M.collections.find(c => c.id === 'recompensas'); if (rc) cols.push(rc); }
            M.collections = cols;
            COLS = new Map(cols.map(c => [c.id, c]));
            const list = db.avatars.filter(a => a && ID_RE.test(a.id || '') && a.collection !== 'recompensas').map(a => ({ id: a.id, collection: a.collection, name: a.name || a.id, tags: Array.isArray(a.tags) ? a.tags : [], ...(a.hidden ? { hidden: true } : {}), ...(a.img ? { img: a.img } : {}) }));
            M.avatars = list.concat(rewards.filter(r => !list.some(a => a.id === r.id)));
            const keepSrc = new Map([...BY_ID.values()].filter(a => a.src).map(a => [a.id, a.src]));
            BY_ID.clear();
            for (const a of M.avatars) {
                const col = COLS.get(a.collection) || {};
                BY_ID.set(a.id, Object.freeze(Object.assign({ accent: col.accent || '#FFD43B', tags: [] }, a, { collectionName: col.name || a.collection }, keepSrc.has(a.id) ? { src: keepSrc.get(a.id) } : {})));
            }
            if (db.default && BY_ID.has(db.default)) { M.default = db.default; Avatars.DEFAULT = db.default; }
            return true;
        },

        /**
         * Iconos de recompensa según el catálogo de cosméticos (items av:rw-…): sólo los que existen y en su orden.
         * Los borrados desde el panel dejan de salir en «Elegir icono» (antes seguían, bloqueados).
         */
        syncRewards(items) {
            if (!Array.isArray(items)) return false;
            const col = COLS.get('recompensas') || {};
            const prev = new Map(M.avatars.filter(a => a.collection === 'recompensas').map(a => [a.id, a]));
            const seen = new Set();
            const next = items.filter(x => x && ID_RE.test(x.id || '') && !seen.has(x.id) && seen.add(x.id)).map(x => {
                const p = prev.get(x.id);
                return p ? { ...p, name: x.name || p.name } : { id: x.id, collection: 'recompensas', name: x.name || x.id, unlock: { reward: 'av:' + x.id }, ...(x.image ? { src: x.image } : {}) };
            });
            for (const id of prev.keys()) if (!seen.has(id)) BY_ID.delete(id);
            M.avatars = M.avatars.filter(a => a.collection !== 'recompensas').concat(next);
            for (const a of next) {
                const old = BY_ID.get(a.id);
                BY_ID.delete(a.id);                 // se vuelve a meter al final: el orden del Map es el del selector
                BY_ID.set(a.id, Object.freeze(Object.assign({ accent: col.accent || '#FFD43B', tags: [] }, a, { collectionName: col.name || 'Recompensas' }, old && old.src ? { src: old.src } : {})));
            }
            return true;
        },

        url(value, size = 256) {
            const a = Avatars.info(value);
            if (!a) return '';
            if (a.src) return a.src;
            if (a.img) {
                const API = (typeof Nexus !== 'undefined' && Nexus.backend && Nexus.backend.base) || '';
                if (API) return `${API}/avatars/${a.id}.png?v=${a.img}`;
            }
            const s = size > 256 ? 512 : 256;
            return `${M.base}${ORIG_COL.get(a.id) || a.collection}/${a.id}-${s}.png`;
        },

        /** ¿Puede elegirlo el jugador actual? (los que no tienen `unlock` siempre) */
        isUnlocked(a) {
            if (!a || !a.unlock) return true;
            const u = a.unlock;
            try {
                if (u.reward) return !!(Nexus.services.rewards && Nexus.services.rewards.owns(u.reward));
                if (u.level) return Nexus.services.progress.level().level >= u.level;
                if (u.achievement) return !!(Nexus.services.users.data() || { achievements: {} }).achievements[u.achievement];
            } catch (e) { /* sin sesión todavía */ }
            return false;
        },
        unlockText(a) {
            if (!a || !a.unlock) return '';
            if (a.unlock.reward) {
                const it = Nexus.services.rewards && Nexus.services.rewards.item(a.unlock.reward);
                return it ? `${it.desc} ${it.price ? `También en la tienda (${it.price} Rombos).` : ''}`.trim() : 'Avatar de recompensa';
            }
            if (a.unlock.level) return `Desbloquéalo al llegar al nivel ${a.unlock.level}`;
            if (a.unlock.achievement) {
                const A = Nexus.services.achievements && Nexus.services.achievements.get(a.unlock.achievement);
                return `Desbloquéalo con el logro «${A ? A.name : a.unlock.achievement}»`;
            }
            return 'Bloqueado';
        }
    };

    Nexus.services.avatars = Avatars;
})();
