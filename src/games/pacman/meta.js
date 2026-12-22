/* ============================================================
   NEXUS ARCADE · games/pacman/meta.js
   Ficha de Pac-Man Nexus (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'pacman',
    name: 'Pac-Man Nexus',
    emoji: '🟡',
    accent: '#facc15',
    tagline: '8 enemigos · 7 poderes · 3 modos',
    description: 'El laberinto de siempre con poderes que se guardan para el momento justo y ocho tipos de enemigos: desde el Cazador hasta el Saltarín que se teletransporta o el Espectro invisible.',
    tags: ['Arcade', 'Acción'],
    modes: [{ id: 'classic', label: 'Clásico' }, { id: 'nexus', label: 'Nexus' }, { id: 'horde', label: 'Horda' }],
    metrics: [{ id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'pacman') ? c.event : null;
    const pm = (c) => c.stats('pacman');
    return [
        { id: 'pm_level3', game: 'pacman', name: 'Laberinto dominado', desc: 'Llega al nivel 3.', icon: '🏁', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.level >= 3; } },
        { id: 'pm_level6', game: 'pacman', name: 'Superviviente nato', desc: 'Llega al nivel 6.', icon: '🔥', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.extra.level >= 6; } },
        { id: 'pm_chain4', game: 'pacman', name: 'Festín fantasma', desc: 'Come 4 fantasmas con una sola píldora.', icon: '👻', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.maxChain >= 4; } },
        { id: 'pm_shield', game: 'pacman', name: '¡Casi!', desc: 'Bloquea un golpe con el Escudo 🛡️.', icon: '🛡️', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.shieldSaves >= 1; } },
        { id: 'pm_powers4', game: 'pacman', name: 'Arsenal', desc: 'Usa 4 poderes distintos en una partida.', icon: '⚡', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.kinds >= 4; } },
        { id: 'pm_flawless', game: 'pacman', name: 'Nivel perfecto', desc: 'Completa un nivel sin perder ninguna vida.', icon: '✨', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.flawless >= 1; } },
        { id: 'pm_score10k', game: 'pacman', name: 'Vida extra', desc: 'Supera los 10.000 puntos.', icon: '❤️', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.score >= 10000; } },
        { id: 'pm_score30k', game: 'pacman', name: 'Maestro del laberinto', desc: 'Supera los 30.000 puntos.', icon: '👑', rarity: 'legendary',
            test: (c) => { const e = ev(c); return !!e && e.score >= 30000; } },
        { id: 'pm_horde', game: 'pacman', name: 'Sobreviviente de la Horda', desc: 'Consigue 8.000 puntos en el modo Horda.', icon: '👹', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.mode === 'horde' && e.score >= 8000; } },
        { id: 'pm_pellets', game: 'pacman', name: 'Comilón', desc: 'Come 2.000 pastillas en total.', icon: '🟡', rarity: 'rare',
            ...A.counter((c) => (pm(c).extra.totalPellets || 0), 2000) },
        { id: 'pm_ghosts', game: 'pacman', name: 'Cazafantasmas', desc: 'Come 100 fantasmas en total.', icon: '🎯', rarity: 'epic',
            ...A.counter((c) => (pm(c).extra.totalGhosts || 0), 100) }
    ];
}
