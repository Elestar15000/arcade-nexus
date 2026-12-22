/* ============================================================
   NEXUS ARCADE · games/crossword/meta.js
   Ficha de Crucigrama (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'crossword',
    name: 'Crucigrama',
    emoji: '✏️',
    accent: '#a78bfa',
    tagline: 'Definiciones del Pasapalabra · 3 niveles · diario',
    description: 'Crucigramas nuevos en cada partida, creados con las 1.200 definiciones del Pasapalabra. Tres niveles, crucigrama diario, comprobación y ayudas por letra o palabra.',
    tags: ['Puzzle', 'Palabras'],
    modes: [{ id: 'facil', label: 'Fácil' }, { id: 'medio', label: 'Medio' }, { id: 'dificil', label: 'Difícil' }, { id: 'diario', label: 'Crucigrama diario' }],
    metrics: [{ id: 'wins', label: 'Completados' }, { id: 'time', label: 'Mejor tiempo' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'crossword' ? c.event : null);
    return [
        { id: 'cw_first', game: 'crossword', name: 'Primer crucigrama', desc: 'Completa un crucigrama.', icon: '✏️', rarity: 'common', test: (c) => { const e = ev(c); return !!e && e.won; } },
        { id: 'cw_clean', game: 'crossword', name: 'Sin chuleta', desc: 'Completa un crucigrama difícil sin revelar ninguna letra.', icon: '🧠', rarity: 'epic', test: (c) => { const e = ev(c); return !!e && e.won && e.mode === 'dificil' && !e.extra.reveals; } },
        { id: 'cw_fast', game: 'crossword', name: 'Pluma veloz', desc: 'Completa un crucigrama medio en menos de 5 minutos.', icon: '⚡', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.won && e.mode === 'medio' && e.time < 300; } },
        { id: 'cw_100', game: 'crossword', name: 'Diccionario andante', desc: 'Resuelve 100 palabras de crucigrama.', icon: '📚', rarity: 'epic', ...A.counter((c) => c.stats('crossword').extra.words || 0, 100) },
        { id: 'cw_daily7', game: 'crossword', name: 'El crucigrama del periódico', desc: 'Completa 7 crucigramas diarios.', icon: '📰', rarity: 'rare', ...A.counter((c) => c.stats('crossword').extra.dailies || 0, 7) }
    ];
}
