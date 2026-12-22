/* ============================================================
   NEXUS ARCADE · games/solitaire/meta.js
   Ficha de Solitario (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'solitaire',
    name: 'Solitario',
    emoji: '🂡',
    accent: '#22c55e',
    tagline: 'Klondike · robar 1, robar 3 y reto diario',
    description: 'El solitario de siempre con baraja francesa: arrastra o toca las cartas, deshaz, pide pistas y termina solo cuando todo está a la vista. Con modo robar 3 y un reparto diario igual para todos.',
    tags: ['Cartas', 'Un jugador', 'Reto diario'],
    modes: [{ id: 'robar1', label: 'Robar 1' }, { id: 'robar3', label: 'Robar 3' }, { id: 'diario', label: 'Solitario diario' }, { id: 'vegas1', label: 'Vegas · robar 1' }, { id: 'vegas3', label: 'Vegas · robar 3' }],
    metrics: [{ id: 'wins', label: 'Resueltos' }, { id: 'time', label: 'Mejor tiempo' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'solitaire' ? c.event : null);
    return [
        { id: 'sol_first', game: 'solitaire', name: 'Paciencia', desc: 'Resuelve un solitario.', icon: '🂡', rarity: 'common', test: (c) => { const e = ev(c); return !!e && e.won; } },
        { id: 'sol_draw3', game: 'solitaire', name: 'De tres en tres', desc: 'Resuelve un solitario robando 3.', icon: '🃏', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.won && e.extra.draw === 3; } },
        { id: 'sol_fast', game: 'solitaire', name: 'Manos rápidas', desc: 'Resuelve un solitario en menos de 3 minutos.', icon: '⚡', rarity: 'epic', test: (c) => { const e = ev(c); return !!e && e.won && e.time < 180; } },
        { id: 'sol_norecycle', game: 'solitaire', name: 'A la primera', desc: 'Resuelve un solitario sin darle la vuelta al mazo.', icon: '🎯', rarity: 'epic', test: (c) => { const e = ev(c); return !!e && e.won && e.extra.recycles === 0; } },
        { id: 'sol_daily', game: 'solitaire', name: 'Solitario del día', desc: 'Resuelve el solitario diario.', icon: '📅', rarity: 'common', test: (c) => { const e = ev(c); return !!e && e.won && e.extra.daily; } },
        { id: 'sol_10', game: 'solitaire', name: 'Maestro de la paciencia', desc: 'Resuelve 10 solitarios.', icon: '🏆', rarity: 'rare', ...A.counter((c) => c.stats('solitaire').extra.solved || 0, 10) }
    ];
}
