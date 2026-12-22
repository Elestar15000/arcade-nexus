/* ============================================================
   NEXUS ARCADE · games/foosball/meta.js
   Ficha de Futbolín (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'foosball',
    name: 'Futbolín',
    emoji: '⚽',
    accent: '#2f6bff',
    tagline: 'Modelo Tsunami · Contra la máquina · 2 jugadores · Online',
    description: 'Futbolín español modelo Tsunami (portero, dos defensas, cinco medios y tres delanteros) con física real: carga el chut, golpea, cruza el tiro y levanta las figuras. Contra la IA en 4 niveles, a dos en el mismo dispositivo u online en tiempo real.',
    tags: ['Deportes', 'Multijugador'],
    modes: [{ id: 'easy', label: 'Fácil' }, { id: 'normal', label: 'Normal' }, { id: 'hard', label: 'Difícil' }, { id: 'master', label: 'Maestro' }, { id: 'local', label: '2 jugadores' }, { id: 'online', label: 'Online' }],
    metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'foosball') ? c.event : null;
    const cpuWin = (c, modes) => { const e = ev(c); return !!e && e.won && !e.extra.online && !e.extra.local && modes.includes(e.mode); };
    const realWin = (c) => { const e = ev(c); return !!e && e.won && !e.extra.local && e.extra.reason !== 'forfeit' ? e : null; };
    return [
        { id: 'fb_first', game: 'foosball', name: 'Primer partido ganado', desc: 'Gana un partido a la máquina.', icon: '⚽', rarity: 'common',
            test: (c) => cpuWin(c, ['easy', 'normal', 'hard', 'master']) },
        { id: 'fb_normal', game: 'foosball', name: 'De bar en bar', desc: 'Gana a la máquina en Normal o superior.', icon: '🍺', rarity: 'common',
            test: (c) => cpuWin(c, ['normal', 'hard', 'master']) },
        { id: 'fb_hard', game: 'foosball', name: 'Muñecas de acero', desc: 'Gana a la máquina en Difícil o superior.', icon: '🔥', rarity: 'rare',
            test: (c) => cpuWin(c, ['hard', 'master']) },
        { id: 'fb_master', game: 'foosball', name: 'Rey del futbolín', desc: 'Gana a la máquina en Maestro.', icon: '👑', rarity: 'legendary',
            test: (c) => cpuWin(c, ['master']) },
        { id: 'fb_clean', game: 'foosball', name: 'Portería a cero', desc: 'Gana un partido sin encajar ningún gol.', icon: '🧤', rarity: 'rare',
            test: (c) => { const e = realWin(c); return !!e && e.extra.ga === 0 && e.extra.reason === 'win'; } },
        { id: 'fb_rout', game: 'foosball', name: 'Goleada', desc: 'Gana por 4 goles o más de diferencia.', icon: '🥅', rarity: 'rare',
            test: (c) => { const e = realWin(c); return !!e && e.extra.gf - e.extra.ga >= 4; } },
        { id: 'fb_comeback', game: 'foosball', name: 'Remontada', desc: 'Gana un partido después de ir perdiendo por 2 goles o más.', icon: '🔄', rarity: 'epic',
            test: (c) => { const e = realWin(c); return !!e && e.extra.maxDeficit >= 2; } },
        { id: 'fb_golazo', game: 'foosball', name: 'Golazo', desc: 'Marca un gol con un chut fortísimo.', icon: '🚀', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && !e.extra.local && e.extra.golazos >= 1; } },
        { id: 'fb_keeper', game: 'foosball', name: 'Portero goleador', desc: 'Marca un gol chutando con el portero.', icon: '🦸', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && !e.extra.local && e.extra.keeperGoals >= 1; } },
        { id: 'fb_local', game: 'foosball', name: 'Pique en el bar', desc: 'Juega un partido a dos en el mismo dispositivo.', icon: '👥', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.local && e.extra.reason !== 'resign'; } },
        { id: 'fb_online', game: 'foosball', name: 'Futbolín en red', desc: 'Juega un partido online.', icon: '🌐', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.online; } },
        { id: 'fb_online_win', game: 'foosball', name: 'Campeón del barrio', desc: 'Gana un partido online.', icon: '🏆', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.online && e.won && e.extra.reason === 'win'; } },
        { id: 'fb_online10', game: 'foosball', name: 'Leyenda del futbolín', desc: 'Gana 10 partidos online.', icon: '🥇', rarity: 'epic',
            ...A.counter((c) => ((c.stats('foosball').byMode || {}).online || {}).wins || 0, 10) }
    ];
}
