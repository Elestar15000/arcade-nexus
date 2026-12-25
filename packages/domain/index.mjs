/* NEXUS ARCADE · packages/domain/index.mjs
   Dominio de Arcade Nexus: reglas de negocio puras, sin dependencias (ni HTTP, ni GitHub, ni el navegador).
   La hora, el azar y el catálogo llegan siempre por parámetro.
   Lo usan el Worker (import), el panel (a través del Worker) y la web (src/core/domain.js, generado con
   node tools/build/domain-bundle.mjs). */
export * as errors from './errors.mjs';
export * as util from './util.mjs';
export * as player from './player.mjs';
export * as progress from './progress.mjs';
export * as missions from './missions.mjs';
export * as economy from './economy.mjs';
export * as achievements from './achievements.mjs';
export * as achrules from './achrules.mjs';
export * as leaderboard from './leaderboard.mjs';
export * as results from './results.mjs';
export * as catalog from './catalog.mjs';
export * as documents from './documents.mjs';
export { DomainError } from './errors.mjs';
