/* ============================================================
   NEXUS ARCADE · games/chapas/meta.js
   Ficha de Fútbol chapas (siempre cargada): datos para el catálogo,
   las páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'chapas',
    name: 'Fútbol chapas',
    emoji: '⚽',
    accent: '#84cc16',
    tagline: 'Por turnos · Contra la máquina · Online 1 contra 1',
    description: 'Fútbol de chapas por turnos con física real: arrastra una de tus cinco chapas, suelta y golpea el balón hacia la portería rival. Si se lo pasas a otra de tus chapas se le queda pegado como a un imán y vuelves a lanzar, hasta tres pases por jugada. Juega contra la IA en 4 niveles, online contra otra persona o a dos en el mismo dispositivo.',
    tags: ['Deportes', 'Multijugador'],
    modes: [{ id: 'easy', label: 'Fácil' }, { id: 'normal', label: 'Normal' }, { id: 'hard', label: 'Difícil' }, { id: 'master', label: 'Maestro' }, { id: 'online', label: 'Online' }],
    metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'chapas') ? c.event : null;
    const cpuWin = (c, modes) => { const e = ev(c); return !!e && e.won && !e.extra.online && modes.includes(e.mode); };
    return [
        { id: 'fc_first', game: 'chapas', name: 'Primer pitido', desc: 'Gana un partido a la máquina.', icon: '⚽', rarity: 'common',
            test: (c) => cpuWin(c, ['easy', 'normal', 'hard', 'master']) },
        { id: 'fc_normal', game: 'chapas', name: 'Titular', desc: 'Gana a la máquina en Normal o superior.', icon: '👟', rarity: 'common',
            test: (c) => cpuWin(c, ['normal', 'hard', 'master']) },
        { id: 'fc_hard', game: 'chapas', name: 'Crack de las chapas', desc: 'Gana a la máquina en Difícil o superior.', icon: '🔥', rarity: 'rare',
            test: (c) => cpuWin(c, ['hard', 'master']) },
        { id: 'fc_master', game: 'chapas', name: 'Balón de oro', desc: 'Gana a la máquina en Maestro.', icon: '👑', rarity: 'legendary',
            test: (c) => cpuWin(c, ['master']) },
        { id: 'fc_clean', game: 'chapas', name: 'Portería a cero', desc: 'Gana un partido sin recibir ningún gol.', icon: '🧤', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.won && e.extra.cleanSheet; } },
        { id: 'fc_long', game: 'chapas', name: 'Desde mi campo', desc: 'Marca lanzando una chapa desde tu propio campo.', icon: '🚀', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.longGoals >= 1; } },
        { id: 'fc_bank', game: 'chapas', name: 'Al rebote', desc: 'Marca un gol después de que el balón toque una valla.', icon: '↩️', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.bankGoals >= 1; } },
        { id: 'fc_assist', game: 'chapas', name: 'Asistencia', desc: 'Marca un gol justo después de un pase.', icon: '🧲', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.passGoals >= 1; } },
        { id: 'fc_tiki', game: 'chapas', name: 'Tiqui-taca', desc: 'Marca un gol tras dos pases seguidos.', icon: '🔁', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.extra.bestAssist >= 2; } },
        { id: 'fc_comeback', game: 'chapas', name: 'Remontada', desc: 'Gana un partido en el que ibas perdiendo por 2 goles.', icon: '🔄', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.won && e.extra.comeback; } },
        { id: 'fc_online', game: 'chapas', name: 'Partido en red', desc: 'Juega un partido online.', icon: '🌐', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.online; } },
        { id: 'fc_online_win', game: 'chapas', name: 'Campeón del barrio', desc: 'Gana un partido online marcando los goles.', icon: '🏆', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.online && e.won && e.extra.reason === 'goals'; } },
        { id: 'fc_wins10', game: 'chapas', name: 'Temporada completa', desc: 'Gana 10 partidos.', icon: '🥇', rarity: 'epic',
            ...A.counter((c) => c.stats('chapas').wins || 0, 10) }
    ];
}
