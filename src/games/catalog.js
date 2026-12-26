/* ============================================================
   NEXUS ARCADE · games/catalog.js
   Catálogo de juegos (fase 5b): las FICHAS de todos los juegos
   (games/<juego>/meta.js, siempre cargadas) y cómo traer su CÓDIGO
   cuando se abren (import(): cada juego es un trozo aparte y la
   portada no descarga ninguno).
   Para añadir un juego: crea games/<id>/meta.js (meta + logros) y
   games/<id>/game.js (export default definePlugin({ <id>: … })), y
   añádelos aquí. Después:  node tools/build/web-catalog.mjs
   ============================================================ */
import { Nexus } from '../core/namespace.js';
import './registry.js';
import * as minesweeper from './minesweeper/meta.js';
import * as wordle from './wordle/meta.js';
import * as pasapalabra from './pasapalabra/meta.js';
import * as tetris from './tetris/meta.js';
import * as pacman from './pacman/meta.js';
import * as snake from './snake/meta.js';
import * as pong from './pong/meta.js';
import * as chess from './chess/meta.js';
import * as checkers from './checkers/meta.js';
import * as battleship from './battleship/meta.js';
import * as billiards from './billiards/meta.js';
import * as foosball from './foosball/meta.js';
import * as pingpong from './pingpong/meta.js';
import * as volleyball from './volleyball/meta.js';
import * as chapas from './chapas/meta.js';
import * as bowling from './bowling/meta.js';
import * as cards from './cardgames/meta.js';
import * as cardsMore from './cardgames/meta-more.js';
import * as parchis from './parchis/meta.js';
import * as sudoku from './sudoku/meta.js';
import * as crossword from './crossword/meta.js';
import * as wordsearch from './wordsearch/meta.js';
import * as connections from './connections/meta.js';
import * as g2048 from './g2048/meta.js';
import * as solitaire from './solitaire/meta.js';

/** Ficha → código del juego (el import() tiene que ser literal para que el empaquetador cree cada trozo). */
export const ENTRIES = [
    [minesweeper, () => import('./minesweeper/game.js')],
    [wordle, () => import('./wordle/game.js')],
    [pasapalabra, () => import('./pasapalabra/game.js')],
    [tetris, () => import('./tetris/game.js')],
    [pacman, () => import('./pacman/game.js')],
    [snake, () => import('./snake/game.js')],
    [pong, () => import('./pong/game.js')],
    [chess, () => import('./chess/game.js')],
    [checkers, () => import('./checkers/game.js')],
    [battleship, () => import('./battleship/game.js')],
    [billiards, () => import('./billiards/game.js')],
    [foosball, () => import('./foosball/game.js')],
    [pingpong, () => import('./pingpong/game.js')],
    [volleyball, () => import('./volleyball/game.js')],
    [chapas, () => import('./chapas/game.js')],
    [bowling, () => import('./bowling/game.js')],
    [cards, () => import('./cardgames/games.js')],
    [cardsMore, () => import('./cardgames/games-more.js')],
    [parchis, () => import('./parchis/game.js')],
    [sudoku, () => import('./sudoku/game.js')],
    [crossword, () => import('./crossword/game.js')],
    [wordsearch, () => import('./wordsearch/game.js')],
    [connections, () => import('./connections/game.js')],
    [g2048, () => import('./g2048/game.js')],
    [solitaire, () => import('./solitaire/game.js')]
];

const A = Nexus.services.achievements;
for (const [mod, load] of ENTRIES) {
    for (const meta of mod.metas || [mod.meta]) Nexus.games.registry.register(meta, load);
    if (A && typeof mod.achievements === 'function') A.register(mod.achievements(A));
}
