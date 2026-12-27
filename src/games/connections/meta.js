/* ============================================================
   NEXUS ARCADE · games/connections/meta.js
   Ficha de Conexiones (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'connections',
    name: 'Conexiones',
    emoji: '🧩',
    accent: '#c084fc',
    tagline: '49 cartas · 7 colecciones secretas · 3 niveles y diario',
    description: 'Un solitario de temas: 49 cartas repartidas en montones y un mazo. Descubre qué tienen en común, reúnelas en colecciones de 7 y vacía la mesa sin gastar tus fallos ni quedarte sin espacio.',
    tags: ['Puzzle', 'Palabras'],
    modes: [{ id: 'facil', label: 'Fácil' }, { id: 'medio', label: 'Medio' }, { id: 'dificil', label: 'Difícil' }, { id: 'diario', label: 'Diario' }],
    metrics: [{ id: 'wins', label: 'Ganadas' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'connections' ? c.event : null);
    return [
        { id: 'cx_first', game: 'connections', name: 'Todo conectado', desc: 'Completa las 7 colecciones de una partida.', icon: '🧩', rarity: 'common', test: (c) => { const e = ev(c); return !!e && e.won; } },
        { id: 'cx_perfect', game: 'connections', name: 'Sin un fallo', desc: 'Gana una partida sin fallar.', icon: '💎', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.won && !e.extra.misses; } },
        { id: 'cx_purple', game: 'connections', name: 'A pulso', desc: 'Gana en medio, difícil o diario sin pistas y sin deshacer.', icon: '🧠', rarity: 'epic', test: (c) => { const e = ev(c); return !!e && e.won && e.mode !== 'facil' && !!e.extra.clean; } },
        { id: 'cx_hard', game: 'connections', name: 'Al límite', desc: 'Gana una partida en difícil.', icon: '🔥', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.won && e.mode === 'dificil'; } },
        { id: 'cx_fast', game: 'connections', name: 'Mente veloz', desc: 'Gana una partida en menos de 4 minutos.', icon: '⚡', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.won && e.time < 240; } },
        { id: 'cx_sets50', game: 'connections', name: 'Coleccionista', desc: 'Completa 50 colecciones en total.', icon: '🗃️', rarity: 'rare', ...A.counter((c) => c.stats('connections').extra.sets || 0, 50) },
        { id: 'cx_daily7', game: 'connections', name: 'Conectado a diario', desc: 'Gana 7 retos diarios de Conexiones.', icon: '📅', rarity: 'rare', ...A.counter((c) => c.stats('connections').extra.dailies || 0, 7) }
    ];
}
