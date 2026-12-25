// Pruebas unitarias del dominio (packages/domain): reglas puras, sin servidor ni navegador.
//   node tests/domain_test.mjs
import { player, progress, missions, economy, achievements, achrules, leaderboard, util, results, catalog, documents, DomainError } from '../packages/domain/index.mjs';

let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const throws = (fn, code) => { try { fn(); return false; } catch (e) { return e instanceof DomainError && (!code || e.code === code); } };
const T0 = Date.parse('2026-12-02T10:00:00');   // miércoles

// ── Player ──
ok(!player.nameProblem('Ana_01') && player.nameProblem('a b') && player.nameProblem('ADMIN') === 'Ese nombre está reservado.', 'nombres: válidos, con espacios y reservados');
ok(throws(() => player.validateName('xx'), 'bad_name') && throws(() => player.validatePassword('123'), 'bad_password') && !throws(() => player.validatePassword('secreta1')), 'validación lanza DomainError con código');
ok(player.cleanColor('#ABCDEF') === '#abcdef' && player.cleanColor('rojo') === player.DEFAULT_COLOR, 'color de perfil');
{
    let i = 0; const bytes = (n) => Array.from({ length: n }, () => i++);
    const c = player.recoveryCode(16, bytes);
    ok(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/.test(c) && !/[01OI]/.test(c), 'código de recuperación: 4 grupos sin 0/O/1/I ' + c);
    ok(player.normCode(' abcd-efgh jkl ') === 'ABCDEFGHJKL', 'el código se compara sin guiones, espacios ni minúsculas');
}
ok(player.activeSuspension({ until: T0 + 1 }, T0) && !player.activeSuspension({ until: T0 - 1 }, T0) && player.activeSuspension({ until: null }, T0), 'suspensión temporal caduca; la indefinida no');
ok(JSON.stringify(player.publicMaintenance({ on: 1, message: 'x', since: 5, by: 'Jefe' })) === '{"on":true,"message":"x","since":5}', 'mantenimiento: el jugador no ve quién lo activó');

// ── Progress: XP y niveles ──
ok(progress.xpForLevel(1) === 100 && progress.xpForLevel(2) === 112 && progress.xpForLevel(80) === 1500, 'curva de XP: 100, +12 % por nivel, tope 1.500');
{
    const x = { level: 1, xp: 0, total: 0 };
    const r = progress.addXp(x, 250);
    ok(r.levelsGained === 2 && x.level === 3 && x.xp === 38 && x.total === 250, 'sumar 250 XP desde el nivel 1 → nivel 3 con 38 XP');
    ok(JSON.stringify(progress.levelFromTotal(250)) === JSON.stringify({ level: 3, xp: 38 }), 'nivel recalculado desde la XP total');
    ok(progress.addXp(x, -5).levelsGained === 0 && x.total === 250, 'XP negativa no cuenta');
}
ok(progress.rankFor(1).name === 'Novato' && progress.rankFor(17).name === 'Experto' && progress.rankFor(99).name === 'Leyenda', 'rangos por nivel');
ok(progress.baseXp({ score: 1234 }) === 123 && progress.baseXp({ score: 1234, xp: 40 }) === 40, 'XP base: la del juego o puntuación / 10');
{
    const gs = progress.newGameStats(), ms = progress.newModeStats();
    let r = progress.applyGame(gs, ms, { won: true, score: 50, time: 90 });
    ok(!r.score && !r.time && gs.wins === 1 && gs.bestTime === 90, 'primera victoria: sin récord (no había marca)');
    r = progress.applyGame(gs, ms, { won: true, score: 80, time: 60 });
    ok(r.score && r.time && gs.streak === 2 && gs.bestStreak === 2 && ms.bestScore === 80, 'segunda victoria mejor: récord de puntos y de tiempo, racha 2');
    r = progress.applyGame(gs, ms, { won: false, score: 10, time: 30 });
    ok(gs.losses === 1 && gs.streak === 0 && gs.bestStreak === 2 && gs.played === 3 && gs.totalScore === 140, 'derrota: corta la racha, suma partidas y puntos');
    r = progress.applyGame(gs, ms, { endless: true, score: 500, time: 10 });
    ok(r.score && gs.streak === 0 && gs.wins === 2 && gs.losses === 1, 'juego infinito: ni gana ni pierde, sí bate récord');
    ok(progress.totals({ a: gs }).played === 4, 'totales');
}
{
    const meta = { playTime: 0, daysPlayed: 0, dayStreak: 0, bestDayStreak: 0, lastDay: null };
    progress.applyDay(meta, '2026-12-01', 30); progress.applyDay(meta, '2026-12-01', 30); progress.applyDay(meta, '2026-12-02', 10);
    ok(meta.dayStreak === 2 && meta.daysPlayed === 2 && meta.playTime === 70, 'racha de días: dos días seguidos');
    progress.applyDay(meta, '2026-12-05', 0);
    ok(meta.dayStreak === 1 && meta.bestDayStreak === 2, 'racha de días: un hueco la reinicia');
    const h = []; for (let i = 0; i < 105; i++) progress.pushHistory(h, { i });
    ok(h.length === progress.HISTORY_MAX && h[0].i === 104, 'historial: lo último primero, máximo 100');
}

// ── Misiones ──
{
    const cols = [{ id: 'cartas', name: 'Cartas' }, { id: 'clasicos', name: 'Clásicos' }];
    const colOf = (g) => (g === 'poker' ? 'cartas' : 'clasicos');
    const Tp = missions.templates(cols, colOf);
    const a = missions.dailyMissions('2026-12-02', Tp), b = missions.dailyMissions('2026-12-02', Tp), c = missions.dailyMissions('2026-12-03', Tp);
    ok(a.map((m) => m.tier).join() === 'easy,medium,hard' && JSON.stringify(a) === JSON.stringify(b), 'misiones del día: fácil/media/difícil, iguales para todos ese día');
    ok(missions.weeklyMission('2026-11-30', Tp).tier === 'weekly', 'misión semanal');
    const m = missions.makeMission(Tp.find((t) => t.id === 'h_streak3'));
    missions.progressMission(m, { won: true }, Tp); missions.progressMission(m, { won: true }, Tp); missions.progressMission(m, { won: false }, Tp);
    ok(m.prog === 0 && !m.done, '«3 seguidas»: una derrota la reinicia');
    const d = missions.makeMission(Tp.find((t) => t.id === 'm_distinct3'));
    for (const g of ['snake', 'snake', 'poker', 'tetris']) missions.progressMission(d, { game: g }, Tp);
    ok(d.done && d.prog === 3, '«3 juegos distintos»: no cuenta repetir');
    const col = missions.makeMission(Tp.find((t) => t.id === 'e_col_cartas'));
    missions.progressMission(col, { game: 'snake' }, Tp); missions.progressMission(col, { game: 'poker' }, Tp);
    ok(col.prog === 1, 'misión de colección: sólo cuentan sus juegos');
    const list = missions.dailyMissions('2026-12-02', Tp);
    const r = missions.rerollMission('2026-12-02', 0, list, Tp);
    ok(r && r.tier === 'easy' && !list.some((x) => x.id === r.id), 'cambiar una misión: otra del mismo nivel que no esté ya');
    const st = { count: 4, best: 4, last: '2026-12-01', freezeWeek: '' };
    list.forEach((x) => { x.done = true; });
    ok(missions.streakAfterAllDone(st, list, '2026-12-02', '2026-11-30') === 5 && st.best === 5, 'racha de misiones: +1 al completar las 3');
    missions.streakOnNewDay(st, '2026-12-04', '2026-11-30');
    ok(st.count === 5 && st.freezeWeek === '2026-11-30', 'la racha perdona un día por semana');
    missions.streakOnNewDay(st, '2026-12-07', '2026-12-07');
    ok(st.count === 0, 'dos días sin jugar la cortan');
    const s1 = missions.seasonOf(Date.parse('2026-11-02T12:00:00')), s2 = missions.seasonOf(Date.parse('2026-12-14T12:00:00'));
    ok(s1.id === 1 && s1.start === '2026-11-02' && s2.id === 2 && s2.start === '2026-12-14', 'temporadas de 6 semanas desde el 2 de noviembre');
}

// ── Economía: Rombos, tienda y ruletas ──
ok(economy.earnAmount(100, { at: T0, earnedToday: 0 }) === 100 && economy.earnAmount(100, { at: T0, earnedToday: 2950 }) === 50, 'tope diario de Rombos');
ok(economy.earnAmount(100, { double: true, at: Date.parse('2026-12-05T10:00:00') }) === 200 && economy.earnAmount(100, { double: true, at: T0 }) === 100, 'fin de semana ×2 (sólo lo que lo pide)');
ok(economy.forSale({ price: 250 }) && !economy.forSale({ price: 250, exclusive: true }) && !economy.forSale({ price: 0 }) && !economy.forSale({ price: 9, shop: false }), 'qué se vende: precio, no exclusivo, no oculto');
{
    const ro = { id: 'ru-1', name: 'Ruleta', items: [{ id: 't-a', weight: 1 }, { id: 't-b', weight: 3 }], cost: 100, spins: 2, startsAt: 0, endsAt: 0 };
    const rw = { earned: 150, spent: 0, rombos: 150, cosmetics: { owned: ['t-a'], equipped: {} } };
    const got = economy.spinRoulette(rw, ro, { now: T0, rand: () => 0.5, exists: () => true });
    ok(got.id === 't-b' && rw.rombos === 50 && rw.spent === 100 && rw.cosmetics.owned.includes('t-b') && rw.roulettes['ru-1'].n === 1, 'ruleta: cobra y da sólo lo que no tienes');
    ok(throws(() => economy.spinRoulette(rw, ro, { now: T0, rand: () => 0, exists: () => true }), 'roulette_complete'), 'ruleta: sin premios pendientes no se gira');
    const ro2 = { ...ro, id: 'ru-2', items: [{ id: 't-c', weight: 1 }] };
    ok(throws(() => economy.spinRoulette(rw, ro2, { now: T0, rand: () => 0, exists: () => true }), 'not_enough_rombos'), 'ruleta: sin Rombos suficientes no se gira');
    ok(throws(() => economy.spinRoulette(rw, { ...ro2, cost: 0, endsAt: T0 }, { now: T0, rand: () => 0, exists: () => true }), 'roulette_ended'), 'ruleta terminada');
    let counts = { a: 0, b: 0 };
    for (let i = 0; i < 400; i++) {
        const w = { earned: 0, spent: 0, cosmetics: { owned: [] } };
        counts[economy.spinRoulette(w, { ...ro, cost: 0 }, { now: T0, rand: () => i / 400, exists: () => true }).id === 't-a' ? 'a' : 'b']++;
    }
    ok(counts.a === 100 && counts.b === 300, 'ruleta: el sorteo respeta los pesos (1:3)');
}
{
    const catalog = { info: (id) => ({ 'fr-x': ['frame', 400], 't-gratis': ['title', 0], 'bn-y': ['banner', 300] })[id] || null, retired: { 'fr-old': 120 }, earn: new Set(['t-gratis']), nosale: new Set(), roulette: [], prizes: new Set() };
    const prev = { earned: 1000, spent: 0, rombos: 1000, cosmetics: { owned: ['fr-old'], equipped: {} } };
    const next = { earned: 1000, spent: 400, rombos: 600, cosmetics: { owned: ['fr-x', 'bn-y', 't-gratis'], equipped: { frame: 'fr-x', title: 'bn-y' }, via: { 'fr-x': 'shop', 'bn-y': 'shop' } } };
    const { rewards, notes } = economy.controlRewards(prev, next, { now: T0, catalog });
    ok(rewards.cosmetics.owned.includes('fr-x') && !rewards.cosmetics.owned.includes('bn-y') && rewards.cosmetics.owned.includes('t-gratis'), 'control: lo pagado se queda, lo no pagado se descarta, lo que se gana jugando vale');
    ok(rewards.cosmetics.equipped.frame === 'fr-x' && !rewards.cosmetics.equipped.title && notes.some((n) => /Equipado no válido/.test(n)), 'control: sólo se equipa lo propio y del tipo correcto');
    const big = economy.controlRewards(prev, { ...next, earned: 100000 }, { now: T0, catalog });
    ok(big.rewards.earned === 1000 + 2 * economy.DAILY_ROMBOS + 120 && big.notes.some((n) => /recortados/.test(n)), 'control: Rombos ganados recortados al doble del tope diario + reembolsos');
    ok(big.rewards.audit.length === 1 && big.rewards.audit[0].by === 'control', 'control: las correcciones quedan en el registro');
}
{
    // Paquetes: 5 % de descuento por cosmético; quien ya tiene alguno paga sólo lo que le falta
    const price = { 'fr-a': 400, 'bn-b': 300, 't-c': 200, 'nx-d': 100 };
    const pk = { id: 'pk-uno', items: ['fr-a', 'bn-b', 't-c', 'nx-d'] };
    const q = economy.packQuote(pk, (id) => price[id]);
    ok(economy.packDiscount(4) === 20 && q.total === 1000 && q.price === 800 && q.pay === 800 && q.missing.length === 4, 'paquete de 4: 20 % de descuento (1000 → 800)');
    const q2 = economy.packQuote(pk, (id) => price[id], (id) => id === 'fr-a');
    ok(q2.price === 800 && q2.pay === 480 && q2.missing.length === 3, 'paquete con uno ya comprado: paga sólo lo que falta con el mismo descuento');
    ok(economy.packQuote({ items: ['fr-a', 'bn-b'] }, (id) => price[id]).price === 630 && economy.packDiscount(30) === 50, 'paquete de 2: 10 % · el descuento no pasa del 50 %');
    const catalog = { info: (id) => (price[id] ? [{ fr: 'frame', bn: 'banner', t: 'title', nx: 'pet-hat' }[id.split('-')[0]], price[id]] : null), retired: {}, earn: new Set(), nosale: new Set(), roulette: [], prizes: new Set(), packs: new Map([['pk-uno', pk]]) };
    const prev = { earned: 1000, spent: 0, rombos: 1000, cosmetics: { owned: [], equipped: {} } };
    const buy = (spent, packs, owned = pk.items) => economy.controlRewards(prev, { earned: 1000, spent, rombos: 1000 - spent, packs, cosmetics: { owned, equipped: {}, via: Object.fromEntries(owned.map((id) => [id, 'pack'])) } }, { now: T0, catalog });
    let r = buy(800, [{ id: 'pk-uno', at: T0 }]);
    ok(r.rewards.cosmetics.owned.length === 4 && r.rewards.packs.length === 1 && r.rewards.cosmetics.via['fr-a'] === 'pack' && !r.notes.length, 'control: el paquete pagado con descuento da sus 4 cosméticos');
    r = buy(50, [{ id: 'pk-uno', at: T0 }]);
    ok(!r.rewards.cosmetics.owned.length && !r.rewards.packs.length && r.notes.some((n) => /Paquete sin pagar/.test(n)), 'control: un paquete sin pagar entero no da nada');
    r = buy(700, [{ id: 'pk-uno', at: T0 }]);
    ok(!r.rewards.packs.length && r.rewards.cosmetics.owned.length === 2, 'control: pagando menos que el paquete sólo vale lo que cubre a precio normal');
    r = buy(800, [{ id: 'pk-falso', at: T0 }]);
    ok(r.notes.some((n) => /desconocido/.test(n)) && r.rewards.cosmetics.owned.length === 3, 'control: un paquete que no existe no cuenta (lo pagado vale para cosméticos sueltos)');
    const again = economy.controlRewards({ ...r.rewards, packs: [{ id: 'pk-uno', at: T0 }] }, { ...r.rewards, packs: [{ id: 'pk-uno', at: T0 }] }, { now: T0, catalog });
    ok(again.rewards.packs.length === 1, 'control: un paquete ya comprado no se vuelve a cobrar');
    // Tiempo en la tienda: fuera de plazo no se compra (con un margen para guardados que llegan tarde)
    ok(economy.packOpen({ startsAt: T0 - 1000, endsAt: T0 + 1000 }, T0) && !economy.packOpen({ endsAt: T0 - 1 }, T0) && !economy.packOpen({ startsAt: T0 + 1 }, T0) && economy.packOpen({}, T0), 'paquetes: packOpen mira inicio y fin (0 = sin límite)');
    ok(economy.packOpen({ endsAt: T0 - 60000 }, T0, { late: economy.PACK_LATE }) && !economy.packOpen({ endsAt: T0 - economy.PACK_LATE - 1 }, T0, { late: economy.PACK_LATE }), 'paquetes: margen de 30 min tras agotarse');
    const ended = { ...catalog, packs: new Map([['pk-uno', { ...pk, endsAt: T0 - 3600000 }]]) };
    r = economy.controlRewards(prev, { earned: 1000, spent: 800, rombos: 200, packs: [{ id: 'pk-uno', at: T0 }], cosmetics: { owned: pk.items, equipped: {}, via: Object.fromEntries(pk.items.map((id) => [id, 'pack'])) } }, { now: T0, catalog: ended });
    ok(!r.rewards.packs.length && r.notes.some((n) => /fuera de la tienda/.test(n)), 'control: un paquete agotado hace una hora no se da');
    // Revelar un paquete nuevo: +25 Rombos una vez, fuera del tope diario; sólo paquetes que existen y están en la tienda
    const two = { ...catalog, packs: new Map([['pk-uno', pk], ['pk-dos', { id: 'pk-dos', items: ['fr-a', 'bn-b'] }], ['pk-viejo', { id: 'pk-viejo', items: ['fr-a', 'bn-b'], endsAt: T0 - 86400000 }]]) };
    const capped = { earned: 9000, spent: 0, rombos: 9000, srv: { day: util.utcDay(T0), earned: 2 * economy.DAILY_ROMBOS }, cosmetics: { owned: [], equipped: {} } };
    r = economy.controlRewards(capped, { earned: 9050, spent: 0, rombos: 9050, packsSeen: ['pk-uno', 'pk-dos'], cosmetics: { owned: [], equipped: {} } }, { now: T0, catalog: two });
    ok(r.rewards.earned === 9050 && r.rewards.packsSeen.length === 2 && !r.notes.length, 'revelar: 2 paquetes nuevos = +50 Rombos aunque el día ya esté al tope');
    r = economy.controlRewards(r.rewards, { ...r.rewards, earned: 9100, rombos: 9100 }, { now: T0, catalog: two });
    ok(r.rewards.earned === 9050 && r.notes.some((n) => /recortados/.test(n)), 'revelar: un paquete ya revelado no vuelve a dar Rombos');
    r = economy.controlRewards(capped, { earned: 9075, spent: 0, rombos: 9075, packsSeen: ['pk-viejo', 'pk-falso', 'pk-uno'], cosmetics: { owned: [], equipped: {} } }, { now: T0, catalog: two });
    ok(r.rewards.earned === 9025 && r.rewards.packsSeen.join() === 'pk-viejo,pk-uno,pk-falso', 'revelar: ni los agotados ni los que no existen dan Rombos (sólo pk-uno: +25); los desconocidos, al final');
    const junk = Array.from({ length: 300 }, (_, i) => 'pk-basura-' + i);
    r = economy.controlRewards(r.rewards, { ...r.rewards, packsSeen: r.rewards.packsSeen.concat(junk) }, { now: T0, catalog: two });
    ok(r.rewards.packsSeen.slice(0, 2).join() === 'pk-viejo,pk-uno' && r.rewards.packsSeen.length === 22, 'revelar: los ids desconocidos no echan de la lista a los revelados (no se pueden volver a revelar)');
}
{
    const r = { earned: 500, spent: 400, rombos: 100, cosmetics: { owned: ['fr-x'], equipped: { frame: 'fr-x' } } };
    economy.removeCosmetic(r, { id: 'fr-x', name: 'Marco', price: 400 }, 'Jefe', T0);
    ok(!r.cosmetics.owned.length && r.cosmetics.equipped.frame === '' && r.rombos === 500 && r.log[0].n === 400, 'cosmético eliminado: se quita, se desequipa y se reembolsa su precio');
}

// ── Logros ──
ok(achievements.rewardOf('epic').xp === 120 && achievements.rewardOf('nada').xp === 25, 'premios por rareza');
ok(achievements.inWindow({ from: '12-20', to: '01-06' }, Date.parse('2027-01-03T12:00:00')) && !achievements.inWindow({ from: '12-20', to: '01-06' }, T0), 'ventanas que cruzan el año (Navidad)');
ok(achievements.isNight(Date.parse('2026-12-02T03:00:00')) && !achievements.isNight(T0), 'partida de madrugada');
{
    const have = new Set(), log = [];
    const defs = [
        { id: 'a1', test: (c) => c.games >= 1 },
        { id: 'a2', test: () => have.has('a1') },           // depende de otro logro: segunda pasada
        { id: 'ev', window: { from: '10-31', to: '10-31' }, test: () => true },
        { id: 'boom', test: () => { throw new Error('x'); } },
        { id: 'c', ...achievements.counter((c) => c.games, 5) }
    ];
    const got = achievements.evaluate(defs, { event: { at: T0 }, at: T0, has: (id) => have.has(id), ctxFor: () => ({ games: 1 }), unlock: (d) => { have.add(d.id); log.push(d.id); }, onError: () => log.push('err') });
    ok(got.map((d) => d.id).join() === 'a1,a2' && !have.has('ev') && !have.has('c') && log.includes('err'), 'evaluador: desbloquea en cadena, respeta ventanas y sobrevive a un test roto');
    ok(JSON.stringify(defs[4].progress({ games: 9 })) === '{"value":5,"target":5}', 'logro de contador: barra con tope');
}
ok(achievements.tierFromPct(60) === 'common' && achievements.tierFromPct(3) === 'legendary', 'rareza real por % de jugadores');

// ── Ranking ──
{
    const rec = { id: 'u1', name: 'Ana', avatar: '🦊', color: '#fff', data: { xp: { level: 4, total: 400 }, achievements: { a1: 1, 'Mal ID': 2 },
        stats: { snake: { played: 3, wins: 1, bestScore: 900, bestTime: -1, byMode: { classic: { played: 3 } } }, 'MAL': { played: 9 } },
        rewards: { points: 30, cosmetics: { equipped: { title: 't-estratega', banner: 'fr-no-es-fondo', frame: '<script>' } }, pet: { caredDays: 31, streak: { count: 3, best: 8 } } } } };
    const s = leaderboard.summarize(rec, { avatarId: (v) => (v === '🦊' ? 'fa-fox' : v) });
    ok(s.played === 3 && s.wins === 1 && !s.stats.MAL && s.stats.snake.bestTime === null && s.stats.snake.byMode.classic.wins === 0, 'resumen: sólo estadísticas válidas y saneadas');
    ok(s.avatar === 'fa-fox' && s.title === 't-estratega' && s.banner === '' && s.frame === '' && s.ach.join() === 'a1', 'resumen: cosméticos válidos y del tipo correcto');
    ok(s.pet.stage === 'pro' && s.pet.best === 8, 'resumen: fase de Nexito por días cuidados');
}

ok(util.daysBetween('2026-12-30', '2027-01-02') === 3 && util.weekKey(T0) === '2026-11-30' && util.addDays('2026-12-31', 1) === '2027-01-01', 'fechas: días entre claves, lunes de la semana y sumar días');
ok(util.seededRng('x')() === util.seededRng('x')() && util.seededRng('x')() !== util.seededRng('y')(), 'azar con semilla: determinista');

// ── Fase 4: terminar partida, validación del resultado y logros declarados ──
{
    const d = { xp: { level: 1, xp: 0, total: 0 }, stats: {}, history: [], meta: { playTime: 0, daysPlayed: 0, dayStreak: 0, bestDayStreak: 0, lastDay: null } };
    let f = progress.finishGame(d, { game: 'snake', mode: 'classic', won: false, endless: true, score: 500, time: 40, xp: 50, at: T0, today: '2026-12-02' });
    ok(d.stats.snake.played === 1 && d.stats.snake.bestScore === 500 && d.history[0].xp === 50 && d.meta.daysPlayed === 1 && d.xp.total === 50 && f.newLevel === 1, 'finishGame: estadísticas, historial, días y XP');
    f = progress.finishGame(d, { game: 'snake', mode: 'classic', won: false, endless: true, score: 900, time: 40, xp: 90, at: T0, today: '2026-12-03' });
    ok(f.records.score && d.meta.dayStreak === 2 && f.newLevel === 2, 'finishGame: récord, racha de días y subida de nivel');
    const old = { xp: { level: 3, xp: 1, total: 300 }, stats: { tetris: { played: 4, wins: 1 } }, history: [] };
    progress.finishGame(old, { game: 'tetris', mode: 'normal', won: true, score: 10, time: 5, xp: 1, at: T0, today: '2026-12-02' });
    ok(old.stats.tetris.played === 5 && old.stats.tetris.losses === 0 && old.stats.tetris.byMode.normal.wins === 1 && old.meta.daysPlayed === 1, 'finishGame: completa estadísticas y meta antiguas sin NaN');
    const G = catalog.GAMES;
    let v = results.validateResult({ game: 'snake', mode: 'classic', result: { score: 1000, time: 60 }, elapsedMs: 61000, games: G });
    ok(v.ok && v.xp === 100 && !v.flags.length, 'resultado normal: XP = puntos / 10 y sin avisos');
    v = results.validateResult({ game: 'snake', mode: 'classic', result: { score: 1e7, time: 3600, xp: 99999 }, elapsedMs: 2000, games: G });
    ok(v.ok && v.xp === results.XP_MAX_PER_GAME && v.flags.length === 3 && v.result.time === 3600, 'modo «sólo registrar»: tope duro de XP y tres avisos, sin recortar');
    v = results.validateResult({ game: 'snake', mode: 'classic', result: { score: 1e7, time: 3600 }, elapsedMs: 2000, games: G, enforce: true });
    ok(v.result.time === 2 && v.result.score === 250 * 2, 'modo «aplicar»: tiempo real y puntos por segundo recortados');
    ok(!results.validateResult({ game: 'nada', mode: 'x', result: {}, elapsedMs: 0, games: G }).ok && !results.validateResult({ game: 'snake', mode: 'X Y', result: {}, elapsedMs: 0, games: G }).ok, 'juego o modo no válidos → rechazado');
    ok(results.validateResult({ game: 'snake', mode: 'inventado', result: { score: 1, time: 1 }, elapsedMs: 5000, games: G }).flags.some((x) => /modo desconocido/.test(x)), 'modo que no está en el catálogo → aviso');
    const C = catalog.ACHIEVEMENTS;
    const cl = achievements.claimAchievements({ games_10: 1 }, ['first_game', 'games_10', 'nada', 'first_game', 'ev_xmas_10'], { catalog: C, at: Date.parse('2026-07-01T12:00:00Z') });
    ok(cl.accepted.map((a) => a.id).join() === 'first_game' && cl.accepted[0].xp === 25 && cl.rejected.map((r) => r.id).join() === 'nada,ev_xmas_10', 'logros declarados: del catálogo, sin repetir y los de evento sólo en su ventana');
    ok(achievements.claimAchievements({}, ['ev_xmas_10'], { catalog: C, at: Date.parse('2026-12-24T12:00:00Z') }).accepted.length === 1, 'logro de evento dentro de su ventana');
    ok(achievements.pointsOf({ first_game: 1, wins_100: 1, nada: 1 }, C) === 110, 'puntos de logro según el catálogo');
    ok(Object.keys(G).length >= 20 && Object.keys(C).length >= 200 && C.cn_first.game === 'chinchon', 'catálogo generado desde la web: juegos y logros');
}

// ── Fase 5a: documentos versionados ──
{
    const w = documents.encodeDoc('wallet', { rombos: 5, _v: 9 });
    ok(w._v === documents.DOC_VERSION && w._type === 'wallet' && w.rombos === 5 && JSON.stringify(documents.decodeDoc('wallet', w)) === '{"rombos":5}', 'objeto: { _v, _type, …campos } y vuelta');
    const h = documents.encodeDoc('history', [{ game: 'snake' }]);
    ok(Array.isArray(h.items) && documents.decodeDoc('history', h)[0].game === 'snake', 'lista: dentro de items y vuelta');
    ok(documents.decodeDoc('history', [{ a: 1 }])[0].a === 1 && documents.decodeDoc('stats', { snake: {} }).snake, 'documentos de antes (sin _v): tal cual');
    documents.MIGRATIONS.prueba = { 0: (d) => ({ ...d, nuevo: true }) };
    ok(documents.decodeDoc('prueba', { _v: 0, _type: 'prueba', x: 1 }).nuevo === true, 'migrador por tipo: sube versiones antiguas al leer');
    delete documents.MIGRATIONS.prueba;
}

// ── Logros del panel: reglas (achrules), recompensa a medida y catálogo combinado ──
{
    const R = achrules;
    ok(R.sanitizeRule({ kind: 'nada' }) === null && R.sanitizeRule({ kind: 'total', metric: 'inventado', op: '>=', target: 3 }) === null, 'reglas: se rechazan las mal formadas');
    const m = R.sanitizeRule({ kind: 'match', game: 'tetris', mode: 'any', result: 'win', conds: [{ f: 'score', op: '>=', v: 5000 }, { f: '<script>', op: '>=', v: 1 }], times: 3 });
    ok(m && m.conds.length === 1 && m.times === 3, 'reglas: condiciones saneadas (fuera campos desconocidos)');
    const ev = (o) => Object.assign({ game: 'tetris', mode: 'normal', won: true, score: 6000, time: 90, at: Date.UTC(2026, 11, 25, 12) }, o);
    ok(R.matches(m, ev()) && !R.matches(m, ev({ score: 100 })) && !R.matches(m, ev({ won: false })) && !R.matches(m, ev({ game: 'snake' })), 'reglas: «en una partida» comprueba juego, resultado y condiciones');
    const col = R.sanitizeRule({ kind: 'match', game: 'col:clasicos', mode: 'any', result: 'any', conds: [], times: 1 });
    ok(R.matches(col, ev(), { colOf: (g) => (g === 'tetris' ? 'clasicos' : 'otra') }) && !R.matches(col, ev({ game: 'chess' }), { colOf: () => 'estrategia' }), 'reglas: cualquier juego de una colección');
    const c = R.compile('x_tetris', m, {});
    const data = { rewards: { achCount: { x_tetris: 2 } }, achievements: {} };
    ok(c.counted && !c.test({ data }) && c.progress({ data }).value === 2 && c.progress({ data }).target === 3, 'reglas: N partidas cuentan en rewards.achCount, con barra de progreso');
    data.rewards.achCount.x_tetris = 3;
    ok(c.test({ data }), 'reglas: a la tercera se consigue');
    const t = R.sanitizeRule({ kind: 'total', metric: 'wins', game: 'tetris', op: '>=', target: 10 });
    const ct = R.compile('x_wins', t, {});
    const stats = (g) => (g === 'tetris' ? { played: 20, wins: 9, byMode: {} } : null);
    ok(!ct.test({ data: { stats: { tetris: { played: 20, wins: 9 } } }, stats }) && ct.test({ data: { stats: { tetris: { played: 20, wins: 10 } } }, stats: () => ({ played: 20, wins: 10, byMode: {} }) }), 'reglas: «acumulado» llega al objetivo');
    ok(/Victorias en Tetris/.test(R.describe(t, { game: (g) => (g === 'tetris' ? 'Tetris' : g) })) && /3 veces/.test(R.describe(m, {})), 'reglas: se explican en castellano');
    // Recompensa: la de la rareza o la del panel
    const A = achievements;
    ok(A.rewardFor({ rarity: 'epic' }).rombos === A.RARITY.epic.rombos && A.rewardFor({ rarity: 'epic', reward: { rombos: 777, items: ['t-x'] } }).rombos === 777, 'recompensa: Rombos de la rareza o a medida');
    ok(A.rewardFor({ rarity: 'common', reward: 'fr-viejo' }).items[0] === 'fr-viejo' && A.rewardFor({ rarity: 'common', reward: { items: ['a', 'b'] } }).items.length === 2, 'recompensa: cosmético del código o lista del panel');
    const merged = A.mergeCatalog({ a1: { game: 'snake', rarity: 'common' }, a2: { game: 'snake', rarity: 'rare' } }, [{ id: 'a1', game: 'snake', rarity: 'epic', disabled: true, reward: { items: [] } }, { id: 'n1', game: 'general', rarity: 'rare', rule: { kind: 'total' }, reward: { items: ['bn-x'] } }]);
    ok(merged.a1.rarity === 'epic' && merged.a1.disabled && merged.a2.rarity === 'rare' && merged.n1 && merged.n1.reward.items[0] === 'bn-x', 'catálogo combinado: cambios del panel encima del código y logros nuevos');
    const claim = A.claimAchievements({}, ['a1', 'a2', 'n1'], { catalog: merged, at: Date.now() });
    ok(claim.rejected.some((x) => x.id === 'a1' && x.why === 'desactivado') && claim.accepted.map((x) => x.id).join() === 'a2,n1', 'un logro desactivado no se puede reclamar; los nuevos del panel sí');
    ok(A.claimAchievements({ a1: 1 }, ['a1'], { catalog: merged, at: Date.now() }).accepted.length === 0, 'quien ya lo tenía no lo vuelve a cobrar');
}
// ── Misiones: 3 cambios al día y meta de comunidad por etapas ──
{
    ok(missions.REROLLS_PER_DAY === 3, 'misiones: 3 cambios al día');
    const G = missions.COMMUNITY_GOALS;
    const s0 = missions.communityStage(0), s1 = missions.communityStage(G[0].goal), sl = missions.communityStage(G[G.length - 1].goal + 5);
    ok(s0.stage === 1 && s0.goal === G[0].goal && !s0.reached.length, 'comunidad: empieza en la etapa 1');
    ok(s1.stage === 2 && s1.from === G[0].goal && s1.goal === G[1].goal && s1.reached.join() === '1', 'comunidad: al alcanzar una meta aparece la siguiente');
    ok(sl.last && sl.reached.length === G.length, 'comunidad: todas las etapas alcanzadas');
    ok(G.every((g, i) => !i || (g.goal > G[i - 1].goal && g.rombos >= G[i - 1].rombos)), 'comunidad: cada etapa pide más y da más');
}

console.log(bad ? `\nFALLOS: ${bad}` : '\nRESULT: OK'); process.exit(bad ? 1 : 0);
