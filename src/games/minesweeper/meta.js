/* ============================================================
   NEXUS ARCADE · games/minesweeper/meta.js
   Ficha de Buscaminas Quantum (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'minesweeper',
    name: 'Buscaminas Quantum',
    emoji: '💣',
    accent: '#6c5ce7',
    tagline: 'Poderes · Combos · Desafíos',
    description: 'El clásico buscaminas reinventado con poderes especiales, combos explosivos y mecánicas únicas. ¿Podrás dominar el campo cuántico?',
    tags: ['Puzzle', 'Estrategia'],
    modes: [{ id: 'easy', label: 'Recluta' }, { id: 'medium', label: 'Soldado' }, { id: 'hard', label: 'Veterano' }, { id: 'nightmare', label: 'Pesadilla' }],
    metrics: [{ id: 'score', label: 'Puntuación' }, { id: 'time', label: 'Tiempo' }, { id: 'wins', label: 'Victorias' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const ms = (c) => c.stats('minesweeper');
    const win = (c, fn) => !!c.event && c.event.game === 'minesweeper' && c.event.won && (!fn || fn(c.event));
    return [
        { id: 'ms_easy', game: 'minesweeper', name: 'Recluta graduado', desc: 'Gana en dificultad Recluta.', icon: '🌱', rarity: 'common',
            test: (c) => (ms(c).byMode.easy || {}).wins > 0 },
        { id: 'ms_medium', game: 'minesweeper', name: 'Soldado de élite', desc: 'Gana en dificultad Soldado.', icon: '⚔️', rarity: 'common',
            test: (c) => (ms(c).byMode.medium || {}).wins > 0 },
        { id: 'ms_hard', game: 'minesweeper', name: 'Veterano de guerra', desc: 'Gana en dificultad Veterano.', icon: '🔥', rarity: 'rare',
            test: (c) => (ms(c).byMode.hard || {}).wins > 0 },
        { id: 'ms_nightmare', game: 'minesweeper', name: 'Sobreviviente', desc: 'Gana en dificultad Pesadilla.', icon: '💀', rarity: 'legendary',
            test: (c) => (ms(c).byMode.nightmare || {}).wins > 0 },
        { id: 'ms_speed', game: 'minesweeper', name: 'Rayo', desc: 'Gana en Recluta en menos de 30 segundos.', icon: '⚡', rarity: 'rare',
            test: (c) => win(c, e => e.mode === 'easy' && e.time < 30) },
        { id: 'ms_combo10', game: 'minesweeper', name: 'Combo ×10', desc: 'Consigue un combo de 10.', icon: '🔥', rarity: 'common',
            test: (c) => !!c.event && c.event.game === 'minesweeper' && c.event.extra.maxCombo >= 10 },
        { id: 'ms_combo20', game: 'minesweeper', name: 'Cuántico', desc: 'Consigue un combo de 20.', icon: '🌌', rarity: 'epic',
            test: (c) => !!c.event && c.event.game === 'minesweeper' && c.event.extra.maxCombo >= 20 },
        { id: 'ms_pure', game: 'minesweeper', name: 'Purista', desc: 'Gana en Soldado o superior sin usar poderes.', icon: '🧘', rarity: 'epic',
            test: (c) => win(c, e => e.mode !== 'easy' && e.extra.powersUsed === 0) },
        { id: 'ms_score5k', game: 'minesweeper', name: 'Cazarrécords', desc: 'Gana una partida con 5.000 puntos o más.', icon: '💎', rarity: 'rare',
            test: (c) => win(c, e => e.score >= 5000) },
        { id: 'ms_wins10', game: 'minesweeper', name: 'Desactivador', desc: 'Gana 10 partidas de Buscaminas.', icon: '💣', rarity: 'rare',
            ...A.counter((c) => ms(c).wins, 10) },
        { id: 'ms_streak5', game: 'minesweeper', name: 'Sin fallos', desc: 'Encadena 5 victorias seguidas.', icon: '🎯', rarity: 'epic',
            ...A.counter((c) => ms(c).bestStreak, 5) }
    ];
}
