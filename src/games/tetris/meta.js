/* ============================================================
   NEXUS ARCADE · games/tetris/meta.js
   Ficha de Tetris Fusion (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'tetris',
    name: 'Tetris Fusion',
    emoji: '🧩',
    accent: '#a855f7',
    tagline: 'Poderes · Rebobinar · Cascadas',
    description: 'Tetris moderno con bloques de poder que explotan, congelan o fulminan columnas, energía para rebobinar el tiempo, reacciones en cadena y un modo Caos.',
    tags: ['Puzzle', 'Arcade'],
    modes: [{ id: 'normal', label: 'Normal' }, { id: 'fusion', label: 'Fusión' }, { id: 'cascade', label: 'Cascada' }, { id: 'chaos', label: 'Caos' }, { id: 'sprint40', label: 'Sprint' }, { id: 'sprint', label: 'Sprint Fusión' }],
    metrics: [{ id: 'score', label: 'Puntuación' }, { id: 'time', label: 'Tiempo (Sprint)' }, { id: 'wins', label: 'Victorias' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'tetris') ? c.event : null;
    const tt = (c) => c.stats('tetris');
    return [
        { id: 'tt_sprint', game: 'tetris', name: 'Línea de meta', desc: 'Completa un Sprint de 40 líneas.', icon: '🏁', rarity: 'common',
            test: (c) => ((tt(c).byMode.sprint || {}).wins || 0) + ((tt(c).byMode.sprint40 || {}).wins || 0) > 0 },
        { id: 'tt_sprint_fast', game: 'tetris', name: 'Velocista', desc: 'Completa un Sprint en menos de 2 min 30 s.', icon: '⚡', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && (e.mode === 'sprint' || e.mode === 'sprint40') && e.won && e.time < 150; } },
        { id: 'tt_tetris', game: 'tetris', name: '¡Tetris!', desc: 'Limpia 4 líneas a la vez.', icon: '🧱', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.maxLines >= 4; } },
        { id: 'tt_tspin', game: 'tetris', name: 'Giro maestro', desc: 'Haz un T-Spin con limpieza de líneas.', icon: '🌀', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.tspins >= 1; } },
        { id: 'tt_bombs', game: 'tetris', name: 'Demolición', desc: 'Detona 3 bombas 💥 en una partida.', icon: '💥', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.bombs >= 3; } },
        { id: 'tt_rewind', game: 'tetris', name: 'Viajero del tiempo', desc: 'Usa Rebobinar ⏪ para deshacer una pieza.', icon: '⏪', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.rewinds >= 1; } },
        { id: 'tt_purge', game: 'tetris', name: 'Limpieza a fondo', desc: 'Usa la Purga 🧹 en una partida.', icon: '🧹', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.purges >= 1; } },
        { id: 'tt_chain', game: 'tetris', name: 'Reacción en cadena', desc: 'Encadena 4 limpiezas seguidas en Cascada.', icon: '🌊', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.mode === 'cascade' && e.extra.maxChain >= 4; } },
        { id: 'tt_perfect', game: 'tetris', name: 'Tablero impecable', desc: 'Deja el tablero completamente vacío.', icon: '✨', rarity: 'legendary',
            test: (c) => { const e = ev(c); return !!e && e.extra.perfect >= 1; } },
        { id: 'tt_chaos', game: 'tetris', name: 'Domador del caos', desc: 'Supera 5 eventos en el modo Caos.', icon: '🌪️', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.mode === 'chaos' && e.extra.events >= 5; } },
        { id: 'tt_score20k', game: 'tetris', name: 'Fusión total', desc: 'Consigue 20.000 puntos en una partida.', icon: '💎', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.score >= 20000; } },
        { id: 'tt_level10', game: 'tetris', name: 'Velocidad de vértigo', desc: 'Alcanza el nivel 10.', icon: '🚀', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.extra.level >= 10; } },
        { id: 'tt_lines500', game: 'tetris', name: 'Constructor', desc: 'Limpia 500 líneas en total.', icon: '🏗️', rarity: 'rare',
            ...A.counter((c) => (tt(c).extra.totalLines || 0), 500) }
    ];
}
