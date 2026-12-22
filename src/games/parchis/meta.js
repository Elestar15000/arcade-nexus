/* ============================================================
   NEXUS ARCADE · games/parchis/meta.js
   Ficha de Parchís (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'parchis',
    name: 'Parchís',
    emoji: '🎲',
    accent: '#f59e0b',
    tagline: 'Tablero de 4 o 6 · Contra la máquina · Online con bots',
    description: 'El parchís de toda la vida en tablero de 4 o de 6 colores: saca con un 5, come y cuenta 20, barreras, seguros y pasillo hasta la meta. Contra bots en 3 niveles u online de 2 a 6 jugadores eligiendo color en la sala.',
    tags: ['Tablero', 'Multijugador'],
    modes: [{ id: 'easy', label: 'Fácil' }, { id: 'normal', label: 'Normal' }, { id: 'hard', label: 'Difícil' }, { id: 'online', label: 'Online' }],
    metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'parchis' && !c.event.extra.abandoned) ? c.event : null;
    const cpuWin = (c, lv) => { const e = ev(c); return !!e && e.won && !e.extra.online && lv.includes(e.mode); };
    return [
        { id: 'pa_first', game: 'parchis', name: '¡Parchís!', desc: 'Gana una partida a la máquina.', icon: '🎲', rarity: 'common', test: (c) => cpuWin(c, ['easy', 'normal', 'hard']) },
        { id: 'pa_normal', game: 'parchis', name: 'Jugador de casino', desc: 'Gana a la máquina en Normal o Difícil.', icon: '🎯', rarity: 'common', test: (c) => cpuWin(c, ['normal', 'hard']) },
        { id: 'pa_hard', game: 'parchis', name: 'Maestro del tablero', desc: 'Gana a la máquina en Difícil.', icon: '🔥', rarity: 'epic', test: (c) => cpuWin(c, ['hard']) },
        { id: 'pa_six', game: 'parchis', name: 'Mesa grande', desc: 'Gana una partida de 6 jugadores.', icon: '⬡', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.won && e.extra.players >= 6; } },
        { id: 'pa_eat', game: 'parchis', name: '¡Me como una y cuento 20!', desc: 'Cómete una ficha rival.', icon: '🍽️', rarity: 'common', test: (c) => { const e = ev(c); return !!e && e.extra.captures >= 1; } },
        { id: 'pa_shark', game: 'parchis', name: 'Tiburón', desc: 'Cómete 5 fichas en una misma partida.', icon: '🦈', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.extra.captures >= 5; } },
        { id: 'pa_untouched', game: 'parchis', name: 'Intocable', desc: 'Gana sin que te coman ninguna ficha.', icon: '🛡️', rarity: 'epic', test: (c) => { const e = ev(c); return !!e && e.extra.untouched; } },
        { id: 'pa_perfect', game: 'parchis', name: 'Paseo triunfal', desc: 'Gana antes de que ningún rival meta una ficha.', icon: '👑', rarity: 'legendary', test: (c) => { const e = ev(c); return !!e && e.extra.perfect; } },
        { id: 'pa_triple', game: 'parchis', name: 'Gafe', desc: 'Saca tres 6 seguidos (o tres dobles con dos dados).', icon: '😵', rarity: 'common', test: (c) => { const e = ev(c); return !!e && e.extra.tripleSix >= 1; } },
        { id: 'pa_online', game: 'parchis', name: 'Parchís en red', desc: 'Juega una partida online.', icon: '🌐', rarity: 'common', test: (c) => { const e = ev(c); return !!e && e.extra.online; } },
        { id: 'pa_online_win', game: 'parchis', name: 'Rey de la mesa', desc: 'Gana una partida online.', icon: '🏆', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.extra.online && e.won; } },
        { id: 'pa_wins10', game: 'parchis', name: 'Veterano del parchís', desc: 'Gana 10 partidas.', icon: '🥇', rarity: 'epic', ...A.counter((c) => c.stats('parchis').wins || 0, 10) }
    ];
}
