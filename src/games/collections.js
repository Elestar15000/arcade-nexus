/* ============================================================
   NEXUS ARCADE · games/collections.js
   Colecciones del launcher (biblioteca, barra lateral, inicio y
   ficha de juego) y utilidades comunes: favoritos, juegos con
   modo online o con reto diario, y el estado de los retos de hoy.
   ============================================================ */
import { Nexus } from '../core/namespace.js';
(function () {
    'use strict';

    /** Icono de la categoría: el de la barra lateral (el emoji, sólo donde no hay interfaz). */
    const ic = (id, emoji) => (Nexus.ui && Nexus.ui.icons && typeof document !== 'undefined' ? Nexus.ui.icons.nav(id, emoji) : emoji);
    const COLLECTIONS = [
        { id: 'clasicos', name: 'Clásicos', mark: '🕹️', get emoji() { return ic('clasicos', '🕹️'); }, color: '#FF914D', desc: 'Los arcades de toda la vida, con un toque moderno.',
            games: ['tetris', 'pacman', 'snake', 'minesweeper', 'pong', 'g2048'] },
        { id: 'cartas', name: 'Cartas', mark: '🃏', get emoji() { return ic('cartas', '🃏'); }, color: '#FF6584', desc: 'Baraja española y francesa: contra la máquina, con amigos online o en solitario.',
            games: ['guinote', 'brisca', 'chinchon', 'poker', 'mentiroso', 'solitaire'] },
        { id: 'mentales', name: 'Retos mentales', mark: '🧠', get emoji() { return ic('mentales', '🧠'); }, color: '#A879FF', desc: 'Palabras, lógica y acertijos. Muchos con reto diario.',
            games: ['wordle', 'pasapalabra', 'crossword', 'wordsearch', 'connections', 'sudoku'] },
        { id: 'estrategia', name: 'Tablero y estrategia', mark: '♟️', get emoji() { return ic('estrategia', '♟️'); }, color: '#4B8DFF', desc: 'Piensa cada movimiento: contra la IA o contra otra persona.',
            games: ['chess', 'checkers', 'battleship', 'parchis'] },
        { id: 'deportes', name: 'Deportes', mark: '🏅', get emoji() { return ic('deportes', '🏅'); }, color: '#22c55e', desc: 'Balón, mesa y reflejos: vóley playa, chapas, bolos, ping pong, futbolín y billar.',
            games: ['volleyball', 'chapas', 'bowling', 'pingpong', 'foosball', 'billiards'] }
    ];
    const OTHER = { id: 'otros', name: 'Otros', mark: '✨', get emoji() { return ic('otros', '✨'); }, color: '#94a3b8', desc: 'Más juegos de la colección.', games: [] };

    /** Degradados de ficha de la marca (claro → oscuro). Cada juego tiene el suyo en Inicio y en la Biblioteca. */
    const PALETTE = {
        violet: ['#7b4dff', '#3a1d9a'], blue: ['#2196f3', '#0b4aa8'], green: ['#2fbf5b', '#0d6b33'], orange: ['#ff8a2a', '#b74708'],
        royal: ['#3d74ff', '#1c3bb8'], purple: ['#a046ff', '#5a1fa6'], pink: ['#ff4f86', '#a3164a'], teal: ['#16b9a5', '#0a6a60'],
        yellow: ['#ffbe1a', '#b36b00'], red: ['#ff5a4f', '#a51f1f'], cyan: ['#1fc3ec', '#0a648a']
    };
    const GAME_TILE = {
        chess: 'violet', solitaire: 'blue', snake: 'green', minesweeper: 'orange', g2048: 'royal', tetris: 'purple',
        poker: 'teal', wordle: 'green', pacman: 'yellow', battleship: 'blue', sudoku: 'royal', pong: 'cyan',
        crossword: 'violet', wordsearch: 'teal', connections: 'purple', pasapalabra: 'orange', escape: 'yellow',
        brisca: 'yellow', guinote: 'red', chinchon: 'green', mentiroso: 'pink', billiards: 'teal', foosball: 'red', parchis: 'orange', pingpong: 'red', checkers: 'orange', chapas: 'green', bowling: 'pink', volleyball: 'yellow'
    };
    const ORDER = Object.keys(PALETTE);
    /** [claro, oscuro] de la ficha de un juego (los que no están en la tabla reciben uno fijo según su id). */
    function tileColors(g) {
        const id = typeof g === 'string' ? g : g.id;
        if (GAME_TILE[id]) return PALETTE[GAME_TILE[id]];
        let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        return PALETTE[ORDER[h % ORDER.length]];
    }

    const isOnline = (g) => g.modes.some(m => m.id === 'online');
    const isDaily = (g) => g.modes.some(m => /diari|daily|phrase/.test(m.id));
    const of = (id) => COLLECTIONS.find(c => c.games.includes(id)) || OTHER;

    /** Colecciones con sus juegos ya registrados (y «Otros» si hace falta). */
    function withGames() {
        const all = Nexus.games.registry.available();
        const byId = new Map(all.map(g => [g.id, g]));
        return COLLECTIONS.concat([OTHER]).map(c => Object.assign({}, c, {
            list: c === OTHER ? all.filter(g => of(g.id) === OTHER) : c.games.map(id => byId.get(id)).filter(Boolean)
        })).filter(c => c.list.length);
    }

    // Favoritos (se guardan con los datos del usuario)
    const prefs = () => {
        const d = Nexus.services.users.data();
        if (!d) return { favs: [], sort: 'played', view: 'grid' };
        if (!d.saves.library) d.saves.library = { favs: [], sort: 'played', view: 'grid' };
        if (!Array.isArray(d.saves.library.favs)) d.saves.library.favs = [];
        return d.saves.library;
    };
    const favs = () => prefs().favs.slice();
    const isFav = (id) => prefs().favs.includes(id);
    function toggleFav(id) {
        const p = prefs();
        p.favs = p.favs.includes(id) ? p.favs.filter(x => x !== id) : p.favs.concat([id]);
        if (Nexus.services.users.data()) Nexus.services.users.saveData();
        Nexus.bus.emit('favs:change', { id, on: p.favs.includes(id) });
        return p.favs.includes(id);
    }

    /**
     * Retos de hoy: uno por juego con reto diario, con su estado.
     * → [{ id, game, name, emoji, accent, label, href, done, text }]
     */
    function dailies() {
        const d = Nexus.services.users.data(); if (!d) return [];
        const today = Nexus.util.dayKey();
        const R = Nexus.games.registry;
        const out = [];
        const push = (gid, o) => { const g = R.get(gid); if (g) out.push(Object.assign({ id: gid, game: g, name: g.name, emoji: g.emoji, accent: g.accent, href: `#/game/${gid}` }, o)); };
        const w = d.saves.wordle || {};
        if (R.get('wordle')) {
            const st = w.daily, done = !!(st && st.date === today && st.status !== 'playing');
            push('wordle', { id: 'wordle', label: 'Palabra del día', done, text: done ? 'Resuelta' : 'Una palabra de 5 letras, igual para todos.' });
            const ph = w.phrase, pdone = !!(ph && ph.date === today && ph.status !== 'playing');
            push('wordle', { id: 'wordle-frase', label: 'Frase del día', emoji: '🧩', href: '#/game/wordle/frase', done: pdone, text: pdone ? 'Completada' : 'Descubre la frase oculta en 6 intentos.' });
        }
        const pp = d.saves.pasapalabra && d.saves.pasapalabra.runs && d.saves.pasapalabra.runs.daily;
        if (R.get('pasapalabra')) { const done = !!(pp && pp.date === today && pp.status === 'over'); push('pasapalabra', { label: 'Rosco diario', done, text: done ? 'Jugado' : '25 definiciones; al final, tu marca de tiempo.' }); }
        for (const [gid, label, text] of [['sudoku', 'Sudoku diario', 'El mismo sudoku para todos.'], ['crossword', 'Crucigrama diario', 'Definiciones del Pasapalabra.'],
            ['wordsearch', 'Sopa diaria', 'Tema y sopa iguales para todos.'], ['connections', 'Conexiones del día', '7 colecciones de 7 cartas.'], ['g2048', '2048 diario', 'Mismas fichas, 150 movimientos.'], ['solitaire', 'Solitario diario', 'El mismo reparto para todos.']]) {
            if (!R.get(gid)) continue;
            const rec = d.saves[gid] && d.saves[gid].daily && d.saves[gid].daily[today];
            const done = !!(rec && rec.won);
            push(gid, { label, done, text: done ? (rec.label ? `Hecho · ${rec.label}` : 'Hecho') : text });
        }
        return out;
    }

    Nexus.games.collections = { list: COLLECTIONS, other: OTHER, of, withGames, isOnline, isDaily, prefs, favs, isFav, toggleFav, dailies, tileColors, PALETTE };
})();
