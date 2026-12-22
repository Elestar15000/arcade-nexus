/* ============================================================
   NEXUS ARCADE · games/wordle/meta.js
   Ficha de Wordle ES (siempre cargada): datos para el catálogo, las
   páginas, los logros y el servidor. El código del juego
   (game.js) se descarga al abrirlo.
   ============================================================ */
export const meta = {
    id: 'wordle',
    name: 'Wordle ES',
    emoji: '🔤',
    accent: '#00b894',
    tagline: 'Palabra de 5 letras · Diaria · Frase del día',
    description: 'El clásico juego de palabras en español: 6 intentos para descubrir la palabra oculta. Palabras aleatorias, reto diario y la Frase del día: descubre una frase oculta letra a letra con tus intentos.',
    tags: ['Palabras', 'Puzzle'],
    modes: [{ id: 'random', label: 'Aleatoria' }, { id: 'daily', label: 'Diaria' }, { id: 'phrase', label: 'Frase del día' }],
    metrics: [{ id: 'score', label: 'Puntuación' }, { id: 'time', label: 'Tiempo' }, { id: 'wins', label: 'Victorias' }]
};

/** Logros del juego. A: el servicio de logros (A.counter…). */
export function achievements(A) {
    const MAX_TRIES = 6;
    const wd = (c) => c.stats('wordle');
    const won = (c, fn) => !!c.event && c.event.game === 'wordle' && c.event.won && (!fn || fn(c.event));
    return [
        { id: 'wd_win_1', game: 'wordle', name: 'Primera palabra', desc: 'Acierta tu primera palabra.', icon: '🔤', rarity: 'common',
            ...A.counter((c) => wd(c).wins, 1) },
        { id: 'wd_win_10', game: 'wordle', name: 'Lingüista', desc: 'Acierta 10 palabras.', icon: '📖', rarity: 'rare',
            ...A.counter((c) => wd(c).wins, 10) },
        { id: 'wd_win_50', game: 'wordle', name: 'Académico de la lengua', desc: 'Acierta 50 palabras.', icon: '🎓', rarity: 'epic',
            ...A.counter((c) => wd(c).wins, 50) },
        { id: 'wd_last', game: 'wordle', name: 'Por los pelos', desc: 'Acierta en el último intento.', icon: '😅', rarity: 'common',
            test: (c) => won(c, e => e.extra.attempts === MAX_TRIES) },
        { id: 'wd_fast3', game: 'wordle', name: 'Intuición', desc: 'Acierta en 3 intentos o menos.', icon: '🧠', rarity: 'rare',
            test: (c) => won(c, e => e.extra.attempts <= 3) },
        { id: 'wd_first_try', game: 'wordle', name: 'Vidente', desc: 'Acierta a la primera.', icon: '🔮', rarity: 'legendary',
            test: (c) => won(c, e => e.extra.attempts === 1) },
        { id: 'wd_speed', game: 'wordle', name: 'Relámpago', desc: 'Acierta en menos de 60 segundos.', icon: '⚡', rarity: 'rare',
            test: (c) => won(c, e => e.time < 60) },
        { id: 'wd_hard', game: 'wordle', name: 'Sin red', desc: 'Gana una partida en modo difícil.', icon: '🔥', rarity: 'rare',
            test: (c) => won(c, e => e.extra.hard) },
        { id: 'wd_enye', game: 'wordle', name: '¡Viva la Ñ!', desc: 'Acierta una palabra que contenga Ñ.', icon: '🇪🇸', rarity: 'rare',
            test: (c) => won(c, e => e.extra.target.includes('ñ')) },
        { id: 'wd_streak5', game: 'wordle', name: 'En racha', desc: 'Encadena 5 victorias seguidas.', icon: '🔥', rarity: 'epic',
            ...A.counter((c) => wd(c).bestStreak, 5) },
        { id: 'wd_daily', game: 'wordle', name: 'Al día', desc: 'Gana el reto diario.', icon: '📅', rarity: 'common',
            test: (c) => won(c, e => e.extra.daily) },
        { id: 'wd_daily7', game: 'wordle', name: 'Hábito diario', desc: 'Gana 7 retos diarios seguidos.', icon: '🗓️', rarity: 'legendary',
            ...A.counter((c) => (wd(c).extra.dailyBest || 0), 7) },
        { id: 'wd_phrase', game: 'wordle', name: 'Refranero', desc: 'Descubre una Frase del día.', icon: '🧩', rarity: 'common',
            test: (c) => won(c, e => e.extra.phrase) },
        { id: 'wd_phrase_sharp', game: 'wordle', name: 'Sabiduría popular', desc: 'Descubre la Frase del día en 3 intentos o menos.', icon: '🦉', rarity: 'epic',
            test: (c) => won(c, e => e.extra.phrase && e.extra.used <= 3) },
        { id: 'wd_phrase7', game: 'wordle', name: 'Libro de refranes', desc: 'Descubre 7 Frases del día.', icon: '📜', rarity: 'rare',
            ...A.counter((c) => (wd(c).extra.phraseWins || 0), 7) }
    ];
}
