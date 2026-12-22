/* ============================================================
   NEXUS ARCADE · games/cardgames/rules.js
   Reglas de todos los juegos de cartas (Nexus.games.cardRules): cada
   archivo rules-*.js añade las suyas. Quien las usa las importa de
   aquí, y así las cuatro están cargadas.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
import './rules-tricks.js';
import './rules-chinchon.js';
import './rules-poker.js';
import './rules-mentiroso.js';

export const cardRules = Nexus.games.cardRules;
