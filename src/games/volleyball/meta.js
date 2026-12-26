/* ============================================================
   NEXUS ARCADE · games/volleyball/meta.js
   Ficha de Vóley Playa (siempre cargada): datos para el catálogo,
   las páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'volleyball',
    name: 'Vóley Playa',
    emoji: '🏐',
    accent: '#ffb020',
    tagline: 'Tu Nexito en la arena · CPU · 2 jugadores · Online',
    description: 'Vóley playa uno contra uno en el que juega tu Nexito con todo lo que lleva puesto. Recibe, colócatela con hasta tres toques, salta y remata por encima de la red. Contra la máquina en 4 niveles, a dos en el mismo dispositivo u online en tiempo real contra el Nexito de otra persona.',
    tags: ['Deportes', 'Multijugador'],
    modes: [{ id: 'easy', label: 'Fácil' }, { id: 'normal', label: 'Normal' }, { id: 'hard', label: 'Difícil' }, { id: 'master', label: 'Maestro' }, { id: 'local', label: '2 jugadores' }, { id: 'online', label: 'Online' }],
    metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'volleyball') ? c.event : null;
    const cpuWin = (c, modes) => { const e = ev(c); return !!e && e.won && !e.extra.online && !e.extra.local && modes.includes(e.mode); };
    const realWin = (c) => { const e = ev(c); return !!e && e.won && !e.extra.local && e.extra.reason !== 'forfeit' ? e : null; };
    const real = (c) => { const e = ev(c); return e && !e.extra.local ? e : null; };
    return [
        { id: 'vb_first', game: 'volleyball', name: 'Pies en la arena', desc: 'Gana un partido a la máquina.', icon: '🏐', rarity: 'common',
            test: (c) => cpuWin(c, ['easy', 'normal', 'hard', 'master']) },
        { id: 'vb_normal', game: 'volleyball', name: 'Bronceado de campeón', desc: 'Gana a la máquina en Normal o superior.', icon: '☀️', rarity: 'common',
            test: (c) => cpuWin(c, ['normal', 'hard', 'master']) },
        { id: 'vb_hard', game: 'volleyball', name: 'Rey de la playa', desc: 'Gana a la máquina en Difícil o superior.', icon: '🔥', rarity: 'rare',
            test: (c) => cpuWin(c, ['hard', 'master']) },
        { id: 'vb_master', game: 'volleyball', name: 'Leyenda de la arena', desc: 'Gana a la máquina en Maestro.', icon: '💀', rarity: 'legendary',
            test: (c) => cpuWin(c, ['master']) },
        { id: 'vb_smash', game: 'volleyball', name: 'Martillazo', desc: 'Consigue 5 puntos de remate en un partido.', icon: '💥', rarity: 'rare',
            test: (c) => { const e = real(c); return !!e && e.extra.smashPoints >= 5; } },
        { id: 'vb_ace', game: 'volleyball', name: 'Saque directo', desc: 'Haz 2 puntos directos de saque en un partido.', icon: '🎯', rarity: 'rare',
            test: (c) => { const e = real(c); return !!e && e.extra.aces >= 2; } },
        { id: 'vb_rally', game: 'volleyball', name: 'No la dejes caer', desc: 'Juega un punto de 25 toques o más.', icon: '♾️', rarity: 'rare',
            test: (c) => { const e = real(c); return !!e && e.extra.bestRally >= 25; } },
        { id: 'vb_clean', game: 'volleyball', name: 'Ni un grano de arena', desc: 'Gana en Normal o superior sin que te hagan un punto.', icon: '🧹', rarity: 'epic',
            test: (c) => cpuWin(c, ['normal', 'hard', 'master']) && ev(c).extra.ga === 0 },
        { id: 'vb_comeback', game: 'volleyball', name: 'Marea alta', desc: 'Gana un partido tras ir 4 puntos abajo.', icon: '🌊', rarity: 'epic',
            test: (c) => { const e = realWin(c); return !!e && e.extra.maxDeficit >= 4; } },
        { id: 'vb_wins25', game: 'volleyball', name: 'Verano infinito', desc: 'Gana 25 partidos.', icon: '🌴', rarity: 'epic',
            ...A.counter((c) => (c.stats('volleyball') || {}).wins || 0, 25) },
        { id: 'vb_local', game: 'volleyball', name: 'Pique en el chiringuito', desc: 'Juega un partido a dos jugadores.', icon: '👥', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && !!e.extra.local; } },
        { id: 'vb_online', game: 'volleyball', name: 'Playa abierta', desc: 'Juega un partido online.', icon: '🌐', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && !!e.extra.online; } },
        { id: 'vb_online_win', game: 'volleyball', name: 'Bandera en la arena', desc: 'Gana un partido online.', icon: '🏆', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.online && e.won && e.extra.reason === 'win'; } },
        { id: 'vb_online10', game: 'volleyball', name: 'Circuito mundial', desc: 'Gana 10 partidos online.', icon: '🥇', rarity: 'epic',
            ...A.counter((c) => ((c.stats('volleyball') || {}).byMode?.online || {}).wins || 0, 10) }
    ];
}
