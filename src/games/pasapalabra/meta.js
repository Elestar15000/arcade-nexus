/* ============================================================
   NEXUS ARCADE · games/pasapalabra/meta.js
   Ficha de Pasapalabra (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'pasapalabra',
    name: 'Pasapalabra',
    emoji: '🎡',
    accent: '#f59e0b',
    tagline: 'Rosco diario · 4 dificultades · tu marca',
    description: 'El rosco de 25 letras a tu ritmo: acierta, falla o pasa palabra y, al terminar, mira tu marca de tiempo. Un rosco diario igual para todos y roscos aleatorios en dificultad básica, media, difícil y profesional.',
    tags: ['Palabras', 'Puzzle'],
    modes: [{ id: 'daily', label: 'Diaria' }, { id: 'basic', label: 'Básico' }, { id: 'medium', label: 'Medio' }, { id: 'hard', label: 'Difícil' }, { id: 'pro', label: 'Profesional' }],
    metrics: [{ id: 'score', label: 'Puntuación' }, { id: 'time', label: 'Mejor marca' }, { id: 'wins', label: 'Victorias' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const pp = (c) => c.stats('pasapalabra');
    const ev = (c, fn) => !!c.event && c.event.game === 'pasapalabra' && (!fn || fn(c.event));
    return [
        { id: 'pp_win_1', game: 'pasapalabra', name: 'Primer rosco', desc: 'Supera tu primer rosco.', icon: '🎡', rarity: 'common',
            ...A.counter((c) => pp(c).wins, 1) },
        { id: 'pp_win_10', game: 'pasapalabra', name: 'Concursante', desc: 'Supera 10 roscos.', icon: '🎤', rarity: 'rare',
            ...A.counter((c) => pp(c).wins, 10) },
        { id: 'pp_win_40', game: 'pasapalabra', name: 'Veterano del plató', desc: 'Supera 40 roscos.', icon: '📺', rarity: 'epic',
            ...A.counter((c) => pp(c).wins, 40) },
        { id: 'pp_perfect', game: 'pasapalabra', name: 'Rosco perfecto', desc: 'Acierta las 25 letras.', icon: '🏆', rarity: 'legendary',
            test: (c) => ev(c, e => e.extra.perfect) },
        { id: 'pp_nofail', game: 'pasapalabra', name: 'Pulso firme', desc: 'Supera un rosco sin ningún fallo.', icon: '🎯', rarity: 'epic',
            test: (c) => ev(c, e => e.won && e.extra.fails === 0) },
        { id: 'pp_fast', game: 'pasapalabra', name: 'Contrarreloj', desc: 'Supera un rosco con una marca de menos de 3 minutos.', icon: '⚡', rarity: 'rare',
            test: (c) => ev(c, e => e.won && e.time < 180) },
        { id: 'pp_pro', game: 'pasapalabra', name: 'Profesional', desc: 'Supera un rosco en dificultad Profesional.', icon: '💀', rarity: 'epic',
            test: (c) => ev(c, e => e.won && e.extra.difficulty === 'pro') },
        { id: 'pp_nohint', game: 'pasapalabra', name: 'Sin pistas', desc: 'Supera un rosco Básico sin usar pistas.', icon: '🧠', rarity: 'common',
            test: (c) => ev(c, e => e.won && e.extra.difficulty === 'basic' && e.extra.hints === 0) },
        { id: 'pp_daily', game: 'pasapalabra', name: 'Rosco del día', desc: 'Supera el rosco diario.', icon: '📅', rarity: 'common',
            test: (c) => ev(c, e => e.won && e.extra.daily) },
        { id: 'pp_daily7', game: 'pasapalabra', name: 'Fiel a la cita', desc: 'Supera 7 roscos diarios seguidos.', icon: '🗓️', rarity: 'legendary',
            ...A.counter((c) => (pp(c).extra.dailyBest || 0), 7) },
        { id: 'pp_letters', game: 'pasapalabra', name: 'Letraherido', desc: 'Acierta 250 letras en total.', icon: '🔤', rarity: 'rare',
            ...A.counter((c) => (pp(c).extra.totalOk || 0), 250) }
    ];
}
