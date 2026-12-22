/* ============================================================
   NEXUS ARCADE · services/progress.js
   XP / niveles, estadísticas por juego y modo, historial de
   partidas, racha de días y tiempo total jugado.

   Los juegos sólo llaman a `recordGame(payload)`; este servicio
   se encarga de todo lo demás (stats, XP, logros, guardado).
   Fase 4: quien decide es el SERVIDOR (comando game.finish). Aquí se
   calcula lo mismo con las mismas reglas (packages/domain) sólo para
   enseñarlo al momento; al responder el servidor, la web adopta su
   resultado (users.finishGame).
   ============================================================ */
import { Nexus } from '../core/namespace.js';
(function () {
    'use strict';

    const { dayKey } = Nexus.util;
    // Reglas de XP, niveles y estadísticas: packages/domain/progress.mjs (las mismas que usará el servidor)
    const D = Nexus.domain.progress;
    const RANKS = D.RANKS;

    const Progress = {
        RANKS,

        xpForLevel(level) { return D.xpForLevel(level); },

        /** Nivel y XP del nivel calculados desde la XP total (migra cuentas de la curva antigua sin perder nada). */
        rebuildLevel(data) {
            if (!data || !data.xp) return;
            const l = D.levelFromTotal(data.xp.total);
            data.xp.level = l.level; data.xp.xp = l.xp;
        },

        rankFor(level) { return D.rankFor(level); },

        /** Estado de nivel del usuario activo (o de unos datos concretos). */
        level(data) {
            data = data || Nexus.services.users.data();
            if (!data) return { level: 1, xp: 0, next: D.XP_BASE, pct: 0, total: 0, rank: RANKS[0] };
            const next = this.xpForLevel(data.xp.level);
            return {
                level: data.xp.level, xp: data.xp.xp, next,
                pct: Math.min(100, (data.xp.xp / next) * 100),
                total: data.xp.total, rank: this.rankFor(data.xp.level)
            };
        },

        addXP(amount) {
            const data = Nexus.services.users.data();
            if (!data) return { levelsGained: 0, newLevel: 1 };
            return D.addXp(data.xp, amount);
        },

        /** Estadísticas de un juego (se crean si no existen). */
        stats(gameId) {
            const data = Nexus.services.users.data();
            if (!data) return Nexus.schema.gameStats();
            if (!data.stats[gameId]) data.stats[gameId] = Nexus.schema.gameStats();
            return data.stats[gameId];
        },

        modeStats(gameId, mode) {
            const gs = this.stats(gameId);
            if (!gs.byMode[mode]) gs.byMode[mode] = Nexus.schema.modeStats();
            return gs.byMode[mode];
        },

        totals(data) {
            data = data || Nexus.services.users.data();
            return D.totals(data ? data.stats : {});
        },

        history(limit) {
            const data = Nexus.services.users.data();
            const h = data ? data.history : [];
            return limit ? h.slice(0, limit) : h.slice();
        },

        /**
         * Registra el final de una partida.
         * @param {object} p
         * @param {string} p.game      id del juego
         * @param {string} p.mode      modo/dificultad
         * @param {boolean} p.won
         * @param {boolean} [p.endless] juego sin final: ni suma victorias/derrotas ni corta la racha; la puntuación siempre cuenta como récord
         * @param {number} p.score
         * @param {number} p.time      segundos
         * @param {number} [p.xp]      XP base de la partida (si no, score/10)
         * @param {object} [p.extra]   datos para logros (no se guardan tal cual)
         * @param {function} [p.updateExtra] recibe `stats.extra` para que el juego guarde lo suyo
         * @returns {object} resultado para mostrar en el modal final
         */
        recordGame(p) {
            const users = Nexus.services.users;
            const data = users.data();
            const result = {
                game: p.game, xp: 0, levelUp: false, newLevel: 1, records: { score: false, time: false },
                unlocked: [], saved: !!data
            };
            if (!data) return result;

            const score = Math.max(0, Math.round(p.score || 0));
            const time = Math.max(0, Math.round(p.time || 0));
            const gs = this.stats(p.game);
            const ms = this.modeStats(p.game, p.mode);

            // Estadísticas, récords, historial, tiempo jugado, racha de días y XP: la misma regla que aplica el servidor
            // (packages/domain/progress.mjs → finishGame), para enseñarlo ya; el servidor manda al responder
            const xpBase = Math.max(0, Math.round(D.baseXp({ xp: p.xp, score })));
            const levelBefore = data.xp.level;
            const fin = D.finishGame(data, { game: p.game, mode: p.mode, won: !!p.won, endless: !!p.endless, score, time, xp: xpBase, at: Nexus.clock.now(), today: dayKey() });
            result.records = fin.records;
            if (typeof p.updateExtra === 'function') p.updateExtra(gs.extra);
            result.xp = xpBase;

            // Misiones, temporada y contadores de los logros secretos (antes de evaluar los logros)
            const event = { game: p.game, mode: p.mode, won: !!p.won, endless: !!p.endless, score, time, extra: p.extra || {}, at: Nexus.clock.now(),
                record: !!(result.records.score || result.records.time) };
            if (Nexus.services.rewards) result.missions = Nexus.services.rewards.onGame(event);
            // Nexito: diversión, descanso y la partida del día para la racha
            if (Nexus.services.pet) result.pet = Nexus.services.pet.onGame(Object.assign({}, event, { at: Nexus.services.pet.now() }));

            // Logros (pueden dar XP extra y desbloquear otros por nivel)
            const unlocked = Nexus.services.achievements.check(event);
            result.unlocked = unlocked;
            result.xp += unlocked.reduce((sum, a) => sum + a.xp, 0);
            result.newLevel = data.xp.level;
            result.levelUp = result.newLevel > levelBefore;

            // Misiones, Nexito y Rombos (lo que sigue siendo del jugador) viajan con la partida; el servidor la calcula de
            // verdad (y los logros declarados, contra su catálogo)
            users.saveData();
            users.finishGame({ game: p.game, mode: p.mode, result: { won: !!p.won, endless: !!p.endless, score, time, xp: xpBase },
                achievements: unlocked.map((a) => a.id), extra: gs.extra && Object.keys(gs.extra).length ? gs.extra : undefined });
            Nexus.bus.emit('progress:update', { game: p.game, result });
            return result;
        }
    };

    Nexus.services.progress = Progress;
})();
