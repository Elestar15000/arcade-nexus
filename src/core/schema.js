/* ============================================================
   NEXUS ARCADE · core/schema.js
   Forma de los datos guardados + normalización + migración.

   Claves en localStorage (prefijo nexus:v2:):
     session          → { token, id, name }   (sesión persistente)
     cache:<userId>   → { user, data, serverAt, dirty }  copia local de los datos del usuario
     lastUser         → último nombre de usuario (para rellenar el login)
     run:<userId>:<g> → partida en curso de un juego (se restaura al recargar)
     ui               → preferencias de interfaz globales (sidebar…)
   ============================================================ */
import { Nexus } from './namespace.js';
(function () {
    'use strict';

    const SCHEMA_VERSION = 2;

    /** Ajustes por defecto (por usuario). Claves planas con punto. */
    const DEFAULT_SETTINGS = {
        'sound': true,
        'volume': 0.6,
        'minesweeper.longPressFlag': true,
        'wordle.hardMode': false,
        'wordle.colorblind': false,
        'tetris.ghost': true,
        'snake.grid': true,
        'snake.dpad': false,           // cruceta táctil (si no, solo deslizar)
        'pacman.dpad': false,
        'pong.shake': true,
        'pong.target': '11',
        'brisca.showScore': false,
        'mentiroso.variant': 'same',   // same | next | up
        'solitaire.autoFound': true,
        'pasapalabra.contest': false,  // cuenta atrás tipo concurso
        'sudoku.checkAtEnd': false,    // sudoku clásico: sin comprobación al momento   // subir solas las cartas seguras
        'poker.blinds': 'fast',        // fast (cada 6 manos) | slow (cada 12) | fixed
        'poker.autoMuck': true,        // tirar sin enseñar la mano que no puede ganar
        'guinote.partnerCante': false, // Guiñote: también puede cantar el compañero de quien gana la baza           // puntos para ganar (7, 11 o 21; con 2 de ventaja)            // sacudida de pantalla en golpes y puntos
        'pong.publicRooms': true,      // las salas nuevas aparecen en el buscador
        'online.publicRooms': true,    // ídem para Ajedrez y Hundir la flota
        'chess.showLegal': true,       // marcar las jugadas legales
        'billiards.guide': true,       // billar: guía larga (salida de la bola objetivo y de la blanca)
        'volleyball.points': '11',     // vóley playa: puntos para ganar (7, 11 o 15)
        'volleyball.scene': 'auto',    // vóley playa: ambiente ('auto' según la hora, 'day', 'sunset' o 'night')
        'volleyball.guide': true,      // vóley playa: aro en la arena donde va a caer la bola
        'foosball.goals': '5',         // futbolín: goles para ganar (3, 5 o 7)
        'checkers.showLegal': true,    // damas: marcar los destinos legales
        'checkers.numbers': false,     // damas: números de casilla (1–32)
        'bowling.guide': 'short',      // bolos: guía del recorrido de la bola ('short' hasta el aceite, 'full' o 'off')
        'chapas.team': 'rayo',         // fútbol chapas: tu equipo
        'chapas.goals': '3',           // fútbol chapas: goles para ganar (2, 3 o 5)
        'chapas.guide': true,          // fútbol chapas: guía hasta el primer choque y salida del balón
        'pingpong.games': '1',         // ping pong: al mejor de 1, 3 o 5 juegos
        'pingpong.points': '11',       // ping pong: puntos por juego (11 o 21)
        'parchis.autoMove': true,      // parchís: si sólo hay un movimiento posible, se hace solo
        'parchis.fast': false,         // parchís: bots y animaciones más rápidos
        'beta.unlocked': [],           // modos BETA desbloqueados con código (ids de Nexus.services.settings.BETA)
        'chess.betaDanger': false,     // BETA: punto rojo si el rival puede capturarte en esa casilla
        'chess.trainHint': '3',        // Entrenamiento: recomendación de jugada ('off', '3', '5' u '8' jugadas futuras)
    };

    const gameStats = () => ({
        played: 0, wins: 0, losses: 0,
        bestScore: 0, bestTime: null,
        totalScore: 0, totalTime: 0,
        streak: 0, bestStreak: 0,
        byMode: {},   // { [modo]: { played, wins, bestScore, bestTime } }
        extra: {}     // datos propios de cada juego (p. ej. distribución del Wordle)
    });

    const modeStats = () => ({ played: 0, wins: 0, bestScore: 0, bestTime: null, streak: 0, bestStreak: 0 });

    const userData = () => ({
        v: SCHEMA_VERSION,
        xp: { level: 1, xp: 0, total: 0 },
        stats: {},          // { [juego]: gameStats() }
        history: [],        // últimas partidas (más reciente primero)
        achievements: {},   // { [idLogro]: timestamp }
        settings: {},       // sólo se guardan los valores cambiados
        meta: { playTime: 0, daysPlayed: 0, dayStreak: 0, bestDayStreak: 0, lastDay: null, updatedAt: 0 },
        saves: {},          // partidas en curso por juego (p. ej. Wordle)
        rewards: rewardsData()   // Rombos, misiones, temporada, cosméticos, escaparate (services/rewards.js)
    });

    /** Datos del sistema de recompensas. */
    const rewardsData = () => ({
        rombos: 0, earned: 0, spent: 0,             // saldo, total ganado y total gastado (saldo = ganado − gastado)
        day: { key: '', earned: 0 },                // tope diario de Rombos
        log: [],                                    // últimos movimientos [{ at, n, why }]
        missions: { day: '', list: [], rerolled: false, rerolls: 0, week: '', weekly: null, completed: 0, unclaimed: [],   // misiones hechas sin reclamar de días/semanas pasados
            streak: { count: 0, best: 0, last: '', freezeWeek: '' } },
        season: { id: 0, played: 0 },
        roulette: null,                // Ruleta de títulos antigua: { at, id } (ahora es roulettes['titulos-2026-12'])
        roulettes: {},                 // giros de las ruletas de la Tienda: { id: { n, got, at } } (los apunta el servidor)
        news: [],                      // novedades ya vistas (pop-up)
        cosmetics: { owned: [], equipped: {}, via: {} },   // via[id] = 'shop' si se compró (el servidor exige el pago)
        shop: { week: '', bought: [] },
        showcase: [], tracked: '',
        mastery: {}, ranks: [], community: [],      // community: etapas de la meta reclamadas «temporada:etapa»
        achCount: {},                  // logros del panel «N partidas que cumplan…»: cuántas lleva cada uno
        today: { key: '', played: 0, games: [], records: [] },
        nights: [], zeroes: 0, losing: 0, lostBefore: 0, weekendBoth: false, lastSat: '',
        events: {},
        pet: petData()                              // Nexito, la mascota de racha (services/pet.js)
    });

    /** Nexito: racha (cuenta con sólo entrar), hitos y ajustes. */
    const petData = () => ({
        name: 'Nexito', born: '', caredDays: 0,
        streak: { count: 0, best: 0, last: '', milestones: [] },
        stats: { pokes: 0, nightVisits: 0 },
        hidden: false, noAlerts: false, migrated: false
    });
    // Lo que tenía Nexito antes (estados, necesidades, comida, escudos, rescate y vacaciones): se borra al cargar
    const PET_OLD = ['needs', 'tick', 'lastPlay', 'lastGame', 'sessionStart', 'tiredAt', 'restedUntil', 'happyUntil', 'wokeUntil', 'today', 'food', 'vacation', 'stageSeen'];
    const STREAK_OLD = ['shields', 'shieldWeek', 'shieldLog', 'danger', 'rescueUsed'];

    /** Las dos rachas diarias anteriores (días seguidos y misiones) pasan a la de Nexito, quedándose con la mejor. */
    function migratePet(d) {
        const p = d.rewards.pet, m = d.meta, ms = d.rewards.missions.streak || {};
        const U = Nexus.util, today = U.dayKey(), yesterday = U.dayKey(Nexus.clock.now() - 864e5);
        p.migrated = true;
        p.born = m.lastDay || today;
        p.caredDays = Math.max(0, m.daysPlayed | 0);
        p.streak.best = Math.max(m.bestDayStreak | 0, ms.best | 0);
        if (m.lastDay === today || m.lastDay === yesterday) { p.streak.count = m.dayStreak | 0; p.streak.last = p.streak.count ? m.lastDay : ''; }
        p.streak.best = Math.max(p.streak.best, p.streak.count);
        // Los premios de 3, 7 y 30 días ya cobrados con la racha de misiones no se pagan dos veces
        p.streak.milestones = [3, 7, 30].filter(n => (ms.best | 0) >= n);
    }

    /** Rellena campos que falten y corrige tipos. Seguro de llamar siempre. */
    function normalize(raw) {
        const d = (raw && typeof raw === 'object') ? raw : {};
        const hadPet = !!(d.rewards && d.rewards.pet && d.rewards.pet.migrated);
        const hadSpent = !!(d.rewards && typeof d.rewards.spent === 'number');
        const isNew = !d.meta;
        Nexus.util.fillDefaults(d, userData());
        d.v = SCHEMA_VERSION;
        if (!Array.isArray(d.history)) d.history = [];
        if (d.history.length > 100) d.history.length = 100;
        for (const id of Object.keys(d.stats)) Nexus.util.fillDefaults(d.stats[id], gameStats());
        d.xp.level = Math.max(1, d.xp.level | 0);
        d.xp.xp = Math.max(0, d.xp.xp | 0);
        d.xp.total = Math.max(0, d.xp.total | 0);
        // Curva de nivel: el nivel siempre se deduce de la XP total (así las cuentas antiguas se migran solas)
        if (Nexus.services && Nexus.services.progress && Nexus.services.progress.rebuildLevel) Nexus.services.progress.rebuildLevel(d);
        const r = d.rewards;
        for (const k of ['log', 'showcase', 'ranks', 'community', 'nights']) if (!Array.isArray(r[k])) r[k] = [];
        if (!Array.isArray(r.cosmetics.owned)) r.cosmetics.owned = [];
        if (!Array.isArray(r.missions.list)) r.missions.list = [];
        if (!Array.isArray(r.missions.unclaimed)) r.missions.unclaimed = [];
        if (!r.achCount || typeof r.achCount !== 'object') r.achCount = {};
        r.rombos = Math.max(0, r.rombos | 0);
        r.earned = Math.max(r.rombos, r.earned | 0);
        if (!hadSpent) r.spent = Math.max(0, r.earned - r.rombos);   // cuentas anteriores: lo gastado se deduce
        if (!r.cosmetics.via || typeof r.cosmetics.via !== 'object') r.cosmetics.via = {};
        const p = r.pet;
        if (!hadPet) { if (isNew) { p.migrated = true; p.born = Nexus.util.dayKey(); } else migratePet(d); }
        for (const k of PET_OLD) delete p[k];
        for (const k of STREAK_OLD) delete p.streak[k];
        for (const k of ['fed', 'nightFeeds', 'wakes']) delete p.stats[k];
        if (!Array.isArray(p.streak.milestones)) p.streak.milestones = [];
        return d;
    }

    Nexus.schema = {
        VERSION: SCHEMA_VERSION,
        DEFAULT_SETTINGS,
        gameStats, modeStats, userData, rewardsData, petData, normalize
    };
})();
