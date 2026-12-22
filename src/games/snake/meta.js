/* ============================================================
   NEXUS ARCADE · games/snake/meta.js
   Ficha de Snake Neón (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'snake',
    name: 'Snake Neón',
    emoji: '🐍',
    accent: '#22c55e',
    tagline: 'Turbo · Salto · Portales · Rivales',
    description: 'Snake con energía para el Turbo y el Salto, frutas con poderes, portales, rocas, serpientes rivales con IA y un modo de lava que se encoge.',
    tags: ['Arcade', 'Acción'],
    modes: [{ id: 'classic', label: 'Clásico' }, { id: 'evolve', label: 'Evolución' }, { id: 'rival', label: 'Rival' }, { id: 'zone', label: 'Zona' }],
    metrics: [{ id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'snake') ? c.event : null;
    const sn = (c) => c.stats('snake');
    return [
        { id: 'sn_len15', game: 'snake', name: 'Culebrón', desc: 'Alcanza una longitud de 15.', icon: '📏', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.maxLen >= 15; } },
        { id: 'sn_len40', game: 'snake', name: 'Anaconda', desc: 'Alcanza una longitud de 40.', icon: '🐍', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.extra.maxLen >= 40; } },
        { id: 'sn_combo5', game: 'snake', name: 'En racha', desc: 'Encadena 5 frutas seguidas.', icon: '🔥', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.maxCombo >= 5; } },
        { id: 'sn_hop', game: 'snake', name: 'Salto del tigre', desc: 'Salta por encima de tu propio cuerpo.', icon: '🦘', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.hopOver >= 1; } },
        { id: 'sn_ghost', game: 'snake', name: 'Intangible', desc: 'Atraviesa tu propio cuerpo con 👻 Fantasma.', icon: '👻', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.ghostPass >= 1; } },
        { id: 'sn_full', game: 'snake', name: 'Sin hueco', desc: 'Llena el tablero entero con la serpiente.', icon: '🏆', rarity: 'legendary',
            test: (c) => { const e = ev(c); return !!e && e.extra.fullBoard >= 1; } },
        { id: 'sn_portal', game: 'snake', name: 'Viajero dimensional', desc: 'Cruza 8 portales en una partida.', icon: '🌀', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.portals >= 8; } },
        { id: 'sn_shroom', game: 'snake', name: 'Mal viaje', desc: 'Come 3 setas 🍄 en una partida.', icon: '🍄', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.shrooms >= 3; } },
        { id: 'sn_magnet', game: 'snake', name: 'Aspiradora', desc: 'Atrae 6 frutas con el Imán 🧲 en una partida.', icon: '🧲', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.magnetEats >= 6; } },
        { id: 'sn_bomb', game: 'snake', name: 'Voladura', desc: 'Destruye 5 rocas con Bombas 💣 en una partida.', icon: '💣', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.rocksBombed >= 5; } },
        { id: 'sn_arsenal', game: 'snake', name: 'Arsenal', desc: 'Usa 5 poderes distintos en una partida.', icon: '⚡', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.kinds >= 5; } },
        { id: 'sn_kill', game: 'snake', name: 'Depredador', desc: 'Elimina a una serpiente rival.', icon: '🦅', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.kills >= 1; } },
        { id: 'sn_kill5', game: 'snake', name: 'Rey de la jungla', desc: 'Elimina a 5 rivales en una partida.', icon: '👑', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.extra.kills >= 5; } },
        { id: 'sn_zone', game: 'snake', name: 'Piel de lava', desc: 'Aguanta 90 s en el modo Zona.', icon: '🔥', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.mode === 'zone' && e.extra.time >= 90; } },
        { id: 'sn_zone_max', game: 'snake', name: 'Último refugio', desc: 'Sobrevive hasta que la arena sea mínima.', icon: '🏝️', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.mode === 'zone' && e.extra.zoneLevel >= 9; } },
        { id: 'sn_classic', game: 'snake', name: 'Purista', desc: 'Consigue 300 puntos en el modo Clásico.', icon: '🟢', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.mode === 'classic' && e.score >= 300; } },
        { id: 'sn_score2k', game: 'snake', name: 'Neón brillante', desc: 'Consigue 2.000 puntos en una partida.', icon: '💎', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.score >= 2000; } },
        { id: 'sn_score6k', game: 'snake', name: 'Leyenda reptante', desc: 'Consigue 6.000 puntos en una partida.', icon: '🏆', rarity: 'legendary',
            test: (c) => { const e = ev(c); return !!e && e.score >= 6000; } },
        { id: 'sn_apples500', game: 'snake', name: 'Glotón', desc: 'Come 500 frutas en total.', icon: '🍎', rarity: 'rare',
            ...A.counter((c) => (sn(c).extra.totalApples || 0), 500) }
    ];
}
