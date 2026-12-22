/* ============================================================
   NEXUS ARCADE · games/cardgames/meta-more.js
   Ficha de Póker, Mentiroso (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (games-more.js) se descarga al abrirlo.
   ============================================================ */
export const metas = [
    {
        id: 'poker',
        name: 'Póker',
        emoji: '♠️',
        accent: '#10b981',
        tagline: 'Contra la máquina · Online de 2 a 4',
        description: 'Texas Hold\'em sin límite con baraja francesa: ciegas que suben, all-in con botes secundarios y bots que farolean. Gana quien se queda con todas las fichas.',
        tags: ['Cartas', 'Multijugador'],
        modes: [{ id: 'cpu', label: 'Contra la máquina' }, { id: 'online', label: 'Online' }],
        metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }]
    },
    {
        id: 'mentiroso',
        name: 'Mentiroso',
        emoji: '🤥',
        accent: '#8b5cf6',
        tagline: 'Contra la máquina · Online de 2 a 4',
        description: 'Echa cartas boca abajo diciendo un número, aunque no sea verdad, y grita «¡Mentiroso!» cuando no te lo creas. Gana el primero que se queda sin cartas.',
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
        { id: 'pk_first', game: 'poker', name: 'Primera mesa', desc: 'Gana una partida de Póker.', icon: '♠️', rarity: 'common', test: (c) => { const e = ev(c, 'poker'); return !!e && e.won; } },
        { id: 'pk_full', game: 'poker', name: 'Mano de lujo', desc: 'Llega al showdown con un full o mejor.', icon: '🏠', rarity: 'rare', test: (c) => { const e = ev(c, 'poker'); return !!e && e.extra.bestCat >= 6; } },
        { id: 'pk_quads', game: 'poker', name: 'Cuatro iguales', desc: 'Enseña un póker o una escalera de color.', icon: '💎', rarity: 'epic', test: (c) => { const e = ev(c, 'poker'); return !!e && e.extra.bestCat >= 7; } },
        { id: 'pk_bluff', game: 'poker', name: 'Cara de póker', desc: 'Gana un bote de farol: todos se retiran y tú no tenías nada.', icon: '😐', rarity: 'rare', test: (c) => { const e = ev(c, 'poker'); return !!e && e.extra.bluffWins > 0; } },
        { id: 'pk_allin', game: 'poker', name: 'Todo o nada', desc: 'Gana un bote yendo all-in.', icon: '💥', rarity: 'common', test: (c) => { const e = ev(c, 'poker'); return !!e && e.extra.allinWins > 0; } },
        { id: 'pk_online', game: 'poker', name: 'Tahúr en la red', desc: 'Gana una partida de Póker online.', icon: '🌐', rarity: 'rare', test: (c) => { const e = ev(c, 'poker'); return !!e && e.won && e.extra.online; } },
        { id: 'pk_online10', game: 'poker', name: 'Leyenda del casino', desc: 'Gana 10 partidas de Póker online.', icon: '🥇', rarity: 'epic', ...A.counter(onlineWins('poker'), 10) },
        { id: 'mt_first', game: 'mentiroso', name: 'Sin cartas', desc: 'Gana una partida de Mentiroso.', icon: '🤥', rarity: 'common', test: (c) => { const e = ev(c, 'mentiroso'); return !!e && e.won; } },
        { id: 'mt_bluff', game: 'mentiroso', name: 'Farol final', desc: 'Gana con una última jugada que era mentira.', icon: '🎭', rarity: 'rare', test: (c) => { const e = ev(c, 'mentiroso'); return !!e && e.won && e.extra.bluffWin; } },
        { id: 'mt_catch', game: 'mentiroso', name: 'Detector de mentiras', desc: 'Pilla 25 mentiras en total.', icon: '🕵️', rarity: 'epic', ...A.counter((c) => c.stats('mentiroso').extra.goodCalls || 0, 25) },
        { id: 'mt_clean', game: 'mentiroso', name: 'Honrado', desc: 'Gana sin que te pillen ni una vez.', icon: '😇', rarity: 'rare', test: (c) => { const e = ev(c, 'mentiroso'); return !!e && e.won && e.extra.caught === 0; } },
        { id: 'mt_online', game: 'mentiroso', name: 'Mentiroso conectado', desc: 'Gana un Mentiroso online.', icon: '🌐', rarity: 'rare', test: (c) => { const e = ev(c, 'mentiroso'); return !!e && e.won && e.extra.online; } },
        { id: 'mt_online10', game: 'mentiroso', name: 'Pinocho', desc: 'Gana 10 Mentirosos online.', icon: '🥇', rarity: 'epic', ...A.counter(onlineWins('mentiroso'), 10) }
    ];
}
