/* ============================================================
   NEXUS ARCADE · games/crossword/meta.js
   Ficha de Acróstico (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo. El id sigue siendo «crossword»
   (antes era el Crucigrama): así se conservan estadísticas y enlaces.
   ============================================================ */
export const meta = {
    id: 'crossword',
    name: 'Acróstico',
    emoji: '✏️',
    accent: '#a78bfa',
    tagline: '20 líneas · una frase oculta · 3 niveles y diario',
    description: 'Resuelve 20 definiciones en líneas paralelas y descubre la frase que las cruza a todas en vertical. Cada respuesta se comprueba al terminar de escribirla, y puedes adivinar la frase antes de tiempo.',
    tags: ['Puzzle', 'Palabras'],
    modes: [{ id: 'facil', label: 'Fácil' }, { id: 'medio', label: 'Medio' }, { id: 'dificil', label: 'Difícil' }, { id: 'diario', label: 'Diario' }],
    metrics: [{ id: 'wins', label: 'Completados' }, { id: 'time', label: 'Mejor tiempo' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'crossword' ? c.event : null);
    return [
        { id: 'cw_first', game: 'crossword', name: 'Leer entre líneas', desc: 'Completa un acróstico.', icon: '✏️', rarity: 'common', test: (c) => { const e = ev(c); return !!e && e.won; } },
        { id: 'cw_perfect', game: 'crossword', name: 'Sin tachones', desc: 'Completa un acróstico sin fallar ninguna línea.', icon: '💎', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.won && e.extra.misses === 0; } },
        { id: 'cw_oracle', game: 'crossword', name: 'Lo vi venir', desc: 'Adivina la frase oculta con 10 líneas o más sin resolver, y completa el acróstico sin ayudas.', icon: '🔮', rarity: 'epic', test: (c) => { const e = ev(c); return !!e && e.won && e.extra.early >= 10 && !e.extra.reveals; } },
        { id: 'cw_clean', game: 'crossword', name: 'Sin chuleta', desc: 'Completa un acróstico difícil sin revelar ninguna letra.', icon: '🧠', rarity: 'epic', test: (c) => { const e = ev(c); return !!e && e.won && e.mode === 'dificil' && !e.extra.reveals; } },
        { id: 'cw_fast', game: 'crossword', name: 'Pluma veloz', desc: 'Completa un acróstico medio en menos de 5 minutos.', icon: '⚡', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.won && e.mode === 'medio' && e.time < 300; } },
        { id: 'cw_100', game: 'crossword', name: 'Diccionario andante', desc: 'Resuelve 100 líneas de acróstico.', icon: '📚', rarity: 'epic', ...A.counter((c) => c.stats('crossword').extra.words || 0, 100) },
        { id: 'cw_daily7', game: 'crossword', name: 'La frase de cada día', desc: 'Completa 7 acrósticos diarios.', icon: '📰', rarity: 'rare', ...A.counter((c) => c.stats('crossword').extra.dailies || 0, 7) }
    ];
}
