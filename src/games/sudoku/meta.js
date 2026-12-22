/* ============================================================
   NEXUS ARCADE · games/sudoku/meta.js
   Ficha de Sudoku (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'sudoku',
    name: 'Sudoku',
    emoji: '🔢',
    accent: '#38bdf8',
    tagline: '4 niveles · sudoku diario · notas',
    description: 'El clásico de lógica japonés, generado al momento y siempre con solución única. Cuatro niveles, sudoku diario, notas, deshacer y pistas.',
    tags: ['Puzzle', 'Lógica'],
    modes: [{ id: 'facil', label: 'Fácil' }, { id: 'medio', label: 'Medio' }, { id: 'dificil', label: 'Difícil' }, { id: 'experto', label: 'Experto' }, { id: 'diario', label: 'Sudoku diario' }],
    metrics: [{ id: 'wins', label: 'Resueltos' }, { id: 'time', label: 'Mejor tiempo' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'sudoku' ? c.event : null);
    const lvl = (k) => (c) => ((c.stats('sudoku').extra.byLevel || {})[k] || 0);
    return [
        { id: 'sd_first', game: 'sudoku', name: 'Primer sudoku', desc: 'Resuelve un sudoku.', icon: '🔢', rarity: 'common', test: (c) => { const e = ev(c); return !!e && e.won; } },
        { id: 'sd_clean', game: 'sudoku', name: 'Sin borrones', desc: 'Resuelve un sudoku difícil o experto sin errores ni pistas.', icon: '✨', rarity: 'epic', test: (c) => { const e = ev(c); return !!e && e.won && ['dificil', 'experto'].includes(e.mode) && !e.extra.errors && !e.extra.hints; } },
        { id: 'sd_expert', game: 'sudoku', name: 'Experto', desc: 'Resuelve un sudoku experto.', icon: '🧠', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.won && e.mode === 'experto'; } },
        { id: 'sd_fast', game: 'sudoku', name: 'Relámpago', desc: 'Resuelve un sudoku medio o más difícil en menos de 6 minutos.', icon: '⚡', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.won && e.mode !== 'facil' && e.time < 360; } },
        { id: 'sd_10', game: 'sudoku', name: 'Cuadriculado', desc: 'Resuelve 10 sudokus difíciles.', icon: '🟠', rarity: 'epic', ...A.counter(lvl('dificil'), 10) },
        { id: 'sd_daily7', game: 'sudoku', name: 'Sudoku cada día', desc: 'Resuelve 7 sudokus diarios.', icon: '📅', rarity: 'rare', ...A.counter((c) => c.stats('sudoku').extra.dailies || 0, 7) }
    ];
}
