/* ============================================================
   NEXUS ARCADE · games/pong/meta.js
   Ficha de Pong Turbo (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'pong',
    name: 'Pong Turbo',
    emoji: '🏓',
    accent: '#22d3ee',
    tagline: 'Contra la máquina · Online 1 contra 1',
    description: 'El Pong de siempre con estética neón: la bola acelera con cada golpe, el contacto decide el ángulo y el Turbo carga remates en llamas. Juega contra la IA (4 niveles) o online contra otra persona creando una sala o entrando con un código.',
    tags: ['Arcade', 'Multijugador'],
    modes: [{ id: 'easy', label: 'Fácil' }, { id: 'normal', label: 'Normal' }, { id: 'hard', label: 'Difícil' }, { id: 'master', label: 'Maestro' }, { id: 'online', label: 'Online' }],
    metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ev = (c) => (c.event && c.event.game === 'pong') ? c.event : null;
    const cpuWin = (c, modes) => { const e = ev(c); return !!e && e.won && !e.extra.online && modes.includes(e.mode); };
    return [
        { id: 'pg_first', game: 'pong', name: 'Primer saque', desc: 'Gana una partida a la máquina.', icon: '🏓', rarity: 'common',
            test: (c) => cpuWin(c, ['easy', 'normal', 'hard', 'master']) },
        { id: 'pg_normal', game: 'pong', name: 'Buen pulso', desc: 'Gana a la máquina en Normal o superior.', icon: '⚔️', rarity: 'common',
            test: (c) => cpuWin(c, ['normal', 'hard', 'master']) },
        { id: 'pg_hard', game: 'pong', name: 'Raqueta de fuego', desc: 'Gana a la máquina en Difícil.', icon: '🔥', rarity: 'rare',
            test: (c) => cpuWin(c, ['hard', 'master']) },
        { id: 'pg_master', game: 'pong', name: 'Más rápido que la máquina', desc: 'Gana a la máquina en Maestro.', icon: '💀', rarity: 'legendary',
            test: (c) => cpuWin(c, ['master']) },
        { id: 'pg_shutout', game: 'pong', name: 'Blanqueo', desc: 'Gana 7–0 en Normal o superior (u online).', icon: '🧊', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.won && e.mode !== 'easy' && !e.extra.forfeit && e.extra.opp === 0 && e.extra.my >= 7; } },
        { id: 'pg_rally15', game: 'pong', name: 'Peloteo', desc: 'Mantén un peloteo de 15 golpes.', icon: '🔁', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.maxRally >= 15; } },
        { id: 'pg_rally30', game: 'pong', name: 'Muro humano', desc: 'Mantén un peloteo de 30 golpes.', icon: '🧱', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.extra.maxRally >= 30; } },
        { id: 'pg_turbo', game: 'pong', name: 'Remate turbo', desc: 'Gana un punto con un remate ⚡ Turbo.', icon: '⚡', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.turboGoals >= 1; } },
        { id: 'pg_speed', game: 'pong', name: 'Velocidad luz', desc: 'Haz que la bola supere ×3 su velocidad inicial.', icon: '☄️', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.speed >= 3; } },
        { id: 'pg_comeback', game: 'pong', name: 'Remontada', desc: 'Gana tras ir perdiendo por 4 puntos.', icon: '🔄', rarity: 'epic',
            test: (c) => { const e = ev(c); return !!e && e.won && !e.extra.forfeit && e.extra.comeback >= 4; } },
        { id: 'pg_online', game: 'pong', name: 'Conectado', desc: 'Juega una partida online.', icon: '🌐', rarity: 'common',
            test: (c) => { const e = ev(c); return !!e && e.extra.online; } },
        { id: 'pg_online_win', game: 'pong', name: 'Rey de la red', desc: 'Gana una partida online jugada hasta el final.', icon: '👑', rarity: 'rare',
            test: (c) => { const e = ev(c); return !!e && e.extra.online && e.won && !e.extra.forfeit; } },
        { id: 'pg_online10', game: 'pong', name: 'Leyenda online', desc: 'Gana 10 partidas online.', icon: '🏆', rarity: 'epic',
            ...A.counter((c) => ((c.stats('pong').byMode || {}).online || {}).wins || 0, 10) }
    ];
}
