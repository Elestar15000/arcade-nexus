/* ============================================================
   NEXUS ARCADE · games/wordsearch/meta.js
   Ficha de Sopa de letras (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'wordsearch',
    name: 'Sopa de letras',
    emoji: '🔤',
    accent: '#22c55e',
    tagline: '24 temas · 3 niveles · sopa diaria',
    description: 'Encuentra las palabras escondidas de cada tema arrastrando sobre las letras. Tres tamaños, palabras en diagonal y al revés en los niveles altos, y una sopa diaria igual para todos.',
    tags: ['Puzzle', 'Palabras'],
    modes: [{ id: 'facil', label: 'Fácil' }, { id: 'medio', label: 'Medio' }, { id: 'dificil', label: 'Difícil' }, { id: 'diario', label: 'Sopa diaria' }],
    metrics: [{ id: 'wins', label: 'Completadas' }, { id: 'time', label: 'Mejor tiempo' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'wordsearch' ? c.event : null);
    return [
        { id: 'ws_first', game: 'wordsearch', name: 'Buen ojo', desc: 'Completa una sopa de letras.', icon: '🔤', rarity: 'common', test: (c) => { const e = ev(c); return !!e && e.won; } },
        { id: 'ws_hard', game: 'wordsearch', name: 'Ojo de halcón', desc: 'Completa una sopa difícil sin pistas.', icon: '🦅', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.won && e.mode === 'dificil' && !e.extra.hints; } },
        { id: 'ws_fast', game: 'wordsearch', name: 'Visto y no visto', desc: 'Completa una sopa media en menos de 2 minutos.', icon: '⚡', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.won && e.mode === 'medio' && e.time < 120; } },
        { id: 'ws_200', game: 'wordsearch', name: 'Cazapalabras', desc: 'Encuentra 200 palabras en total.', icon: '🔎', rarity: 'epic', ...A.counter((c) => c.stats('wordsearch').extra.words || 0, 200) },
        { id: 'ws_daily7', game: 'wordsearch', name: 'Sopa de cada día', desc: 'Completa 7 sopas diarias.', icon: '📅', rarity: 'rare', ...A.counter((c) => c.stats('wordsearch').extra.dailies || 0, 7) }
    ];
}
