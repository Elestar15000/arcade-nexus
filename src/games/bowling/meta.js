/* ============================================================
   NEXUS ARCADE · games/bowling/meta.js
   Ficha de Bolos (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'bowling',
    name: 'Bolos',
    emoji: '🎳',
    accent: '#f472b6',
    tagline: '10 cuadros · Solo, contra la máquina, a varios u online',
    description: 'Bolos de 10 cuadros en 3D con física real: elige el sitio, apunta, dale efecto a la bola y lánzala deslizando el dedo. Plenos, semiplenos y splits con la puntuación oficial. Juega solo, contra la IA en 4 niveles, de 2 a 4 en el mismo dispositivo u online.',
    tags: ['Deportes', 'Multijugador'],
    modes: [{ id: 'solo', label: 'Solo' }, { id: 'easy', label: 'Fácil' }, { id: 'normal', label: 'Normal' }, { id: 'hard', label: 'Difícil' }, { id: 'master', label: 'Maestro' }, { id: 'online', label: 'Online' }],
    metrics: [{ id: 'score', label: 'Mejor partida' }, { id: 'wins', label: 'Victorias' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'bowling') ? c.event : null;
    const cpuWin = (c, modes) => { const e = ev(c); return !!e && e.won && !e.extra.online && !e.extra.solo && modes.includes(e.mode); };
    const full = (c, min) => { const e = ev(c); return !!e && e.extra.complete && e.extra.total >= min; };
    return [
        { id: 'bo_strike', game: 'bowling', name: '¡Pleno!', desc: 'Tira los 10 bolos con la primera bola.', icon: '🎳', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.strikes >= 1; } },
        { id: 'bo_turkey', game: 'bowling', name: 'Turkey', desc: 'Encadena 3 plenos seguidos.', icon: '🦃', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.maxRow >= 3; } },
        { id: 'bo_150', game: 'bowling', name: 'Buena partida', desc: 'Termina una partida con 150 puntos o más.', icon: '⭐', rarity: 'common', test: (c) => full(c, 150) },
        { id: 'bo_200', game: 'bowling', name: 'Club de los 200', desc: 'Termina una partida con 200 puntos o más.', icon: '🌟', rarity: 'epic', test: (c) => full(c, 200) },
        { id: 'bo_perfect', game: 'bowling', name: 'Partida perfecta', desc: '300 puntos: 12 plenos seguidos.', icon: '👑', rarity: 'legendary', test: (c) => full(c, 300) },
        { id: 'bo_clean', game: 'bowling', name: 'Sin cuadros abiertos', desc: 'Termina una partida con pleno o semipleno en los 10 cuadros.', icon: '🧹', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.extra.clean; } },
        { id: 'bo_split', game: 'bowling', name: 'Split convertido', desc: 'Haz semipleno después de un split.', icon: '🪓', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.splitConv >= 1; } },
        { id: 'bo_first', game: 'bowling', name: 'Primera victoria', desc: 'Gana a la máquina.', icon: '🤖', rarity: 'common', test: (c) => cpuWin(c, ['easy', 'normal', 'hard', 'master']) },
        { id: 'bo_hard', game: 'bowling', name: 'Rey de la bolera', desc: 'Gana a la máquina en Difícil o superior.', icon: '🔥', rarity: 'rare', test: (c) => cpuWin(c, ['hard', 'master']) },
        { id: 'bo_master', game: 'bowling', name: 'Leyenda de las pistas', desc: 'Gana a la máquina en Maestro.', icon: '💀', rarity: 'legendary', test: (c) => cpuWin(c, ['master']) },
        { id: 'bo_online', game: 'bowling', name: 'Bolera en red', desc: 'Juega una partida online.', icon: '🌐', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.online; } },
        { id: 'bo_online_win', game: 'bowling', name: 'Campeón de la liga', desc: 'Gana una partida online completa.', icon: '🏆', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.online && e.won && e.extra.complete; } },
        { id: 'bo_wins10', game: 'bowling', name: 'Diez victorias', desc: 'Gana 10 partidas contra alguien.', icon: '🥇', rarity: 'epic',
            ...A.counter((c) => { const s = c.stats('bowling'), m = s.byMode || {}; return ['easy', 'normal', 'hard', 'master', 'online'].reduce((n, k) => n + ((m[k] || {}).wins || 0), 0); }, 10) }
    ];
}
