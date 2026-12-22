/* ============================================================
   NEXUS ARCADE · games/cardgames/meta.js
   Ficha de Brisca, Guiñote, Chinchón (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (games.js) se descarga al abrirlo.
   ============================================================ */
export const metas = [
    {
        id: 'brisca',
        name: 'Brisca',
        emoji: '🂡',
        accent: '#f59e0b',
        tagline: 'Contra la máquina · Online 1 contra 1',
        description: 'La Brisca de toda la vida con baraja española: mano a mano, triunfo por la muestra y gana quien pase de 60. Contra un bot o contra otra persona online.',
        tags: ['Cartas', 'Multijugador'],
        modes: [{ id: 'cpu', label: 'Contra la máquina' }, { id: 'online', label: 'Online' }],
        metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }]
    },
    {
        id: 'guinote',
        name: 'Guiñote',
        emoji: '🃏',
        accent: '#ef4444',
        tagline: 'Contra la máquina · Online 2 contra 2',
        description: 'El Guiñote aragonés en dos parejas: cantes de 20 y 40, cambio del siete, arrastre y vueltas hasta 101. Los asientos que falten los ocupan bots.',
        tags: ['Cartas', 'Multijugador'],
        modes: [{ id: 'cpu', label: 'Contra la máquina' }, { id: 'online', label: 'Online' }],
        metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }]
    },
    {
        id: 'chinchon',
        name: 'Chinchón',
        emoji: '🎴',
        accent: '#22c55e',
        tagline: 'Contra la máquina · Online de 2 a 4',
        description: 'Dos barajas y dos comodines: roba, descarta y forma grupos y escaleras. Cierra con una carta de 5 o menos, réstate 10 o 25, liga tus sueltas y no llegues a 100 (o a 50). ¡Y si haces chinchón, ganas!',
        tags: ['Cartas', 'Multijugador'],
        modes: [{ id: 'cpu', label: 'Contra la máquina' }, { id: 'online', label: 'Online' }],
        metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }]
    }
];

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c, g) => (c.event && c.event.game === g ? c.event : null);
    const onlineWins = (g) => (c) => ((c.stats(g).byMode || {}).online || {}).wins || 0;
    return [
        { id: 'br_first', game: 'brisca', name: 'Primera brisca', desc: 'Gana una partida de Brisca.', icon: '🂡', rarity: 'common', test: (c) => { const e = ev(c, 'brisca'); return !!e && e.won; } },
        { id: 'br_90', game: 'brisca', name: 'Paliza', desc: 'Gana una Brisca con 90 puntos o más.', icon: '💪', rarity: 'rare', test: (c) => { const e = ev(c, 'brisca'); return !!e && e.won && e.extra.pts >= 90; } },
        { id: 'br_swap', game: 'brisca', name: 'Cambiazo', desc: 'Cambia el siete por la muestra.', icon: '🔄', rarity: 'common', test: (c) => { const e = ev(c, 'brisca'); return !!e && e.extra.swaps > 0; } },
        { id: 'br_online', game: 'brisca', name: 'Brisca en la red', desc: 'Gana una Brisca online.', icon: '🌐', rarity: 'rare', test: (c) => { const e = ev(c, 'brisca'); return !!e && e.won && e.extra.online; } },
        { id: 'br_online10', game: 'brisca', name: 'Rey del casino', desc: 'Gana 10 Briscas online.', icon: '🥇', rarity: 'epic', ...A.counter(onlineWins('brisca'), 10) },
        { id: 'gu_first', game: 'guinote', name: 'Buena pareja', desc: 'Gana una partida de Guiñote.', icon: '🃏', rarity: 'common', test: (c) => { const e = ev(c, 'guinote'); return !!e && e.won; } },
        { id: 'gu_40', game: 'guinote', name: '¡Las cuarenta!', desc: 'Canta las 40 en el Guiñote.', icon: '🎵', rarity: 'rare', test: (c) => { const e = ev(c, 'guinote'); return !!e && e.extra.sang40; } },
        { id: 'gu_cantes', game: 'guinote', name: 'Tenor de casino', desc: 'Haz 15 cantes en total.', icon: '🎤', rarity: 'epic', ...A.counter((c) => c.stats('guinote').extra.cantes || 0, 15) },
        { id: 'gu_online', game: 'guinote', name: 'Mesa completa', desc: 'Gana un Guiñote online.', icon: '🌐', rarity: 'rare', test: (c) => { const e = ev(c, 'guinote'); return !!e && e.won && e.extra.online; } },
        { id: 'gu_online10', game: 'guinote', name: 'Pareja de oro', desc: 'Gana 10 Guiñotes online.', icon: '🥇', rarity: 'epic', ...A.counter(onlineWins('guinote'), 10) },
        { id: 'cn_first', game: 'chinchon', name: 'Último en pie', desc: 'Gana una partida de Chinchón.', icon: '🎴', rarity: 'common', test: (c) => { const e = ev(c, 'chinchon'); return !!e && e.won; } },
        { id: 'ch_4', game: 'chinchon', name: 'Mesa llena', desc: 'Gana un Chinchón de 4 jugadores.', icon: '👑', rarity: 'rare', test: (c) => { const e = ev(c, 'chinchon'); return !!e && e.won && e.extra.players === 4; } },
        { id: 'ch_minus10', game: 'chinchon', name: 'Menos diez', desc: 'Cierra con todas las cartas combinadas.', icon: '➖', rarity: 'rare', test: (c) => { const e = ev(c, 'chinchon'); return !!e && e.extra.minus10 > 0; } },
        { id: 'ch_minus25', game: 'chinchon', name: 'Menos veinticinco', desc: 'Cierra con un chinchón con comodines.', icon: '⏬', rarity: 'epic', test: (c) => { const e = ev(c, 'chinchon'); return !!e && e.extra.minus25 > 0; } },
        { id: 'ch_chinchon', game: 'chinchon', name: '¡Chinchón!', desc: 'Consigue siete cartas seguidas del mismo palo.', icon: '🌈', rarity: 'legendary', test: (c) => { const e = ev(c, 'chinchon'); return !!e && e.extra.chinchon; } },
        { id: 'cn_online', game: 'chinchon', name: 'Chinchón conectado', desc: 'Gana un Chinchón online.', icon: '🌐', rarity: 'rare', test: (c) => { const e = ev(c, 'chinchon'); return !!e && e.won && e.extra.online; } },
        { id: 'cn_online10', game: 'chinchon', name: 'Leyenda del bar', desc: 'Gana 10 Chinchones online.', icon: '🥇', rarity: 'epic', ...A.counter(onlineWins('chinchon'), 10) }
    ];
}
