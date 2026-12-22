/* ============================================================
   NEXUS ARCADE · games/chess/meta.js
   Ficha de Ajedrez (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'chess',
    name: 'Ajedrez',
    emoji: '♟️',
    accent: '#a78bfa',
    tagline: 'Contra la máquina · Online 1 contra 1',
    description: 'Ajedrez completo (enroques, al paso, promoción, tablas) con motor propio. Juega contra la IA en 4 niveles o contra otra persona online creando una sala o entrando con un código.',
    tags: ['Estrategia', 'Multijugador'],
    modes: [{ id: 'easy', label: 'Fácil' }, { id: 'normal', label: 'Normal' }, { id: 'hard', label: 'Difícil' }, { id: 'master', label: 'Maestro' }, { id: 'online', label: 'Online' }],
    metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'chess') ? c.event : null;
    const cpuWin = (c, modes) => { const e = ev(c); return !!e && e.won && !e.extra.online && modes.includes(e.mode); };
    return [
        { id: 'ch_first', game: 'chess', name: 'Primer jaque mate', desc: 'Gana una partida a la máquina.', icon: '♟️', rarity: 'common',
            test: (c) => cpuWin(c, ['easy', 'normal', 'hard', 'master']) },
        { id: 'ch_normal', game: 'chess', name: 'Aficionado', desc: 'Gana a la máquina en Normal o superior.', icon: '⚔️', rarity: 'rare',
            test: (c) => cpuWin(c, ['normal', 'hard', 'master']) },
        { id: 'ch_hard', game: 'chess', name: 'Maestro de club', desc: 'Gana a la máquina en Difícil o superior.', icon: '🔥', rarity: 'epic',
            test: (c) => cpuWin(c, ['hard', 'master']) },
        { id: 'ch_master', game: 'chess', name: 'Gran Maestro', desc: 'Gana a la máquina en Maestro.', icon: '👑', rarity: 'legendary',
            test: (c) => cpuWin(c, ['master']) },
        { id: 'ch_fast', game: 'chess', name: 'Golpe fulminante', desc: 'Da jaque mate en 25 jugadas o menos.', icon: '⚡', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.won && e.extra.reason === 'mate' && e.extra.moves <= 25; } },
        { id: 'ch_castle', game: 'chess', name: 'Al refugio', desc: 'Enroca en una partida.', icon: '🏰', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.castled; } },
        { id: 'ch_promo', game: 'chess', name: 'Ascenso', desc: 'Corona un peón.', icon: '👸', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.promoted; } },
        { id: 'ch_ep', game: 'chess', name: 'Al paso', desc: 'Captura un peón al paso.', icon: '🥷', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.ep; } },
        { id: 'ch_draw', game: 'chess', name: 'Resistencia', desc: 'Consigue tablas contra la máquina en Difícil o Maestro.', icon: '🤝', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.draw && ['hard', 'master'].includes(e.mode); } },
        { id: 'ch_online', game: 'chess', name: 'Ajedrez por correspondencia', desc: 'Juega una partida online.', icon: '🌐', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.online; } },
        { id: 'ch_online_win', game: 'chess', name: 'Jaque en la red', desc: 'Gana una partida online por jaque mate.', icon: '🏆', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.online && e.won && e.extra.reason === 'mate'; } },
        { id: 'ch_online10', game: 'chess', name: 'Campeón online', desc: 'Gana 10 partidas online.', icon: '🥇', rarity: 'epic',
            ...A.counter((c) => ((c.stats('chess').byMode || {}).online || {}).wins || 0, 10) }
    ];
}
