/* ============================================================
   NEXUS ARCADE · games/g2048/meta.js
   Ficha de 2048 (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'g2048',
    name: '2048',
    emoji: '🟧',
    accent: '#f59e0b',
    tagline: '4×4 · 5×5 · contrarreloj · reto diario',
    description: 'Desliza y fusiona fichas iguales hasta llegar a 2048. Con tablero grande, contrarreloj de 3 minutos y un reto diario con los mismos valores de ficha para todos.',
    tags: ['Puzzle', 'Números'],
    modes: [{ id: 'clasico', label: 'Clásico 4×4' }, { id: 'grande', label: 'Grande 5×5' }, { id: 'contrarreloj', label: 'Contrarreloj' }, { id: 'diario', label: '2048 diario' }],
    metrics: [{ id: 'score', label: 'Puntuación' }, { id: 'wins', label: 'Victorias' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'g2048' ? c.event : null);
    const maxT = (c) => c.stats('g2048').extra.maxTile || 0;
    return [
        { id: 'g2_512', game: 'g2048', name: 'Calentando', desc: 'Consigue una ficha de 512.', icon: '🟨', rarity: 'common', test: (c) => maxT(c) >= 512 },
        { id: 'g2_2048', game: 'g2048', name: '¡2048!', desc: 'Consigue la ficha de 2048.', icon: '🟧', rarity: 'epic', test: (c) => maxT(c) >= 2048 },
        { id: 'g2_4096', game: 'g2048', name: 'Más allá', desc: 'Consigue una ficha de 4096.', icon: '🟥', rarity: 'legendary', test: (c) => maxT(c) >= 4096 },
        { id: 'g2_rush', game: 'g2048', name: 'Contra el reloj', desc: 'Haz 5000 puntos en contrarreloj.', icon: '⏱️', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.mode === 'contrarreloj' && e.score >= 5000; } },
        { id: 'g2_daily', game: 'g2048', name: 'Fichas del día', desc: 'Completa 5 retos diarios de 2048.', icon: '📅', rarity: 'rare', ...A.counter((c) => c.stats('g2048').extra.dailies || 0, 5) }
    ];
}
