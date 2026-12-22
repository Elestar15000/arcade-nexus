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
    tagline: '16 palabras · 4 grupos · reto diario',
    description: 'Agrupa 16 palabras en 4 grupos secretos, del más fácil al más retorcido, sin gastar tus vidas. Con trampas, juegos de palabras y un tablero diario igual para todos.',
    tags: ['Puzzle', 'Palabras'],
    modes: [{ id: 'libre', label: 'Partida libre' }, { id: 'dificil', label: 'Difícil' }, { id: 'diario', label: 'Conexiones del día' }],
    metrics: [{ id: 'wins', label: 'Resueltos' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'connections' ? c.event : null);
    return [
        { id: 'cx_first', game: 'connections', name: 'Todo conectado', desc: 'Resuelve un tablero de Conexiones.', icon: '🧩', rarity: 'common', test: (c) => { const e = ev(c); return !!e && e.won; } },
        { id: 'cx_perfect', game: 'connections', name: 'Sin un fallo', desc: 'Resuelve un tablero sin fallar.', icon: '💎', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.won && !e.extra.misses; } },
        { id: 'cx_purple', game: 'connections', name: 'Morado primero', desc: 'Resuelve el grupo morado antes que ningún otro.', icon: '🟪', rarity: 'epic', test: (c) => { const e = ev(c); return !!e && e.won && e.extra.purpleFirst; } },
        { id: 'cx_hard', game: 'connections', name: 'Al límite', desc: 'Resuelve un tablero en modo difícil.', icon: '🔥', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.won && e.mode === 'dificil'; } },
        { id: 'cx_daily7', game: 'connections', name: 'Conectado a diario', desc: 'Resuelve 7 Conexiones del día.', icon: '📅', rarity: 'rare', ...A.counter((c) => c.stats('connections').extra.dailies || 0, 7) }
    ];
}
