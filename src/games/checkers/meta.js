/* ============================================================
   NEXUS ARCADE · games/checkers/meta.js
   Ficha de Damas (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'checkers',
    name: 'Damas',
    emoji: '⛀',
    accent: '#fb923c',
    tagline: 'Contra la máquina · 2 jugadores · Online',
    description: 'Damas españolas: captura obligatoria con las leyes de cantidad y calidad, y damas voladoras. Juega contra la IA en 4 niveles, contra otra persona en el mismo dispositivo u online creando una sala o entrando con un código.',
    tags: ['Estrategia', 'Multijugador'],
    modes: [{ id: 'easy', label: 'Fácil' }, { id: 'normal', label: 'Normal' }, { id: 'hard', label: 'Difícil' }, { id: 'master', label: 'Maestro' }, { id: 'online', label: 'Online' }],
    metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'checkers') ? c.event : null;
    const cpuWin = (c, modes) => { const e = ev(c); return !!e && e.won && !e.extra.online && modes.includes(e.mode); };
    return [
        { id: 'dm_first', game: 'checkers', name: 'Primera victoria', desc: 'Gana una partida de damas a la máquina.', icon: '⛀', rarity: 'common',
            test: (c) => cpuWin(c, ['easy', 'normal', 'hard', 'master']) },
        { id: 'dm_normal', game: 'checkers', name: 'Buen jugador', desc: 'Gana a la máquina en Normal o superior.', icon: '⚔️', rarity: 'rare',
            test: (c) => cpuWin(c, ['normal', 'hard', 'master']) },
        { id: 'dm_hard', game: 'checkers', name: 'Experto del tablero', desc: 'Gana a la máquina en Difícil o superior.', icon: '🔥', rarity: 'epic',
            test: (c) => cpuWin(c, ['hard', 'master']) },
        { id: 'dm_master', game: 'checkers', name: 'Gran Maestro de damas', desc: 'Gana a la máquina en Maestro.', icon: '👑', rarity: 'legendary',
            test: (c) => cpuWin(c, ['master']) },
        { id: 'dm_crown', game: 'checkers', name: 'Coronación', desc: 'Corona un peón en dama.', icon: '⛁', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.crowned > 0; } },
        { id: 'dm_chain', game: 'checkers', name: 'Barrida', desc: 'Captura 3 piezas o más en una sola jugada.', icon: '💥', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.bestChain >= 3; } },
        { id: 'dm_kings', game: 'checkers', name: 'Corte real', desc: 'Ten 3 damas a la vez.', icon: '🏰', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.maxKings >= 3; } },
        { id: 'dm_clean', game: 'checkers', name: 'Sin un rasguño', desc: 'Gana a la máquina sin perder ninguna pieza.', icon: '🛡️', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.won && !e.extra.online && e.extra.lost === 0; } },
        { id: 'dm_online', game: 'checkers', name: 'Damas en la red', desc: 'Juega una partida de damas online.', icon: '🌐', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.online; } },
        { id: 'dm_online_win', game: 'checkers', name: 'Victoria a distancia', desc: 'Gana una partida de damas online.', icon: '🏆', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.online && e.won; } },
        { id: 'dm_wins10', game: 'checkers', name: 'Veterano de las damas', desc: 'Gana 10 partidas de damas.', icon: '🥇', rarity: 'epic',
            ...A.counter((c) => c.stats('checkers').wins || 0, 10) }
    ];
}
