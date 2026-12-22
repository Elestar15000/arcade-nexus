/* ============================================================
   NEXUS ARCADE · games/billiards/meta.js
   Ficha de Billar (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'billiards',
    name: 'Billar',
    emoji: '🎱',
    accent: '#34d399',
    tagline: 'Bola 8 · Contra la máquina · Online 1 contra 1',
    description: 'Billar americano a la bola 8 con física real: choques, bandas, troneras y efecto en la blanca (alto, bajo y lateral). Juega contra la IA en 4 niveles, contra otra persona online o en modo práctica.',
    tags: ['Deportes', 'Multijugador'],
    modes: [{ id: 'easy', label: 'Fácil' }, { id: 'normal', label: 'Normal' }, { id: 'hard', label: 'Difícil' }, { id: 'master', label: 'Maestro' }, { id: 'online', label: 'Online' }, { id: 'practice', label: 'Práctica' }],
    metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'billiards') ? c.event : null;
    const cpuWin = (c, modes) => { const e = ev(c); return !!e && e.won && !e.extra.online && !e.extra.practice && modes.includes(e.mode); };
    return [
        { id: 'bi_first', game: 'billiards', name: 'Primera bola 8', desc: 'Gana una partida a la máquina.', icon: '🎱', rarity: 'common',
            test: (c) => cpuWin(c, ['easy', 'normal', 'hard', 'master']) },
        { id: 'bi_normal', game: 'billiards', name: 'Buen pulso', desc: 'Gana a la máquina en Normal o superior.', icon: '🎯', rarity: 'common',
            test: (c) => cpuWin(c, ['normal', 'hard', 'master']) },
        { id: 'bi_hard', game: 'billiards', name: 'Tiburón', desc: 'Gana a la máquina en Difícil o superior.', icon: '🦈', rarity: 'rare',
            test: (c) => cpuWin(c, ['hard', 'master']) },
        { id: 'bi_master', game: 'billiards', name: 'Maestro del paño', desc: 'Gana a la máquina en Maestro.', icon: '👑', rarity: 'legendary',
            test: (c) => cpuWin(c, ['master']) },
        { id: 'bi_break', game: 'billiards', name: 'Saque de campeón', desc: 'Mete 2 bolas o más en el saque.', icon: '💥', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.breakPot >= 2; } },
        { id: 'bi_combo', game: 'billiards', name: 'Tres de golpe', desc: 'Mete 3 bolas o más en un solo tiro.', icon: '🎆', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.extra.maxShot >= 3; } },
        { id: 'bi_bank', game: 'billiards', name: 'Por banda', desc: 'Mete una bola que antes ha tocado banda.', icon: '↩️', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.banks >= 1; } },
        { id: 'bi_run5', game: 'billiards', name: 'Racha de cinco', desc: 'Mete 5 bolas seguidas sin ceder el turno.', icon: '🔥', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && !e.extra.practice && e.extra.maxRun >= 5; } },
        { id: 'bi_runout', game: 'billiards', name: 'Tacada limpia', desc: 'Gana metiendo tus 7 bolas y la 8 en un solo turno.', icon: '🧹', rarity: 'legendary',
            test: (c) => { const e = ev(c); return !!e && e.won && e.extra.runOut; } },
        { id: 'bi_clean', game: 'billiards', name: 'Juego limpio', desc: 'Gana sin cometer ninguna falta (Normal o superior, u online).', icon: '🧤', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.won && !e.extra.practice && e.extra.fouls === 0 && e.mode !== 'easy' && e.extra.reason !== 'forfeit'; } },
        { id: 'bi_practice', game: 'billiards', name: 'Mesa limpia', desc: 'En práctica, mete las 15 bolas en 30 tiros o menos.', icon: '🧽', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.extra.practice && e.won && e.extra.shots <= 30; } },
        { id: 'bi_online', game: 'billiards', name: 'Billar en red', desc: 'Juega una partida online.', icon: '🌐', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.online; } },
        { id: 'bi_online_win', game: 'billiards', name: 'Rey de los billares', desc: 'Gana una partida online metiendo la 8.', icon: '🏆', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.online && e.won && e.extra.reason === 'eight'; } },
        { id: 'bi_online10', game: 'billiards', name: 'Leyenda del billar', desc: 'Gana 10 partidas online.', icon: '🥇', rarity: 'epic',
            ...A.counter((c) => ((c.stats('billiards').byMode || {}).online || {}).wins || 0, 10) }
    ];
}
