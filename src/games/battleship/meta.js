/* ============================================================
   NEXUS ARCADE · games/battleship/meta.js
   Ficha de Hundir la flota (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'battleship',
    name: 'Hundir la flota',
    emoji: '🚢',
    accent: '#38bdf8',
    tagline: 'Contra la máquina · Online 1 contra 1',
    description: 'La batalla naval de siempre en dos variantes: la flota clásica de 5 barcos o «Libre», repartiendo 18 casillas en los barcos que quieras. Los barcos pueden ir pegados y al final ves los dos tableros. Si aciertas, repites. Contra la IA en 4 niveles o contra otra persona online, con verificación anti-trampas del tablero.',
    tags: ['Estrategia', 'Multijugador'],
    modes: [{ id: 'easy', label: 'Fácil' }, { id: 'normal', label: 'Normal' }, { id: 'hard', label: 'Difícil' }, { id: 'master', label: 'Maestro' }, { id: 'online', label: 'Online' }],
    metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'battleship') ? c.event : null;
    const cpuWin = (c, modes) => { const e = ev(c); return !!e && e.won && !e.extra.online && modes.includes(e.mode); };
    return [
        { id: 'bs_first', game: 'battleship', name: 'Bautismo de fuego', desc: 'Gana una batalla a la máquina.', icon: '🚢', rarity: 'common',
            test: (c) => cpuWin(c, ['easy', 'normal', 'hard', 'master']) },
        { id: 'bs_normal', game: 'battleship', name: 'Capitán de fragata', desc: 'Gana a la máquina en Normal o superior.', icon: '⚔️', rarity: 'common',
            test: (c) => cpuWin(c, ['normal', 'hard', 'master']) },
        { id: 'bs_hard', game: 'battleship', name: 'Capitán de navío', desc: 'Gana a la máquina en Difícil o superior.', icon: '🔥', rarity: 'rare',
            test: (c) => cpuWin(c, ['hard', 'master']) },
        { id: 'bs_master', game: 'battleship', name: 'Almirante', desc: 'Gana a la máquina en Maestro.', icon: '🎖️', rarity: 'legendary',
            test: (c) => cpuWin(c, ['master']) },
        { id: 'bs_flawless', game: 'battleship', name: 'Intocable', desc: 'Gana sin perder ningún barco.', icon: '🛡️', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.won && !e.extra.forfeit && e.extra.lost === 0; } },
        { id: 'bs_eagle', game: 'battleship', name: 'Ojo de halcón', desc: 'Gana con una precisión del 55 % o más.', icon: '🦅', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.won && !e.extra.forfeit && e.extra.acc >= 0.55; } },
        { id: 'bs_streak', game: 'battleship', name: 'Fuego graneado', desc: 'Acierta 6 disparos seguidos.', icon: '💥', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.maxStreak >= 6; } },
        { id: 'bs_sunk50', game: 'battleship', name: 'Cementerio marino', desc: 'Hunde 50 barcos en total.', icon: '⚓', rarity: 'epic',
            ...A.counter((c) => (c.stats('battleship').extra.sunk || 0), 50) },
        { id: 'bs_online', game: 'battleship', name: 'Flota conectada', desc: 'Juega una batalla online.', icon: '🌐', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.online; } },
        { id: 'bs_online_win', game: 'battleship', name: 'Dueño de los mares', desc: 'Gana una batalla online hasta el final.', icon: '🏆', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.online && e.won && !e.extra.forfeit; } },
        { id: 'bs_online10', game: 'battleship', name: 'Gran Armada', desc: 'Gana 10 batallas online.', icon: '🥇', rarity: 'epic',
            ...A.counter((c) => ((c.stats('battleship').byMode || {}).online || {}).wins || 0, 10) }
    ];
}
