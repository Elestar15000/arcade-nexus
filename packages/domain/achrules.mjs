/* NEXUS ARCADE · packages/domain/achrules.mjs
   Reglas de los logros que se crean en el panel (base de datos: achievements/catalog.json). Son DATOS, no código:
   la web las convierte en la prueba del logro (compile), el panel las explica en castellano (describe) y el servidor
   sólo comprueba que estén bien formadas (sanitizeRule).

   Dos tipos:
     · match  «en una partida»: juego, modo, resultado y condiciones sobre esa partida; opcionalmente N veces
              { kind:'match', game:'any'|<juego>|'col:<colección>', mode:'any'|<modo>, result:'any'|'win'|'loss',
                conds:[{ f:'score'|'time'|'hour'|'weekday'|'monthday'|'month'|'record'|'extra.<clave>', op, v }], times }
     · total  «acumulado»: una cifra de la cuenta que llega a un objetivo
              { kind:'total', metric, game?, mode?, key?, op:'>='|'<=', target }
   Las de los juegos que vienen del código (logros de siempre) no tienen regla: usan su prueba del código. */

export const OPS = { '>=': 'como mínimo', '<=': 'como máximo', '==': 'exactamente', '>': 'más de', '<': 'menos de' };
export const MATCH_FIELDS = {
    score: { label: 'Puntuación', unit: 'puntos' },
    time: { label: 'Duración', unit: 's' },
    hour: { label: 'Hora (0-23)', unit: 'h' },
    weekday: { label: 'Día de la semana (0 domingo … 6 sábado)', unit: '' },
    monthday: { label: 'Día del mes', unit: '' },
    month: { label: 'Mes (1-12)', unit: '' },
    record: { label: 'Bate un récord (1 = sí)', unit: '' }
};
/** Cifras acumuladas: need = qué hace falta elegir (game: juego o colección · gameReq: un juego concreto · key: dato del juego). */
export const METRICS = {
    played: { label: 'Partidas jugadas', unit: 'partidas', game: true, mode: true },
    wins: { label: 'Victorias', unit: 'victorias', game: true, mode: true },
    bestScore: { label: 'Mejor puntuación', unit: 'puntos', gameReq: true, mode: true },
    bestTime: { label: 'Mejor tiempo', unit: 's', gameReq: true, mode: true, lower: true },
    bestStreak: { label: 'Mejor racha de victorias', unit: 'seguidas', gameReq: true },
    extra: { label: 'Dato del juego (acumulado)', unit: '', gameReq: true, key: true },
    distinctGames: { label: 'Juegos distintos jugados', unit: 'juegos' },
    level: { label: 'Nivel', unit: '' },
    xpTotal: { label: 'XP total', unit: 'XP' },
    playTime: { label: 'Minutos jugados', unit: 'min' },
    daysPlayed: { label: 'Días jugados', unit: 'días' },
    petBest: { label: 'Mejor racha de Nexito', unit: 'días' },
    petDays: { label: 'Días con Nexito', unit: 'días' },
    achievements: { label: 'Logros desbloqueados', unit: 'logros' },
    points: { label: 'Puntos de logro', unit: 'puntos' },
    missions: { label: 'Misiones completadas', unit: 'misiones' },
    missionStreak: { label: 'Mejor racha de misiones diarias', unit: 'días' },
    rombosEarned: { label: 'Rombos ganados en total', unit: 'Rombos' },
    cosmetics: { label: 'Cosméticos conseguidos', unit: 'cosméticos' }
};
const KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
const GAME_RE = /^(?:any|[a-z0-9_-]{1,30}|col:[a-z0-9_-]{1,30})$/;
const num = (v, max = 1e12) => { const n = Number(v); return Number.isFinite(n) ? Math.max(-max, Math.min(max, n)) : 0; };

/** Regla saneada (o null si no sirve). */
export function sanitizeRule(r) {
    if (!r || typeof r !== 'object') return null;
    const game = typeof r.game === 'string' && GAME_RE.test(r.game) ? r.game : 'any';
    const mode = typeof r.mode === 'string' && /^(?:any|[a-z0-9_-]{1,30})$/.test(r.mode) ? r.mode : 'any';
    if (r.kind === 'match') {
        const conds = [];
        for (const c of Array.isArray(r.conds) ? r.conds.slice(0, 8) : []) {
            if (!c || typeof c !== 'object' || !OPS[c.op]) continue;
            const f = String(c.f || '');
            if (!MATCH_FIELDS[f] && !(f.startsWith('extra.') && KEY_RE.test(f.slice(6)))) continue;
            conds.push({ f, op: c.op, v: num(c.v) });
        }
        return { kind: 'match', game, mode: game === 'any' || game.startsWith('col:') ? 'any' : mode,
            result: ['win', 'loss'].includes(r.result) ? r.result : 'any', conds, times: Math.max(1, Math.min(100000, Math.floor(num(r.times) || 1))) };
    }
    if (r.kind === 'total') {
        const M = METRICS[r.metric];
        if (!M) return null;
        if (M.gameReq && (game === 'any' || game.startsWith('col:'))) return null;
        const key = M.key ? String(r.key || '') : '';
        if (M.key && !KEY_RE.test(key)) return null;
        const out = { kind: 'total', metric: r.metric, op: M.lower ? '<=' : '>=', target: Math.max(0, num(r.target)) };
        if (M.game || M.gameReq) out.game = game;
        if (M.mode && game !== 'any' && !game.startsWith('col:') && mode !== 'any') out.mode = mode;
        if (M.key) out.key = key;
        if (!(out.target > 0)) return null;
        return out;
    }
    return null;
}

const cmp = (a, op, b) => (op === '>=' ? a >= b : op === '<=' ? a <= b : op === '==' ? a === b : op === '>' ? a > b : op === '<' ? a < b : false);
const gameOk = (rule, g, colOf) => rule.game === 'any' || (rule.game.startsWith('col:') ? colOf(g) === rule.game.slice(4) : rule.game === g);
/** Valor de un campo de la partida. */
function fieldOf(f, e) {
    const d = new Date(e.at || 0);
    if (f === 'score') return +e.score || 0;
    if (f === 'time') return +e.time || 0;
    if (f === 'hour') return d.getHours();
    if (f === 'weekday') return d.getDay();
    if (f === 'monthday') return d.getDate();
    if (f === 'month') return d.getMonth() + 1;
    if (f === 'record') return e.record ? 1 : 0;
    if (f.startsWith('extra.')) { const v = (e.extra || {})[f.slice(6)]; return typeof v === 'boolean' ? (v ? 1 : 0) : +v || 0; }
    return 0;
}
/** ¿Cumple esta partida la regla «en una partida»? h: { colOf(juego) } */
export function matches(rule, e, h = {}) {
    if (!rule || rule.kind !== 'match' || !e) return false;
    const colOf = h.colOf || (() => '');
    if (!gameOk(rule, e.game, colOf)) return false;
    if (rule.mode !== 'any' && e.mode !== rule.mode) return false;
    if (rule.result === 'win' && !e.won) return false;
    if (rule.result === 'loss' && (e.won || e.endless)) return false;
    return rule.conds.every((c) => cmp(fieldOf(c.f, e), c.op, c.v));
}

/**
 * Valor actual de una regla «acumulado». data: datos de la cuenta.
 * h: { colOf(juego), games() → ids disponibles, unlocked() → nº de logros, points() → puntos }
 */
export function totalValue(rule, data, h = {}) {
    const st = (data && data.stats) || {}, R = (data && data.rewards) || {}, colOf = h.colOf || (() => '');
    const gs = (g) => st[g] || {};
    const sumGames = (pick) => Object.keys(st).filter((g) => gameOk(rule, g, colOf)).reduce((s, g) => s + (pick(gs(g)) || 0), 0);
    const byMode = (g) => (rule.mode ? ((gs(g).byMode || {})[rule.mode] || {}) : gs(g));
    switch (rule.metric) {
        case 'played': return rule.game !== 'any' && rule.mode ? (byMode(rule.game).played || 0) : sumGames((x) => x.played);
        case 'wins': return rule.game !== 'any' && rule.mode ? (byMode(rule.game).wins || 0) : sumGames((x) => x.wins);
        case 'bestScore': return byMode(rule.game).bestScore || 0;
        case 'bestTime': { const t = byMode(rule.game).bestTime; return t === null || t === undefined ? Infinity : t; }
        case 'bestStreak': return gs(rule.game).bestStreak || 0;
        case 'extra': { const v = (gs(rule.game).extra || {})[rule.key]; return typeof v === 'number' ? v : Array.isArray(v) ? v.length : 0; }
        case 'distinctGames': return Object.keys(st).filter((g) => (st[g] || {}).played > 0).length;
        case 'level': return ((data && data.xp) || {}).level || 1;
        case 'xpTotal': return ((data && data.xp) || {}).total || 0;
        case 'playTime': return Math.floor((((data && data.meta) || {}).playTime || 0) / 60);
        case 'daysPlayed': return ((data && data.meta) || {}).daysPlayed || 0;
        case 'petBest': return ((R.pet || {}).streak || {}).best || 0;
        case 'petDays': return (R.pet || {}).caredDays || 0;
        case 'achievements': return h.unlocked ? h.unlocked() : Object.keys((data && data.achievements) || {}).length;
        case 'points': return h.points ? h.points() : R.points || 0;
        case 'missions': return (R.missions || {}).completed || 0;
        case 'missionStreak': return ((R.missions || {}).streak || {}).best || 0;
        case 'rombosEarned': return R.earned || 0;
        case 'cosmetics': return ((R.cosmetics || {}).owned || []).length;
        default: return 0;
    }
}

/**
 * Convierte una regla en lo que usa la web para un logro: { test(ctx), progress(ctx), counted }.
 * ctx = { data, event } · counted: logro «en una partida» de varias veces (lleva la cuenta en rewards.achCount).
 */
export function compile(id, rule, h = {}) {
    rule = sanitizeRule(rule);
    if (!rule) return { test: () => false, progress: null, counted: false, rule: null };
    if (rule.kind === 'match') {
        if (rule.times <= 1) return { rule, counted: false, test: (c) => !!c.event && matches(rule, c.event, h), progress: null };
        const count = (c) => (((c.data.rewards || {}).achCount || {})[id] || 0);
        return { rule, counted: true, test: (c) => count(c) >= rule.times, progress: (c) => ({ value: Math.min(rule.times, count(c)), target: rule.times }) };
    }
    const lower = rule.op === '<=';
    return {
        rule, counted: false,
        test: (c) => cmp(totalValue(rule, c.data, h), rule.op, rule.target),
        progress: (c) => {
            const v = totalValue(rule, c.data, h);
            return lower ? { value: v === Infinity ? 0 : v, target: rule.target, lower: true, label: METRICS[rule.metric].label } : { value: Math.min(rule.target, v), target: rule.target };
        }
    };
}

/**
 * Explicación en castellano. names: { game(id), mode(juego, id), col(id), extra(juego, clave) } (opcionales).
 * Ej.: «Gana una partida de Tetris Fusion (modo Sprint) con duración como máximo 150 s · 3 veces».
 */
export function describe(rule, names = {}) {
    rule = sanitizeRule(rule);
    if (!rule) return 'Regla incompleta';
    const gname = (g) => (g === 'any' ? 'cualquier juego' : g.startsWith('col:') ? `un juego de ${names.col ? names.col(g.slice(4)) : g.slice(4)}` : names.game ? names.game(g) : g);
    const mname = (g, m) => (names.mode ? names.mode(g, m) : m);
    const fmt = (n) => Number(n).toLocaleString('es-ES');
    if (rule.kind === 'match') {
        const verb = rule.result === 'win' ? 'Gana' : rule.result === 'loss' ? 'Pierde' : 'Juega';
        let s = `${verb} una partida ${rule.game === 'any' ? 'de cualquier juego' : rule.game.startsWith('col:') ? `de ${gname(rule.game).replace(/^un juego de /, '')}` : `de ${gname(rule.game)}`}`;
        if (rule.mode !== 'any') s += ` (modo ${mname(rule.game, rule.mode)})`;
        if (rule.conds.length) s += ' con ' + rule.conds.map((c) => {
            const F = MATCH_FIELDS[c.f];
            const label = F ? F.label.replace(/ \(.*\)$/, '').toLowerCase() : (names.extra ? names.extra(rule.game, c.f.slice(6)) : c.f.slice(6));
            return `${label} ${OPS[c.op]} ${fmt(c.v)}${F && F.unit ? ' ' + F.unit : ''}`;
        }).join(' y ');
        if (rule.times > 1) s += ` · ${fmt(rule.times)} veces`;
        return s;
    }
    const M = METRICS[rule.metric];
    let what = M.label.toLowerCase();
    if (rule.metric === 'extra') what = names.extra ? names.extra(rule.game, rule.key) : rule.key;
    let where = '';
    if (rule.game && rule.game !== 'any') where = ` en ${rule.game.startsWith('col:') ? (names.col ? names.col(rule.game.slice(4)) : rule.game.slice(4)) : gname(rule.game)}`;
    if (rule.mode) where += ` (modo ${mname(rule.game, rule.mode)})`;
    const what1 = what.charAt(0).toUpperCase() + what.slice(1);
    return `${what1}${where}: ${fmt(rule.target)}${M.unit ? ' ' + M.unit : ''} ${M.lower ? 'o menos' : 'o más'}`;
}
