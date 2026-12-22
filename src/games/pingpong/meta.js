/* ============================================================
   NEXUS ARCADE · games/pingpong/meta.js
   Ficha de Ping Pong (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'pingpong',
    name: 'Ping Pong',
    emoji: '🏓',
    accent: '#ff5a4f',
    tagline: 'Tenis de mesa en 3D · Contra la máquina',
    description: 'Tenis de mesa en 3D con física de verdad: la bola bota, coge efecto y se frena en la red. Colocas la pala donde va a llegar la bola y la mueves al golpear: el barrido decide la fuerza, el efecto liftado o cortado y la dirección. Saque reglamentario, partidas a 11 con dos de ventaja y 4 niveles de CPU, de Fácil a Maestro.',
    tags: ['Deportes', '3D'],
    modes: [{ id: 'easy', label: 'Fácil' }, { id: 'normal', label: 'Normal' }, { id: 'hard', label: 'Difícil' }, { id: 'master', label: 'Maestro' }],
    metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'pingpong') ? c.event : null;
    const win = (c, modes) => { const e = ev(c); return !!e && e.won && e.extra.reason === 'win' && modes.includes(e.mode); };
    const played = (c) => { const e = ev(c); return e && e.extra.reason !== 'resign' ? e : null; };
    return [
        { id: 'pp_first', game: 'pingpong', name: 'Primer partido', desc: 'Gana un partido de ping pong a la máquina.', icon: '🏓', rarity: 'common',
            test: (c) => win(c, ['easy', 'normal', 'hard', 'master']) },
        { id: 'pp_normal', game: 'pingpong', name: 'Buena muñeca', desc: 'Gana a la máquina en Normal o superior.', icon: '🎯', rarity: 'common',
            test: (c) => win(c, ['normal', 'hard', 'master']) },
        { id: 'pp_hard', game: 'pingpong', name: 'Reflejos de acero', desc: 'Gana a la máquina en Difícil o superior.', icon: '⚡', rarity: 'rare',
            test: (c) => win(c, ['hard', 'master']) },
        { id: 'pp_master', game: 'pingpong', name: 'Campeón de la mesa', desc: 'Gana a la máquina en Maestro.', icon: '👑', rarity: 'legendary',
            test: (c) => win(c, ['master']) },
        { id: 'pp_ace', game: 'pingpong', name: 'Saque directo', desc: 'Gana un punto con tu saque sin que el rival la toque.', icon: '🚀', rarity: 'common',
            test: (c) => { const e = played(c); return !!e && e.extra.aces >= 1; } },
        { id: 'pp_rally', game: 'pingpong', name: 'Peloteo eterno', desc: 'Juega un punto de 15 golpes o más.', icon: '🔁', rarity: 'rare',
            test: (c) => { const e = played(c); return !!e && e.extra.maxRally >= 15; } },
        { id: 'pp_smash', game: 'pingpong', name: 'Martillo', desc: 'Remata 5 veces en un mismo partido.', icon: '🔨', rarity: 'rare',
            test: (c) => { const e = played(c); return !!e && e.extra.smashes >= 5; } },
        { id: 'pp_shutout', game: 'pingpong', name: 'Juego en blanco', desc: 'Gana un juego sin ceder ningún punto (11-0).', icon: '🥚', rarity: 'epic',
            test: (c) => { const e = played(c); return !!e && e.extra.shutout; } },
        { id: 'pp_comeback', game: 'pingpong', name: 'Remontada', desc: 'Gana un juego después de ir perdiendo por 5 puntos o más.', icon: '🔄', rarity: 'epic',
            test: (c) => { const e = played(c); return !!e && e.extra.comeback; } },
        { id: 'pp_wins10', game: 'pingpong', name: 'Habitual del club', desc: 'Gana 10 partidos de ping pong.', icon: '🏆', rarity: 'rare',
            ...A.counter((c) => (c.stats('pingpong') || {}).wins || 0, 10) }
    ];
}
