import fs from 'node:fs';
import vm from 'node:vm';
// Prueba de punta a punta del Worker con un GitHub falso en memoria.  node tests/worker_test.mjs
import worker, { NexusRelay, topicMatch, RELAY, localAdmin, sanitizeCatalog, svgProblem, cssProblem, bannerHtmlProblem, bannerCssProblem, sanitizeRoulettes, setSystem } from '../backend/worker.js';
import { readBackup } from '../tools/cosmetics/db.mjs';
import { asScript } from '../tools/lib/script.mjs';
/** Acción del panel de escritorio (localAdmin) con la forma de una respuesta HTTP. */
async function acall(method, path, body = {}) {
    const url = new URL('http://local' + path);
    try { const [status, json] = await localAdmin(env, 'Jefe', url.pathname, method, body || {}, url); return { status, json }; }
    catch (e) { if (e && e.status) return { status: e.status, json: { error: e.message } }; throw e; }
}

import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { build as cosmeticsBlock } from '../tools/cosmetics/sync.mjs';
// Código TOTP como Google Authenticator (RFC 6238)
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
import { installFakeGitHub } from '../tools/dev/memory-github.mjs';
const gh = installFakeGitHub();
const { files, blobs, gitSha, readJson } = gh;
// Carpeta del jugador (fase 5a): players/<id>/, con el id en el índice de nombres; documentos versionados { _v, _type, … }
const idOf = (lname) => { const k = `indexes/names/${lname.slice(0, 2)}/${lname}.json`; return files.has(k) ? readJson(k).id : null; };
const pdir = (lname) => `players/${idOf(lname)}`;
const udoc = (lname, f) => { const j = readJson(`${pdir(lname)}/${f}.json`); if (!j || j._v === undefined) return j; if (j._type === 'history') return j.items; const { _v, _type, ...r } = j; return r; };
const uraw = (lname, f) => readJson(`${pdir(lname)}/${f}.json`);
const uhas = (lname, f) => files.has(`${pdir(lname)}/${f}.json`);

const env = { GITHUB_TOKEN: 't', GITHUB_REPO: 'o/r', GITHUB_BRANCH: 'main', SESSION_SECRET: 'secreto-de-prueba', ALLOWED_ORIGIN: 'https://yo.github.io', ADMIN_USERS: 'Jefe' };
const O = 'https://yo.github.io';
const call = async (method, path, body, token, origin = O) => {
    const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.1.1.' + Math.floor(Math.random() * 250) };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (origin) headers.Origin = origin;
    const res = await worker.fetch(new Request('https://api.test' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
    let json = null; try { json = await res.json(); } catch (e) {}
    return { status: res.status, json, headers: res.headers };
};
let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
/** Una partida: game.start + game.finish (fase 4: el servidor calcula el progreso). */
const play = async (token, game, mode, result, extra = {}) => {
    const st = await call('POST', '/api/game/start', { game }, token);
    if (st.status !== 200) return st;
    return call('POST', '/api/game/finish', { ticket: st.json.ticket, mode, tz: 60, result, ...extra }, token);
};
const snake = (token, score) => play(token, 'snake', 'evolve', { endless: true, score, time: 30 });
const data = (score, level = 3) => ({ v: 2, xp: { level, xp: 5, total: 900 }, history: [], achievements: { a: 1, b: 2 }, settings: {}, meta: { playTime: 10 }, saves: {},
    stats: { snake: { played: 2, wins: 0, bestScore: score, bestTime: null, bestStreak: 0, byMode: { evolve: { played: 2, wins: 0, bestScore: score, bestTime: null } } } } });

let r = await call('GET', '/api/health'); ok(r.status === 200 && r.json.ok, 'health');
r = await call('POST', '/api/register', { name: 'Ana_01', password: 'secreta1', avatar: '🦊', color: '#00b894' });
ok(r.status === 201 && r.json.token && r.json.user.name === 'Ana_01' && r.json.data.xp.level === 1, 'registro correcto');
ok(r.json.user.avatar === 'fa-fox', 'registro: el emoji 🦊 de un cliente antiguo se guarda como fa-fox');
const ana = r.json.token;
ok(uhas('ana_01', 'account') && uhas('ana_01', 'progress') && [...files.keys()].some((k) => k.startsWith('leaderboard/profiles/')), 'se crea la carpeta players/<id>/ y su ficha en leaderboard/profiles/');
ok(uraw('ana_01', 'account')._v === 1 && uraw('ana_01', 'account')._type === 'account' && readJson('indexes/names/an/ana_01.json').name === 'Ana_01' && !files.has('users/ana_01/account.json'),
    'fase 5a: documentos versionados ({ _v, _type }) e índice de nombres indexes/names/<2 letras>/<nombre>.json');
ok(gh.repo.commits.get(gh.repo.head).parent === null && gh.state.commits === 1, 'el alta (cuenta + progreso + ranking) es UN commit');
ok(!files.has('users/ana_01.json'), 'ya no hay un único archivo por usuario');
ok(!JSON.stringify(r.json).includes('hash'), 'la respuesta no filtra hash ni sal');
r = await call('POST', '/api/register', { name: 'ANA_01', password: 'otra-clave' }); ok(r.status === 409, 'nombre duplicado (sin distinguir mayúsculas) → 409');
r = await call('POST', '/api/register', { name: 'a b', password: 'secreta1' }); ok(r.status === 400, 'nombre inválido → 400');
r = await call('POST', '/api/register', { name: 'admin', password: 'secreta1' }); ok(r.status === 400, 'nombre reservado → 400');
r = await call('POST', '/api/register', { name: 'Pepe', password: '123' }); ok(r.status === 400, 'contraseña corta → 400');
r = await call('POST', '/api/login', { name: 'ana_01', password: 'secreta1' }); ok(r.status === 200 && r.json.token, 'login correcto (otra capitalización)');
const e1 = (await call('POST', '/api/login', { name: 'ana_01', password: 'mal' }));
const e2 = (await call('POST', '/api/login', { name: 'noexiste', password: 'mal' }));
ok(e1.status === 401 && e1.json.error === 'Contraseña incorrecta.', 'contraseña errónea → 401');
ok(e2.status === 404 && /No existe ninguna cuenta/.test(e2.json.error), 'login con cuenta inexistente → 404 «no existe en el servidor»');
r = await call('POST', '/api/login', { name: 'a b', password: 'mal' }); ok(r.status === 404, 'nombre con formato inválido tampoco existe → 404');
ok(!uhas('noexiste', 'account'), 'un login fallido no crea nada en el repo');
r = await call('GET', '/api/session', null, ana); ok(r.status === 200 && r.json.user.name === 'Ana_01', 'session con token válido');
r = await call('GET', '/api/session', null, ana.slice(0, -3) + 'AAA'); ok(r.status === 401, 'token manipulado → 401');
r = await call('GET', '/api/session'); ok(r.status === 401, 'sin token → 401');
const [pl] = ana.split('.'); const forged = Buffer.from(JSON.stringify({ u: 'x', n: 'ana_01', v: 1, exp: Date.now() + 1e6 })).toString('base64url');
r = await call('GET', '/api/session', null, forged + '.' + ana.split('.')[1]); ok(r.status === 401, 'payload falsificado con firma ajena → 401');
const exp = Buffer.from(JSON.stringify({ u: 'x', n: 'ana_01', v: 1, exp: Date.now() - 1 })).toString('base64url');
r = await call('GET', '/api/session', null, exp + '.zzz'); ok(r.status === 401, 'token caducado → 401');

r = await play(ana, 'snake', 'evolve', { endless: true, score: 1234, time: 30 }, { achievements: ['first_game', 'no_existe'], extra: { maxLen: 12 } });
ok(r.status === 200 && r.json.updatedAt > 0 && r.json.xp === 123 + 25 && r.json.unlocked.join() === 'first_game' && r.json.progress.stats.snake.bestScore === 1234,
    'partida (game.start + game.finish): el servidor calcula la XP (123 de la partida + 25 del logro del catálogo; el que no existe no cuenta)');
{ // estructura de carpetas
    const names = [...files.keys()].filter(k => k.startsWith(pdir('ana_01') + '/')).map(k => k.split('/')[2]).sort();
    ok(JSON.stringify(names) === JSON.stringify(['account.json', 'achievements.json', 'cosmetics.json', 'history.json', 'progress.json', 'rewards.json', 'saves.json', 'settings.json', 'stats.json', 'streak.json', 'wallet.json']), 'carpeta de usuario con account/progress/stats/achievements/history/settings/saves/wallet/cosmetics/streak/rewards: ' + names.join(','));
    ok(udoc('ana_01', 'stats').snake.bestScore === 1234, 'stats.json contiene las estadísticas');
    ok(Object.keys(udoc('ana_01', 'achievements')).join() === 'first_game', 'achievements.json contiene los logros');
    ok(udoc('ana_01', 'progress').xp.level === 2 && udoc('ana_01', 'progress').xp.total === 148 && udoc('ana_01', 'progress').updatedAt > 0, 'progress.json contiene XP/nivel y updatedAt');
    ok(udoc('ana_01', 'stats').snake.extra.maxLen === 12 && udoc('ana_01', 'history')[0].score === 1234 && udoc('ana_01', 'progress').guard.recent.length === 1,
        'stats.json (con los datos propios del juego), history.json y el billete usado (progress.json → guard)');
    ok(udoc('ana_01', 'progress').guard.flags.some((f) => f.flags.some((x) => x.includes('no_existe'))), 'el logro que no existe queda anotado como aviso');
    const acc = udoc('ana_01', 'account');
    ok(acc.name === 'Ana_01' && acc.hash && acc.salt && !acc.xp && !acc.stats && !acc.data, 'account.json sólo tiene perfil y credenciales');
    gh.state.puts = []; const c0 = gh.state.commits; await call('PUT', '/api/state', { settings: { 'audio.volume': 0.3 }, xp: { level: 50, total: 1e6 }, stats: { snake: { bestScore: 1e9 } } }, ana);
    ok(gh.state.commits === c0 + 1, 'un guardado es UN commit (todos sus archivos y su ficha del ranking)');
    ok(gh.state.puts.filter(p => p.startsWith('players/')).sort().join() === `${pdir('ana_01')}/progress.json,${pdir('ana_01')}/settings.json`, 'un guardado sólo reescribe los archivos que cambian: ' + gh.state.puts.join(','));
    ok(udoc('ana_01', 'progress').xp.total === 148 && udoc('ana_01', 'stats').snake.bestScore === 1234, 'PUT /api/state no acepta XP ni estadísticas (sólo las calcula game.finish)');
    r = await call('GET', '/api/session', null, ana); ok(r.json.data.history.length === 1 && r.json.data.stats.snake.bestScore === 1234 && r.json.data.achievements.first_game && !('guard' in r.json.data), 'session reconstruye los datos desde los archivos (sin los datos de control)');
    r = await call('POST', '/api/login', { name: 'ana_01', password: 'secreta1' }); ok(r.json.data.xp.level === 2 && r.json.data.history.length === 1, 'login devuelve los datos reconstruidos');
}
r = await call('GET', '/api/leaderboard'); ok(r.status === 200 && r.json.players.length === 1 && r.json.players[0].stats.snake.bestScore === 1234 && r.json.players[0].level === 2 && r.json.players[0].points === 10, 'leaderboard refleja los datos (y los puntos de logro los calcula el servidor)');
ok(r.headers.get('Cache-Control').includes('max-age'), 'leaderboard con Cache-Control');
ok(!JSON.stringify(r.json).includes('hash') && !JSON.stringify(r.json).includes('history'), 'leaderboard sin datos privados');
// Nexito: topes del servidor (días cuidados ≤ días de vida, sin fechas futuras, escudos ≤ 3) y resumen público
{
    const today = new Date().toISOString().slice(0, 10);
    const pet = { name: 'Rombito', born: today, caredDays: 9999, tick: Date.now() + 864e7, needs: { food: 500, fun: -3, rest: 50 },
        streak: { count: 9999, best: 9999, shields: 50, last: today, milestones: [3, 7] }, food: { tarta: 1e6 }, hidden: false };
    await call('PUT', '/api/state', { rewards: { rombos: 10, points: 99999, pet, cosmetics: { owned: ['nx-gorra'], equipped: { 'pet-hat': 'nx-gorra' } } } }, ana);
    r = await call('GET', '/api/session', null, ana);
    const sp = r.json.data.rewards.pet;
    ok(sp.caredDays <= 2 && sp.streak.count <= sp.caredDays && sp.streak.best >= sp.streak.count, 'Nexito: días y racha acotados por la edad');
    ok(sp.tick === undefined && sp.needs === undefined && sp.food === undefined && sp.streak.shields === undefined && sp.streak.milestones.join() === '3,7', 'Nexito: sin estados, necesidades, comida ni escudos (sólo racha e hitos)');
    r = await call('GET', '/api/leaderboard');
    const pp = r.json.players.find(p => p.name === 'Ana_01').pet;
    ok(pp && pp.name === 'Rombito' && pp.hat === 'nx-gorra' && pp.stage === 'egg', 'Nexito en el resumen público (nombre, fase, sombrero)');
    ok(r.headers.get('Access-Control-Expose-Headers') === 'Date', 'cabecera Date expuesta para la hora del servidor');
}
r = await call('POST', '/api/game/finish', { ticket: 'x.y', mode: 'classic', result: { score: 1, time: 1 } }, ana); ok(r.status === 400 && r.json.code === 'bad_ticket', 'billete de partida inventado → 400');
r = await play(ana, 'snake', 'Mal Modo', { score: 1, time: 1 }); ok(r.status === 400 && r.json.code === 'bad_result', 'modo con formato inválido → 400');
r = await call('POST', '/api/game/start', { game: 'no-existe' }, ana); ok(r.status === 400, 'juego que no existe → 400');
r = await call('PUT', '/api/state', { settings: { big: 'x'.repeat(300000) } }, ana); ok(r.status === 413, 'estado demasiado grande → 413');
r = await call('PUT', '/api/data', { data: data(1) }, ana); ok(r.status === 410 && r.json.code === 'outdated', 'PUT /api/data (web antigua) → 410: recarga la página');
r = await snake(ana, 999999999999); r = await call('GET', '/api/leaderboard');
// la caché pública de 20 s se invalida al escribir
ok(r.json.players[0].stats.snake.bestScore === 1e8, 'bestScore saneado al tope (1e8)');
{
    const pr = udoc('ana_01', 'progress');
    ok(pr.guard.flags.some((f) => f.flags.some((x) => /fuera de rango/.test(x))) && pr.guard.flags.some((f) => f.flags.some((x) => /puntos en 30 s/.test(x))), 'validador: la puntuación imposible queda anotada (modo «sólo registrar»)');
    const st = await call('POST', '/api/game/start', { game: 'tetris' }, ana);
    r = await call('POST', '/api/game/finish', { ticket: st.json.ticket, mode: 'normal', tz: 60, result: { won: true, score: 500, time: 3600 } }, ana);
    ok(r.status === 200 && udoc('ana_01', 'progress').guard.flags[0].flags.some((x) => /sólo pasaron/.test(x)), 'validador: una partida de 1 h abierta hace un segundo queda anotada');
    const again = await call('POST', '/api/game/finish', { ticket: st.json.ticket, mode: 'normal', tz: 60, result: { won: true, score: 500, time: 3600 } }, ana);
    ok(again.status === 200 && again.json.duplicate && again.json.xp === 0 && udoc('ana_01', 'stats').tetris.played === 1, 'el mismo billete no cuenta dos veces (reintento: responde lo que hay)');
    const c1 = gh.state.commits;
    const st2 = await call('POST', '/api/game/start', { game: 'wordle' }, ana);
    r = await call('POST', '/api/game/finish', { ticket: st2.json.ticket, mode: 'daily', tz: 60, result: { won: true, score: 600, time: 40 }, state: { settings: { tema: 'retro' } } }, ana);
    ok(r.status === 200 && gh.state.commits === c1 + 1 && udoc('ana_01', 'settings').tema === 'retro' && udoc('ana_01', 'stats').wordle.wins === 1,
        'la partida y el estado del jugador (ajustes, misiones, Rombos…) van en UN commit');
    const otro = (await call('POST', '/api/register', { name: 'Ajeno', password: 'secreta9' })).json.token;
    r = await call('POST', '/api/game/finish', { ticket: st.json.ticket, mode: 'normal', result: { score: 1, time: 1 } }, otro);
    ok(r.status === 403 && r.json.code === 'bad_ticket', 'el billete de otra cuenta no vale');
    r = await call('POST', '/api/achievements', { ids: ['games_10', 'level_5', 'first_game'] }, otro);
    ok(r.status === 200 && r.json.unlocked.join() === 'games_10,level_5,first_game' && r.json.xp === 75, 'logros fuera de partida: los del catálogo, con la XP de su rareza');
    r = await call('POST', '/api/achievements', { ids: ['games_10'] }, otro);
    ok(r.json.unlocked.length === 0 && r.json.xp === 0, 'un logro ya conseguido no da XP otra vez');
    r = await call('POST', '/api/progress/reset', {}, otro);
    ok(r.status === 200 && r.json.progress.xp.total === 0 && !Object.keys(r.json.progress.achievements).length, 'reiniciar el progreso lo hace el servidor');
    await acall('POST', '/api/admin/delete', { name: 'ajeno', confirm: 'Ajeno' });
}

const b = (await call('POST', '/api/register', { name: 'Beto', password: 'secreta2' })).json.token;
await snake(b, 50);
r = await call('GET', '/api/leaderboard'); ok(r.json.players.length === 2 && r.json.players[0].name === 'Beto' || r.json.players[0].name === 'Ana_01', 'dos jugadores en el ranking');
{ // Pasapalabra: las marcas por dificultad de cada jugador llegan al ranking global
    await play(b, 'pasapalabra', 'daily', { won: true, score: 2500, time: 120 });
    await play(b, 'pasapalabra', 'pro', { won: true, score: 4100, time: 90 }, { extra: { perfects: 1 } });
    await play(b, 'pasapalabra', 'pro', { won: false, score: 100, time: 60 });
    r = await call('GET', '/api/leaderboard');
    const bp = r.json.players.find(p => p.name === 'Beto');
    ok(bp.stats.pasapalabra && bp.stats.pasapalabra.byMode.pro.bestScore === 4100 && bp.stats.pasapalabra.byMode.daily.wins === 1, 'ranking global incluye Pasapalabra por modo');
    ok(!r.json.players.find(p => p.name === 'Ana_01').stats.pasapalabra, 'quien no ha jugado no aparece en el ranking de ese juego');
}

gh.state.forceConflicts = 2; r = await play(b, 'snake', 'evolve', { endless: true, score: 2000, time: 30 });
ok(r.status === 200, 'conflicto de escritura en ranking reintentado');
r = await call('GET', '/api/leaderboard'); ok(r.json.players.find(p => p.name === 'Beto').stats.snake.bestScore === 2000, 'tras el reintento el ranking está actualizado');

r = await call('PATCH', '/api/profile', { avatar: 'es-knight', color: '#4b8dff' }, b); ok(r.status === 200 && r.json.user.avatar === 'es-knight', 'PATCH profile con id de avatar');
r = await call('PATCH', '/api/profile', { avatar: '🐼' }, b); ok(r.status === 200 && r.json.user.avatar === 'fa-panda', 'avatar emoji antiguo → id equivalente');
r = await call('PATCH', '/api/profile', { avatar: '../../etc/passwd' }, b); ok(r.status === 200 && r.json.user.avatar === 'nx-nexo', 'avatar desconocido → avatar por defecto');

r = await call('POST', '/api/password', { current: 'mal', next: 'nueva-clave' }, b); ok(r.status === 401, 'cambio de contraseña con actual errónea → 401');
r = await call('POST', '/api/password', { current: 'secreta2', next: 'nueva-clave' }, b); ok(r.status === 200 && r.json.token, 'cambio de contraseña');
const b2 = r.json.token;
r = await call('GET', '/api/session', null, b); ok(r.status === 401, 'token antiguo invalidado tras cambiar contraseña');
r = await call('GET', '/api/session', null, b2); ok(r.status === 200, 'token nuevo válido');
r = await call('POST', '/api/login', { name: 'beto', password: 'nueva-clave' }); ok(r.status === 200, 'login con la contraseña nueva');

const betoId = idOf('beto');
r = await call('DELETE', '/api/account', { password: 'mal' }, b2); ok(r.status === 401, 'borrar cuenta con contraseña errónea → 401');
r = await call('DELETE', '/api/account', { password: 'nueva-clave' }, b2); ok(r.status === 200 && ![...files.keys()].some(k => k.startsWith(`players/${betoId}/`)) && !idOf('beto'), 'borrar cuenta elimina TODA su carpeta (y su nombre del índice)');
r = await call('GET', '/api/leaderboard'); ok(r.json.players.length === 1, 'la cuenta borrada desaparece del ranking');
r = await call('GET', '/api/session', null, b2); ok(r.status === 401, 'token de cuenta borrada → 401');

r = await call('OPTIONS', '/api/login'); ok(r.status === 204 && r.headers.get('Access-Control-Allow-Origin') === O, 'preflight CORS permitido');
r = await call('POST', '/api/login', { name: 'x', password: 'y' }, null, 'https://malo.example'); ok(r.status === 403, 'origen no permitido → 403');
r = await call('GET', '/api/nada'); ok(r.status === 401 || r.status === 404, 'ruta desconocida');
r = await call('GET', '/api/leaderboard'); ok(r.headers.get('Access-Control-Allow-Origin') === O, 'CORS en respuestas normales');

// ── Lecturas desfasadas de GitHub (réplicas): login seguido de guardar al momento no debe dar 409 ──
{
    gh.state.staleMs = 1500;
    r = await call('POST', '/api/login', { name: 'ana_01', password: 'secreta1' });
    const t = r.json.token;
    r = await snake(t, 4321);
    ok(r.status === 200, `con lecturas desfasadas, guardar justo tras el login no da 409 (${r.status})`);
    r = await snake(t, 5555);
    ok(r.status === 200, `dos guardados seguidos con lecturas desfasadas no dan 409 (${r.status})`);
    r = await snake(t, 6666);
    ok(r.status === 200 && udoc('ana_01', 'history')[0].score === 6666, 'el último guardado es el que queda');
    r = await call('GET', '/api/session', null, t);
    ok(r.status === 200 && r.json.data.history[0].score === 6666, 'la sesión devuelve los datos recién guardados aunque GitHub lea desfasado');
    // Otra instancia del Worker escribió stats.json hace un momento (esta no conoce el sha nuevo y GitHub aún lee el viejo)
    // (un cambio a mano en `files` es un commit de otra instancia; con staleMs, leer la rama devuelve la anterior un rato)
    const pth = `${pdir('ana_01')}/stats.json`;
    const other = Buffer.from(JSON.stringify({ snake: { played: 9, wins: 9, bestScore: 1, bestTime: null, bestStreak: 0, byMode: {} } }, null, 2) + '\n').toString('base64');
    const osha = gitSha(other); files.set(pth, { content: other, sha: osha }); blobs.set(osha, other);
    const t0 = Date.now();
    r = await snake(t, 7777);
    ok(r.status === 200 && readJson(pth).snake.bestScore === 7777, `un cambio hecho por otra instancia tampoco da 409: la rama no avanza hasta ver la cabeza real y se repite (${r.status}, ${Date.now() - t0} ms)`);
    await new Promise(res => setTimeout(res, 1600));
    gh.state.staleMs = 0;
}

// ── Ranking: un documento por trozo de perfiles y por juego; migración desde el leaderboard.json antiguo ──
{
    const shards = () => [...files.keys()].filter((k) => k.startsWith('leaderboard/'));
    const before = (await call('GET', '/api/leaderboard')).json.players;
    ok(shards().some((k) => k.startsWith('leaderboard/games/snake')) && !files.has('leaderboard.json'), 'ranking en leaderboard/profiles/<trozo>.json + leaderboard/games/<juego>.json');
    // Base de datos de antes de la fase 2: sólo leaderboard.json
    const legacy = { updatedAt: 1, players: Object.fromEntries(before.map((p) => [p.id, p])) };
    legacy.players['viejo-id'] = { ...before[0], id: 'viejo-id', name: 'Viejo' };
    for (const k of shards()) files.delete(k);
    const b64 = Buffer.from(JSON.stringify(legacy)).toString('base64'); files.set('leaderboard.json', { content: b64, sha: gitSha(b64) }); blobs.set(gitSha(b64), b64);
    await new Promise((res) => setTimeout(res, 25));
    await call('POST', '/api/login', { name: 'nadie', password: 'x' });        // (sólo para que el Worker vea el cambio)
    const lbOld = await (await import('../backend/worker.js')).default.fetch(new Request('https://api.test/api/leaderboard?x=1'), env);
    r = await call('POST', '/api/login', { name: 'ana_01', password: 'secreta1' });
    const c0 = gh.state.commits;
    r = await snake(r.json.token, 8888);
    ok(r.status === 200 && gh.state.commits === c0 + 1 && !files.has('leaderboard.json') && shards().length > 1, 'el primer guardado migra leaderboard.json a documentos (en el mismo commit)');
    const migrated = Object.values(JSON.parse(JSON.stringify(Object.fromEntries(shards().filter((k) => k.includes('/profiles/')).flatMap((k) => Object.entries(readJson(k).players))))));
    ok(migrated.some((p) => p.name === 'Viejo') && migrated.length === before.length + 1, 'la migración conserva a todos los jugadores');
    ok(lbOld.status === 200, 'mientras tanto, el ranking se lee del leaderboard.json antiguo');
    // El panel lo migra al arrancar (/api/admin/db → board: 'legacy' → /api/admin/leaderboard/migrate)
    const all = Object.fromEntries(migrated.map((p) => [p.id, p]));
    for (const k of shards()) files.delete(k);
    files.set('leaderboard.json', { content: b64, sha: gitSha(b64) });
    ok((await acall('GET', '/api/admin/db')).json.board === 'legacy', 'panel: /api/admin/db dice que el ranking está en el formato antiguo');
    r = await acall('POST', '/api/admin/leaderboard/migrate', {});
    ok(r.json.migrated && !files.has('leaderboard.json') && (await acall('GET', '/api/admin/db')).json.board === 'docs', 'panel: migración del ranking en un commit');
    ok((await call('GET', '/api/leaderboard')).status === 200 && Object.keys(all).length > 1, 'el ranking sigue respondiendo tras migrar');
}

// ── Fase 5a: cuentas de antes (users/<nombre>/, sin versión) → players/<id>/ con índice de nombres ──
{
    /** Convierte una cuenta recién creada en una «de antes»: sus documentos sin versión en users/<nombre>/, sin índice. */
    const toLegacy = (lname) => {
        const dir = pdir(lname), idx = `indexes/names/${lname.slice(0, 2)}/${lname}.json`;
        for (const k of [...files.keys()].filter((x) => x.startsWith(dir + '/'))) {
            const f = k.split('/')[2].replace('.json', ''), j = readJson(k);
            const v = j._type === 'history' ? j.items : (({ _v, _type, ...rest }) => rest)(j);
            const b64 = Buffer.from(JSON.stringify(v, null, 2) + '\n').toString('base64');
            files.set(`users/${lname}/${f}.json`, { content: b64, sha: gitSha(b64) }); blobs.set(gitSha(b64), b64);
            files.delete(k);
        }
        files.delete(idx);
    };
    const ant = (await call('POST', '/api/register', { name: 'Antiguo', password: 'secreta5' })).json;
    await play(ant.token, 'snake', 'classic', { endless: true, score: 70, time: 20 });
    const antId = ant.user.id;
    toLegacy('antiguo');
    ok(files.has('users/antiguo/account.json') && !files.has(`players/${antId}/account.json`) && !readJson('users/antiguo/account.json')._v, '(preparación: cuenta con el formato de antes)');
    r = await call('POST', '/api/login', { name: 'ANTIGUO', password: 'secreta5' });
    ok(r.status === 200 && r.json.data.stats.snake.bestScore === 70, 'una cuenta de antes (users/<nombre>/) entra y conserva sus datos');
    ok((await call('POST', '/api/register', { name: 'antiguo', password: 'secreta6' })).status === 409, 'su nombre sigue ocupado aunque aún no esté en el índice');
    const tk = r.json.token, c0 = gh.state.commits;
    r = await play(tk, 'snake', 'classic', { endless: true, score: 90, time: 20 });
    const migrated = files.has(`players/${antId}/account.json`) && uraw('antiguo', 'stats')._v === 1 && udoc('antiguo', 'stats').snake.played === 2 && ![...files.keys()].some((k) => k.startsWith('users/antiguo/'));
    ok(r.status === 200 && migrated && gh.state.commits === c0 + 1, 'al guardar por primera vez se migra sola a players/<id>/ (con índice y versión) en el mismo commit');
    ok((await call('GET', '/api/session', null, tk)).status === 200, 'la sesión sigue valiendo tras migrar');
    // El panel migra todas las que queden de una vez
    for (const n of ['Viejo1', 'Viejo2']) { const x = (await call('POST', '/api/register', { name: n, password: 'secreta7' })).json; await play(x.token, 'tetris', 'normal', { won: true, score: 10, time: 5 }); toLegacy(n.toLowerCase()); }
    ok((await acall('GET', '/api/admin/db')).json.players === 'legacy', 'panel: /api/admin/db avisa de cuentas sin migrar');
    const c1 = gh.state.commits;
    r = await acall('POST', '/api/admin/players/migrate', {});
    ok(r.status === 200 && r.json.migrated === 2 && gh.state.commits === c1 + 1 && !(await acall('GET', '/api/admin/db')).json.players.includes('legacy') && udoc('viejo2', 'stats').tetris.wins === 1,
        'panel: migra todas las cuentas que quedan en UN commit');
    ok(readJson('meta/schema.json').v === 5 && readJson('meta/schema.json').docs === 1, 'meta/schema.json con la versión del formato');
    r = await acall('POST', '/api/admin/players/migrate', {});
    ok(r.json.migrated === 0, 'la migración es idempotente');
    ok((await call('POST', '/api/login', { name: 'viejo1', password: 'secreta7' })).status === 200, 'las cuentas migradas entran');
    r = await acall('GET', '/api/admin/overview');
    ok(['antiguo', 'viejo1', 'viejo2'].every((n) => r.json.users.some((u) => u.lname === n)), 'el panel las lista (desde el índice de nombres)');
    for (const n of ['antiguo', 'viejo1', 'viejo2']) await acall('POST', '/api/admin/delete', { name: n, confirm: n });
}

// ── Administración ──
{
    const jefe = (await call('POST', '/api/register', { name: 'Jefe', password: 'clave-jefe' })).json;
    ok(jefe.user.admin === true, 'la cuenta de ADMIN_USERS se marca como administradora');
    r = await call('POST', '/api/login', { name: 'ana_01', password: 'secreta1' }); ok(!r.json.user.admin, 'una cuenta normal no es administradora');
    const anaTok = r.json.token;
    // Ya no hay panel web: /api/admin/* por HTTP no existe; las acciones se ejecutan con localAdmin (panel de escritorio)
    r = await call('POST', '/api/admin/login', { name: 'Jefe', password: 'clave-jefe', code: '123456' }); ok(r.status === 404, 'sin panel web: /api/admin/login no existe');
    r = await call('GET', '/api/admin/overview', null, jefe.token); ok(r.status === 404, 'sin panel web: ni con la sesión de un administrador');
    const adm = 'local';
    r = await acall('GET', '/api/admin/overview');
    ok(r.status === 200 && r.json.users.length === 2 && r.json.users.find(u => u.lname === 'ana_01').level >= 2 && r.json.users.find(u => u.lname === 'jefe').admin, 'admin: lista de cuentas con estadísticas');
    ok(!JSON.stringify(r.json).includes('"hash"') && !JSON.stringify(r.json).includes('salt'), 'admin: la lista no expone credenciales');
    r = await acall('GET', '/api/admin/user?name=ana_01');
    ok(r.status === 200 && r.json.account.lastLoginAt > 0 && r.json.data.stats.snake && !JSON.stringify(r.json).includes('salt'), 'admin: ficha de una cuenta con sus estadísticas');
    // Control de Rombos, cosméticos y racha desde el panel
    ok(r.json.rewards && Array.isArray(r.json.rewards.owned) && r.json.rewards.streak && r.json.rewards.owned.some(o => o.id === 'nx-gorra'), 'admin: la ficha trae Rombos, cosméticos y racha');
    const rw0 = r.json.rewards;
    r = await acall('POST', '/api/admin/rewards', { name: 'ana_01', op: 'rombos', amount: 500, reason: 'compensación' });
    ok(r.status === 200 && r.json.rewards.rombos === rw0.rombos + 500 && r.json.rewards.earned === rw0.earned + 500, 'admin: suma Rombos (cuentan como ganados)');
    r = await acall('POST', '/api/admin/rewards', { name: 'ana_01', op: 'rombos', amount: -999999 });
    ok(r.status === 200 && r.json.rewards.rombos === 0 && r.json.rewards.spent === r.json.rewards.earned, 'admin: quita Rombos sin bajar de 0 (cuentan como gastados)');
    r = await acall('POST', '/api/admin/rewards', { name: 'ana_01', op: 'grant', id: 'nx-corona' });
    ok(r.status === 200 && r.json.rewards.owned.find(o => o.id === 'nx-corona').via === 'admin', 'admin: da un cosmético');
    r = await acall('POST', '/api/admin/rewards', { name: 'ana_01', op: 'grant', id: 'nx-nada' }); ok(r.status === 400, 'admin: cosmético inexistente → 400');
    r = await acall('POST', '/api/admin/rewards', { name: 'ana_01', op: 'revoke', id: 'nx-gorra' });
    ok(r.status === 200 && !r.json.rewards.owned.some(o => o.id === 'nx-gorra') && r.json.rewards.equipped['pet-hat'] === '', 'admin: retira un cosmético (y lo desequipa)');
    r = await acall('POST', '/api/admin/rewards', { name: 'ana_01', op: 'streak', count: 1 });
    ok(r.status === 200 && r.json.rewards.streak.count === 1 && r.json.rewards.streak.shields === undefined, 'admin: fija la racha de Nexito');
    r = await acall('POST', '/api/admin/rewards', { name: 'jefe2', op: 'rombos', amount: 5 }); ok(r.status === 404, 'admin: cuenta inexistente → 404');
    // El jugador vuelve a mandar sus datos viejos: el servidor mantiene el ajuste del administrador
    {
        const s = (await call('GET', '/api/session', null, anaTok)).json.data.rewards;
        const old = { ...s, rombos: s.earned, earned: s.earned, spent: 0, cosmetics: { owned: s.cosmetics.owned.concat('nx-gorra'), equipped: { 'pet-hat': 'nx-gorra' }, via: { 'nx-gorra': 'shop' } },
            pet: { ...s.pet, streak: { ...s.pet.streak, count: 40 } } };
        r = await call('PUT', '/api/state', { rewards: old }, anaTok);
        const back = r.json.rewards;
        ok(r.status === 200 && back && back.rombos === 0 && !back.cosmetics.owned.includes('nx-gorra') && back.cosmetics.owned.includes('nx-corona') && back.pet.streak.count === 1 && r.json.control.length >= 2,
            'control: los datos viejos del cliente no deshacen el ajuste (saldo, cosmético retirado y racha) ' + JSON.stringify([r.status, back && back.rombos, back && back.cosmetics.owned, back && back.pet.streak, r.json.control]));
    }
    r = await acall('GET', '/api/admin/overview');
    ok(r.json.log.some(l => l.action === 'rewards' && l.target === 'Ana_01'), 'admin: los ajustes quedan en el registro');
    // Pop-ups
    r = await acall('POST', '/api/admin/message', { to: ['ana_01', 'nadie'], title: 'Hola', body: 'x' }); ok(r.status === 400, 'admin: pop-up a una cuenta inexistente → 400');
    r = await acall('POST', '/api/admin/message', { to: ['Ana_01'], title: 'Aviso', body: 'Mañana hay torneo', kind: 'warn' }); ok(r.status === 200 && r.json.sent === 1, 'admin: envía un pop-up');
    r = await call('GET', '/api/notices', null, anaTok); ok(r.status === 200 && r.json.messages.length === 1 && r.json.messages[0].title === 'Aviso' && !r.json.maintenance.on, 'el jugador recibe el pop-up');
    const mid = r.json.messages[0].id;
    r = await call('POST', '/api/notices/ack', { ids: [mid] }, anaTok); ok(r.status === 200, 'el jugador marca el pop-up como leído');
    r = await call('GET', '/api/notices', null, anaTok); ok(r.json.messages.length === 0, 'un pop-up leído no se repite');
    r = await acall('GET', '/api/admin/overview'); ok(r.json.messages[0].readAt > 0, 'admin: ve que el pop-up se leyó');
    ok(readJson('admin.json').messages.ana_01.length === 1, 'los pop-ups se guardan en admin.json');
    // Mantenimiento
    r = await acall('POST', '/api/admin/maintenance', { on: true, message: 'Volvemos a las 18:00' }); ok(r.status === 200 && r.json.maintenance.on, 'admin: activa el mantenimiento');
    r = await call('GET', '/api/status'); ok(r.json.maintenance.on && r.json.maintenance.message === 'Volvemos a las 18:00' && !r.json.maintenance.by, 'estado público: mantenimiento activo (sin datos del admin)');
    r = await call('GET', '/api/notices', null, anaTok); ok(r.json.maintenance.on, 'los jugadores conectados reciben el mantenimiento');
    r = await call('POST', '/api/login', { name: 'ana_01', password: 'secreta1' }); ok(r.status === 503 && r.json.code === 'maintenance', 'en mantenimiento un jugador no puede entrar');
    r = await call('POST', '/api/register', { name: 'Nuevo', password: 'secreta1' }); ok(r.status === 503, 'en mantenimiento no se pueden crear cuentas');
    r = await call('POST', '/api/login', { name: 'jefe', password: 'clave-jefe' }); ok(r.status === 200, 'en mantenimiento el administrador sí entra');
    r = await acall('POST', '/api/admin/maintenance', { on: false }); r = await call('GET', '/api/status'); ok(!r.json.maintenance.on, 'admin: desactiva el mantenimiento');
    // Suspensión
    r = await acall('POST', '/api/admin/suspend', { name: 'jefe', reason: 'x' }); ok(r.status === 403, 'admin: no se puede suspender a un administrador');
    r = await acall('POST', '/api/admin/suspend', { name: 'ana_01', reason: 'Trampas', days: 7 }); ok(r.status === 200 && r.json.suspended.until > Date.now(), 'admin: suspende 7 días');
    r = await call('GET', '/api/session', null, anaTok); ok(r.status === 403 && r.json.code === 'suspended' && r.json.reason === 'Trampas', 'la sesión abierta de una cuenta suspendida se corta (403 suspended)');
    r = await call('PUT', '/api/state', { settings: {} }, anaTok); ok(r.status === 403, 'una cuenta suspendida no puede guardar');
    r = await play(anaTok, 'snake', 'evolve', { score: 1, time: 1 }); ok(r.status === 403, 'ni terminar partidas');
    r = await call('GET', '/api/notices', null, anaTok); ok(r.json.suspended && r.json.suspended.reason === 'Trampas', 'los avisos informan de la suspensión');
    r = await call('POST', '/api/login', { name: 'ana_01', password: 'secreta1' }); ok(r.status === 403 && /suspendida/.test(r.json.error) && /Trampas/.test(r.json.error), 'una cuenta suspendida no puede iniciar sesión');
    r = await acall('GET', '/api/admin/overview'); ok(r.json.users.find(u => u.lname === 'ana_01').suspended.reason === 'Trampas', 'admin: la lista marca la cuenta suspendida');
    r = await acall('POST', '/api/admin/unsuspend', { name: 'ana_01' }); ok(r.status === 200, 'admin: reactiva la cuenta');
    r = await call('POST', '/api/login', { name: 'ana_01', password: 'secreta1' }); ok(r.status === 200, 'la cuenta reactivada vuelve a entrar');
    r = await call('GET', '/api/session', null, anaTok); ok(r.status === 401, 'las sesiones de antes de suspender siguen cerradas');
    // Eliminación
    await call('POST', '/api/register', { name: 'Borrable', password: 'secreta1' });
    const borrableId = idOf('borrable');
    r = await acall('POST', '/api/admin/delete', { name: 'borrable', confirm: 'otro' }); ok(r.status === 400, 'admin: borrar exige confirmar con el nombre');
    r = await acall('POST', '/api/admin/delete', { name: 'jefe', confirm: 'jefe' }); ok(r.status === 403, 'admin: no se puede borrar a un administrador');
    r = await acall('POST', '/api/admin/delete', { name: 'borrable', confirm: 'Borrable' });
    ok(r.status === 200 && ![...files.keys()].some(k => k.startsWith(`players/${borrableId}/`)) && !idOf('borrable'), 'admin: elimina la cuenta, su carpeta y su nombre');
    r = await call('GET', '/api/leaderboard'); ok(!r.json.players.some(p => p.name === 'Borrable'), 'admin: la cuenta eliminada sale del ranking');
    r = await acall('GET', '/api/admin/overview');
    const acts = r.json.log.map(l => l.action);
    ok(['message', 'maintenance-on', 'maintenance-off', 'suspend', 'unsuspend', 'delete'].every(a => acts.includes(a)), 'admin: registro de acciones');
}

// ── Control de Rombos, cosméticos y racha al guardar (users/<nombre>/wallet.json, cosmetics.json, streak.json) ──
{
    const cami = (await call('POST', '/api/register', { name: 'Cami', password: 'secreta3' })).json.token;
    const today = new Date().toISOString().slice(0, 10), yest = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    const pet = (count, last, caredDays) => ({ name: 'Nexito', born: '2026-01-01', caredDays, streak: { count, best: count, last, shields: 1 } });
    const save = (rw) => call('PUT', '/api/state', { rewards: rw }, cami);
    // Primera vez: se acepta lo que trae (migración de cuentas existentes)
    r = await save({ rombos: 100, earned: 300, cosmetics: { owned: ['nx-gorra', 'th-oro'], equipped: { 'pet-hat': 'nx-gorra' } }, pet: pet(3, yest, 10) });
    let w = udoc('cami', 'wallet'), c = udoc('cami', 'cosmetics'), s = udoc('cami', 'streak'), rest = udoc('cami', 'rewards');
    ok(r.status === 200 && w.rombos === 100 && w.earned === 300 && w.spent === 200, 'control: wallet.json con saldo, ganado y gastado (saldo = ganado − gastado)');
    ok(c.owned.join() === 'nx-gorra' && c.equipped['pet-hat'] === 'nx-gorra' && c.acquired['nx-gorra'].via === 'migrated', 'control: cosmetics.json con lo propio, lo equipado y su origen (sin ids que no existen)');
    ok(s.streak.count === 3 && s.caredDays === 10 && rest.rombos === undefined && rest.cosmetics === undefined && rest.pet === undefined, 'control: streak.json con Nexito; rewards.json ya sin Rombos, cosméticos ni racha');
    // Rombos imposibles
    r = await save({ rombos: 50100, earned: 50300, spent: 200, cosmetics: c, pet: pet(3, yest, 10) });
    w = udoc('cami', 'wallet');
    ok(w.earned === 300 + 6000 && w.rombos === w.earned - w.spent && r.json.control.some(x => x.includes('recortados')), 'control: lo ganado sube como mucho 2× el tope diario');
    // Compra sin pagar / pagada
    r = await save({ rombos: w.rombos, earned: w.earned, spent: w.spent, cosmetics: { owned: ['nx-gorra', 'nx-corona'], equipped: { 'pet-hat': 'nx-corona' }, via: { 'nx-corona': 'shop' } }, pet: pet(3, yest, 10) });
    c = udoc('cami', 'cosmetics');
    ok(!c.owned.includes('nx-corona') && c.equipped['pet-hat'] === undefined && r.json.rewards && r.json.control.some(x => x.includes('sin pagar')), 'control: un cosmético de pago sin pagar se descarta (y no se puede equipar)');
    r = await save({ rombos: w.rombos - 900, earned: w.earned, spent: w.spent + 900, cosmetics: { owned: ['nx-gorra', 'nx-corona'], equipped: { 'pet-hat': 'nx-corona' }, via: { 'nx-corona': 'shop' } }, pet: pet(3, yest, 10) });
    c = udoc('cami', 'cosmetics'); w = udoc('cami', 'wallet');
    ok(c.owned.includes('nx-corona') && c.acquired['nx-corona'].via === 'shop' && c.equipped['pet-hat'] === 'nx-corona' && w.rombos === 6300 - 200 - 900 && !r.json.rewards, 'control: compra pagada aceptada (y sin correcciones)');
    // Premio de rango con precio: se acepta sin pagarlo; equipado en el hueco equivocado: fuera
    r = await save({ rombos: w.rombos, earned: w.earned, spent: w.spent, cosmetics: { owned: ['nx-gorra', 'nx-corona', 'fr-gold'], equipped: { 'pet-hat': 'fr-gold', frame: 'fr-gold' } }, pet: pet(3, yest, 10) });
    c = udoc('cami', 'cosmetics');
    ok(c.owned.includes('fr-gold') && c.equipped.frame === 'fr-gold' && c.equipped['pet-hat'] === undefined, 'control: premios sí; lo equipado tiene que ser de su tipo');
    // Lo gastado no baja y los cosméticos no se pierden aunque el cliente no los mande
    r = await save({ rombos: 99999, earned: w.earned, spent: 0, cosmetics: { owned: [], equipped: {} }, pet: pet(3, yest, 10) });
    w = udoc('cami', 'wallet'); c = udoc('cami', 'cosmetics');
    ok(w.spent === 1100 && w.rombos === w.earned - 1100 && c.owned.length === 3, 'control: lo gastado no baja y los cosméticos se conservan');
    // Racha: +1 por día que avanza el último día; sin fechas futuras; datos más antiguos no pisan
    r = await save({ rombos: w.rombos, earned: w.earned, spent: w.spent, cosmetics: c, pet: pet(50, today, 60) });
    s = udoc('cami', 'streak');
    ok(s.streak.count === 4 && s.caredDays === 11 && s.streak.best === 4, `control: la racha sube como mucho un día por día (${s.streak.count}, ${s.caredDays})`);
    r = await save({ rombos: w.rombos, earned: w.earned, spent: w.spent, cosmetics: c, pet: pet(9, '2099-01-01', 11) });
    s = udoc('cami', 'streak');
    ok(s.streak.count === 4 && s.streak.last === today, 'control: sin fechas futuras en la racha');
    r = await save({ rombos: w.rombos, earned: w.earned, spent: w.spent, cosmetics: c, pet: pet(1, '2026-01-05', 11) });
    s = udoc('cami', 'streak');
    ok(s.streak.count === 4 && s.streak.last === today, 'control: una racha más antigua (otro dispositivo) no pisa la guardada');
    w = udoc('cami', 'wallet');
    ok(Array.isArray(w.audit) && w.audit.length >= 4 && w.audit[0].by === 'control', 'control: registro de correcciones en wallet.json');
    r = await call('GET', '/api/session', null, cami);
    ok(r.json.data.rewards.rombos === w.rombos && r.json.data.rewards.cosmetics.owned.length === 3 && r.json.data.rewards.pet.streak.count === 4, 'session junta wallet + cosmetics + streak + rewards');
    // Ruletas: los premios sólo llegan girando en el SERVIDOR (POST /api/roulette/spin); el cliente no decide
    const base = () => ({ rombos: w.rombos, earned: w.earned, spent: w.spent, pet: pet(4, today, 11) });
    const owned = () => udoc('cami', 'cosmetics').owned;
    r = await save({ ...base(), roulette: { at: Date.now(), id: 't-criminal' }, roulettes: { 'titulos-2026-12': { n: 0, got: [] } }, cosmetics: { owned: [...c.owned, 't-criminal'], equipped: {} } });
    ok(!owned().includes('t-criminal') && r.json.control.some(x => x.includes('ruleta')), 'ruleta: premio sin giro descartado (aunque el cliente diga que giró)');
    for (const id of ['t-muy-bueno', 't-domao', 't-este-tio']) await acall('POST', '/api/admin/rewards', { name: 'cami', op: 'grant', id });
    r = await call('POST', '/api/roulette/spin', { id: 'titulos-2026-12' }, cami);
    ok(r.status === 200 && r.json.prize === 't-criminal' && owned().includes('t-criminal') && udoc('cami', 'rewards').roulettes['titulos-2026-12'].n === 1 && udoc('cami', 'cosmetics').acquired['t-criminal'].via === 'roulette', 'ruleta: gira el servidor y sólo entre lo que te falta (lo que ya tienes no cuenta)');
    ok(r.json.rewards.cosmetics.owned.includes('t-criminal'), 'ruleta: devuelve las recompensas para que la web las adopte');
    r = await call('POST', '/api/roulette/spin', { id: 'titulos-2026-12' }, cami);
    ok(r.status === 409, 'ruleta: un giro por cuenta');
    ok((await call('POST', '/api/roulette/spin', { id: 'no-existe' }, cami)).status === 404 && (await call('POST', '/api/roulette/spin', { id: 'titulos-2026-12' })).status === 401, 'ruleta: inexistente → 404 · sin sesión → 401');
    r = await save({ ...base(), roulettes: {}, cosmetics: { owned: [...c.owned], equipped: {} } });
    ok(owned().includes('t-criminal') && udoc('cami', 'rewards').roulettes['titulos-2026-12'].n === 1, 'ruleta: el giro y su premio se conservan aunque el cliente no los mande');
    r = await save({ ...base(), cosmetics: { owned: [...c.owned, 't-master-chess', 't-pixel'], equipped: {} } });
    ok(!owned().includes('t-master-chess') && !owned().includes('t-pixel'), 'títulos retirados o de Maestría: fuera');

    // ── Cosméticos en la base de datos (un archivo por tipo en cosmetics/ + cosmetics/svg/) ──
    const KF = ['frames', 'titles', 'banners', 'avatars', 'pet-hats', 'pet-glasses', 'pet-scarves', 'pet-domes'];
    const dbItems = () => KF.flatMap((n) => (files.has(`cosmetics/${n}.json`) ? readJson(`cosmetics/${n}.json`).items : []));
    ok((await call('GET', '/api/cosmetics')).status === 404, 'sin volcar: /api/cosmetics → 404 (la web usa su copia de respaldo)');
    let threw = 0; try { await localAdmin(env, 'Jefe', '/api/admin/catalog', 'POST', { catalog: { items: [] } }); } catch (e) { threw = e.status; }
    ok(threw === 409, 'sin volcar no se puede editar');
    const B = readBackup();
    const ownedBefore = owned().slice();
    threw = 0; try { await localAdmin(env, 'Jefe', '/api/admin/catalog', 'POST', { seed: true, catalog: { items: B.items.filter((x) => x.id !== 'nx-gorra'), retired: B.retired }, svg: B.svg }); } catch (e) { threw = e.message; }
    ok(/nx-gorra.*retíralo/.test(threw), 'volcado: no se puede perder un cosmético que existe');
    const sd = await localAdmin(env, 'Jefe', '/api/admin/catalog', 'POST', { seed: true, catalog: { items: B.items, retired: B.retired }, svg: B.svg });
    ok(sd[1].items === B.items.length && sd[1].svg === Object.keys(B.svg).length && dbItems().length === B.items.length && !files.has('cosmetics/catalog.json'), `volcado: ${B.items.length} cosméticos (un archivo por tipo) y ${Object.keys(B.svg).length} SVG en la base de datos`);
    ok(readJson('cosmetics/titles.json').items.every((x) => x.kind === 'title') && readJson('cosmetics/retired.json').retired['th-oro'] === 1200, 'cada tipo en su archivo (titles.json…) y los retirados en retired.json');
    ok(readJson('shop/roulettes.json').roulettes[0].id === 'titulos-2026-12' && readJson('cosmetics/titles.json').items.find((x) => x.id === 't-domao').exclusive, 'volcado: la Ruleta de títulos pasa a shop/roulettes.json (títulos exclusivos)');
    ok(files.has('cosmetics/svg/nx-gorra.svg') && Buffer.from(files.get('cosmetics/svg/nx-gorra.svg').content, 'base64').toString().startsWith('<svg'), 'cada dibujo es un archivo .svg');
    let pub = (await call('GET', '/api/cosmetics')).json;
    ok(files.has('cosmetics/bundle.json') && Object.keys(readJson('cosmetics/bundle.json').svg).length === Object.keys(B.svg).length, 'bundle.json: catálogo y dibujos juntos (1 lectura para servir la web)');
    ok(pub.version && (await call('GET', '/api/cosmetics?v=' + encodeURIComponent(pub.version))).json.unchanged === true, '?v=<versión que ya tiene la web> → { unchanged } sin descargar nada');
    ok(pub.items.length === B.items.length && pub.svg['nx-cupula-navidad'] && pub.items.find((x) => x.id === 'fr-fire').css.includes('.frame-fr-fire'), '/api/cosmetics: fichas, CSS y SVG desde la base de datos');
    r = await save({ ...base(), cosmetics: { owned: owned(), equipped: {} } });
    ok(JSON.stringify(owned()) === JSON.stringify(ownedBefore), 'los jugadores conservan sus cosméticos tras el volcado');
    // Validaciones
    const bad1 = sanitizeCatalog({ items: [{ id: 'fr-x', kind: 'frame', price: 5, css: '.avatar.frame-fr-x::after{border:1px solid red}' }, { id: 'bn-y', kind: 'frame', name: 'Y' }, { id: 'av:rw-z', kind: 'avatar', name: 'Z', image: 'javascript:alert(1)' }] });
    ok(bad1.errors.length === 3 && !bad1.catalog.items.length, 'ficha sin nombre, prefijo de otro tipo o imagen no válida → rechazada');
    ok(svgProblem('<svg><script>alert(1)</script></svg>') && svgProblem('<svg><path onclick="x()" d="M0 0"/></svg>') && svgProblem('<svg><image href="https://x.y/a.png"/></svg>') && !svgProblem(B.svg['nx-cupula-navidad']), 'SVG: fuera scripts, eventos y enlaces externos');
    ok(cssProblem('.avatar.frame-fr-x::after{x:1}', 'fr-y', 'frame') && cssProblem('.frame-fr-y::after{background:url(https://evil)}', 'fr-y', 'frame') && !cssProblem(B.items.find((x) => x.id === 'fr-mastery').css, 'fr-mastery', 'frame'), 'CSS: sólo su propia clase y sin url() externas');
    const items = B.items.map((x) => (x.id === 'nx-gorra' ? { ...x, price: 5, name: 'Gorra Nexus' } : x)).filter((x) => x.id !== 'nx-corona');
    const HAT = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" data-kind="pet-hat"><path d="M90 80h60v10H90z" fill="#f00"/></svg>';
    items.push({ id: 'fr-rubi', kind: 'frame', name: 'Rubí', price: 300, css: '.avatar.frame-fr-rubi::after { border: 3px solid #ff0044; }' },
        { id: 'av:rw-pirata', kind: 'avatar', name: 'Pirata', image: 'data:image/png;base64,iVBORw0KGgo=' },
        { id: 'nx-casco', kind: 'pet-hat', name: 'Casco', price: 200 },
        { id: 't-crack', kind: 'title', name: 'Crack', price: 100, icon: 'star', colors: ['#00ffaa', '#0066ff'] });
    threw = 0; try { await localAdmin(env, 'Jefe', '/api/admin/catalog', 'POST', { catalog: { items, retired: { ...B.retired, 'nx-corona': 77 } }, svg: { 'nx-casco': '<svg><script/></svg>' } }); } catch (e) { threw = e.status; }
    ok(threw === 400, 'SVG con script → 400');
    await localAdmin(env, 'Jefe', '/api/admin/catalog', 'POST', { note: 'prueba', catalog: { items, retired: { ...B.retired, 'nx-corona': 77 } }, svg: { 'nx-casco': HAT, 'nx-cupula-neon': null } });
    pub = (await call('GET', '/api/cosmetics')).json;
    ok(pub.items.find((x) => x.id === 'nx-gorra').price === 5 && pub.svg['nx-casco'] && !pub.svg['nx-cupula-neon'] && pub.retired['nx-corona'] === 77 && readJson('cosmetics/pet-hats.json').by === 'Jefe', 'cambios guardados en la base de datos (ficha, SVG nuevo, SVG quitado, retirado)');
    ok(!files.has('cosmetics/svg/nx-cupula-neon.svg') && files.has('cosmetics/svg/nx-casco.svg'), 'los .svg se crean y se borran en cosmetics/svg/');
    ok(pub.version && readJson('cosmetics/bundle.json').svg['nx-casco'] && !readJson('cosmetics/bundle.json').svg['nx-cupula-neon'], 'bundle.json al día tras guardar (versión nueva)');
    { const c0 = gh.state.commits; await localAdmin(env, 'Jefe', '/api/admin/catalog', 'POST', { note: 'un commit', catalog: { items: items.map((x) => (x.id === 'nx-casco' ? { ...x, price: 201 } : x)), retired: { ...B.retired, 'nx-corona': 77 } }, svg: { 'nx-casco': HAT.replace('<svg', '<svg data-v="2"') } });
      const msg = gh.repo.commits.get(gh.repo.head).message;
      ok(gh.state.commits === c0 + 1 && msg.startsWith('panel (Jefe): catalog'), `guardar el catálogo (tipo + SVG + bundle.json + registro) es UN commit (${gh.state.commits - c0}: ${msg})`);
      await localAdmin(env, 'Jefe', '/api/admin/catalog', 'POST', { note: 'vuelta', catalog: { items, retired: { ...B.retired, 'nx-corona': 77 } }, svg: { 'nx-casco': HAT } }); }
    const rb = await localAdmin(env, 'Jefe', '/api/admin/catalog/rebuild', 'POST', {});
    ok(rb[1].svg === Object.keys(readJson('cosmetics/bundle.json').svg).length && rb[1].items === items.length, 'regenerar bundle.json desde los archivos por tipo + svg/');
    gh.state.puts = [];
    await localAdmin(env, 'Jefe', '/api/admin/catalog', 'POST', { catalog: { items: items.map((x) => (x.id === 't-crack' ? { ...x, price: 120 } : x)), retired: { ...B.retired, 'nx-corona': 77 } } });
    ok(gh.state.puts.includes('cosmetics/titles.json') && !gh.state.puts.includes('cosmetics/frames.json') && !gh.state.puts.includes('cosmetics/pet-hats.json'), 'sólo se reescribe el archivo del tipo que cambia');
    const AV = 'data:image/png;base64,iVBORw0KGgoAAAA=';
    await localAdmin(env, 'Jefe', '/api/admin/catalog', 'POST', { catalog: { items: items.map((x) => (x.id === 'av:rw-crown-neon' ? { ...x, image: AV } : x.id === 'nx-gorra' ? { ...x, name: 'Gorra nueva' } : x)), retired: { ...B.retired, 'nx-corona': 77 } }, svg: { 'nx-gorra': HAT } });
    pub = (await call('GET', '/api/cosmetics')).json;
    ok(pub.items.find((x) => x.id === 'av:rw-crown-neon').image === AV && pub.svg['nx-gorra'].includes('M90 80h60') && pub.items.find((x) => x.id === 'nx-gorra').name === 'Gorra nueva', 'existentes: se cambia todo (ficha, SVG y PNG del icono)');
    // Títulos con icono SVG propio (cosmetics/svg/<id>.svg); los antiguos siguen con su icono de serie
    const TSVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2l3 7h7l-6 4 2 8-6-5-6 5 2-8-6-4h7z" fill="currentColor"/></svg>';
    const items2 = items.map((x) => (x.id === 'nx-gorra' ? { ...x, name: 'Gorra nueva' } : x.id === 'av:rw-crown-neon' ? { ...x, image: AV } : x.id === 't-crack' ? { ...x, price: 120, icon: 'star', svg: 'svg/t-crack.svg' } : x));
    threw = 0; try { await localAdmin(env, 'Jefe', '/api/admin/catalog', 'POST', { catalog: { items: items2, retired: { ...B.retired, 'nx-corona': 77 } }, svg: { 't-crack': '<svg>' + '<path d="M0 0"/>'.repeat(900) + '</svg>' } }); } catch (e) { threw = e.status; }
    ok(threw === 400, 'icono de título demasiado grande → 400');
    await localAdmin(env, 'Jefe', '/api/admin/catalog', 'POST', { catalog: { items: items2, retired: { ...B.retired, 'nx-corona': 77 } }, svg: { 't-crack': TSVG } });
    pub = (await call('GET', '/api/cosmetics')).json;
    const tc = pub.items.find((x) => x.id === 't-crack');
    ok(tc.svg === 'svg/t-crack.svg' && !tc.icon && pub.svg['t-crack'].trim() === TSVG && files.has('cosmetics/svg/t-crack.svg') && pub.items.find((x) => x.id === 't-estratega').icon, 'títulos: icono SVG propio en cosmetics/svg/ (sin icono de serie); los antiguos conservan el suyo');

    // ── Paquetes de la Tienda (shop/packs.json): 5 % de descuento por cosmético, precio calculado ──
    threw = 0; try { await localAdmin(env, 'Jefe', '/api/admin/packs', 'POST', { packs: [{ id: 'pk-malo', name: 'Malo', colors: ['#ff0000', '#0000ff'], items: ['fr-rubi', 't-domao'] }] }); } catch (e) { threw = e.message; }
    ok(/t-domao no se puede vender/.test(threw), 'paquetes: un exclusivo no puede ir en un paquete');
    threw = 0; try { await localAdmin(env, 'Jefe', '/api/admin/packs', 'POST', { packs: [{ id: 'pk-uno', name: 'Uno', colors: ['#ff0000', '#0000ff'], items: ['fr-rubi'] }] }); } catch (e) { threw = e.message; }
    ok(/de 2 a 10/.test(threw), 'paquetes: de 2 a 10 cosméticos');
    await localAdmin(env, 'Jefe', '/api/admin/packs', 'POST', { note: 'pack', packs: [{ id: 'pk-rojo', name: 'Pack rojo', colors: ['#ff0044', '#7b4dff'], items: ['fr-rubi', 't-crack', 'nx-gorra'] }] });
    pub = (await call('GET', '/api/cosmetics')).json;
    ok(readJson('shop/packs.json').packs[0].items.length === 3 && pub.packs && pub.packs[0].id === 'pk-rojo' && pub.packs[0].colors[0] === '#ff0044', 'paquetes: en shop/packs.json y en el catálogo de la web');
    const gk = (await acall('GET', '/api/admin/packs')).json;
    ok(gk.db && gk.packs.length === 1, 'paquetes: GET /api/admin/packs');
    {
        const dani = (await call('POST', '/api/register', { name: 'Dani', password: 'secreta4' })).json.token;
        const dsave = (rw) => call('PUT', '/api/state', { rewards: rw }, dani);
        await dsave({ rombos: 2000, earned: 2000, cosmetics: { owned: [], equipped: {} } });
        const pr = { 'fr-rubi': 300, 't-crack': 120, 'nx-gorra': 5 }, pay = Math.round(425 * 0.85);
        const cl = (ids) => ({ owned: ids, equipped: {}, via: Object.fromEntries(ids.map((id) => [id, 'pack'])) });
        r = await dsave({ earned: 2000, spent: pay - 1, rombos: 2000 - pay + 1, packs: [{ id: 'pk-rojo', at: Date.now() }], cosmetics: cl(Object.keys(pr)) });
        const c1 = udoc('dani', 'cosmetics'), w1 = udoc('dani', 'wallet');
        ok(!Object.keys(pr).every((id) => c1.owned.includes(id)) && !(udoc('dani', 'rewards').packs || []).length, `paquetes: pagando un Rombo menos (◆ ${pay - 1} de ${pay}) no se da el paquete`);
        const left = Object.keys(pr).filter((id) => !c1.owned.includes(id)), pay2 = Math.round(left.reduce((n, id) => n + pr[id], 0) * 0.85);
        r = await dsave({ earned: w1.earned, spent: w1.spent + pay2, rombos: w1.earned - w1.spent - pay2, packs: [{ id: 'pk-rojo', at: Date.now() }], cosmetics: cl(c1.owned.concat(left)) });
        const c2 = udoc('dani', 'cosmetics'), w2 = udoc('dani', 'wallet');
        ok(Object.keys(pr).every((id) => c2.owned.includes(id)) && udoc('dani', 'rewards').packs.some((x) => x.id === 'pk-rojo') && w2.spent === w1.spent + pay2 && c2.acquired['nx-gorra'].via, `paquetes: lo que falta con el 15 % de descuento (◆ ${pay2}) da todo y queda apuntado`);
        // Revelar el paquete nuevo: +25 Rombos una vez
        const w3 = udoc('dani', 'wallet');
        await dsave({ earned: w3.earned + 25, spent: w3.spent, rombos: w3.earned + 25 - w3.spent, packsSeen: ['pk-rojo'], packs: [{ id: 'pk-rojo', at: Date.now() }], cosmetics: cl(c2.owned) });
        ok(udoc('dani', 'wallet').earned === w3.earned + 25 && udoc('dani', 'rewards').packsSeen.join() === 'pk-rojo', 'paquetes: revelar uno nuevo da 25 Rombos y queda apuntado');
    }
    // Foto de fondo (WebP en shop/img/) y tiempo en la tienda
    {
        const WEBP = 'data:image/webp;base64,' + Buffer.from('RIFF\x1a\x00\x00\x00WEBPVP8 prueba-de-foto').toString('base64');
        const base = { id: 'pk-foto', name: 'Con foto', colors: ['#112233', '#445566'], items: ['fr-rubi', 'nx-gorra', 't-crack'] };
        threw = 0; try { await localAdmin(env, 'Jefe', '/api/admin/packs', 'POST', { packs: [{ ...base, bg: 'image' }] }); } catch (e) { threw = e.message; }
        ok(/falta la foto/.test(threw), 'paquetes: fondo con foto pero sin foto → error');
        threw = 0; try { await localAdmin(env, 'Jefe', '/api/admin/packs', 'POST', { packs: [{ ...base, startsAt: 2000, endsAt: 1000 }] }); } catch (e) { threw = e.message; }
        ok(/posterior/.test(threw), 'paquetes: la fecha en que se agota va después de la de inicio');
        threw = 0; try { await localAdmin(env, 'Jefe', '/api/admin/packs', 'POST', { packs: [{ ...base, bg: 'image' }], images: { 'pk-foto': 'data:image/png;base64,AAAA' } }); } catch (e) { threw = e.message; }
        ok(/no válida/.test(threw), 'paquetes: la foto tiene que ser WebP');
        const ends = Date.now() + 3 * 864e5;
        await localAdmin(env, 'Jefe', '/api/admin/packs', 'POST', { packs: [readJson('shop/packs.json').packs[0], { ...base, bg: 'image', items: ['nx-gorra', 'fr-rubi', 't-crack'], endsAt: ends }], images: { 'pk-foto': WEBP } });
        const sp = readJson('shop/packs.json').packs.find((p) => p.id === 'pk-foto');
        ok(sp.bg === 'image' && /^[0-9a-f]{40}$/.test(sp.img) && files.has('shop/img/pk-foto.webp') && sp.endsAt === ends && sp.items.join() === 'nx-gorra,fr-rubi,t-crack', 'paquetes: foto en shop/img/<id>.webp (img = sha), fecha de fin y orden de los cosméticos');
        pub = (await call('GET', '/api/cosmetics')).json;
        const pp = pub.packs.find((p) => p.id === 'pk-foto');
        ok(pp && pp.img === sp.img && pp.endsAt === ends && pp.bg === 'image', 'paquetes: la web recibe la foto (sha), el fondo y la fecha');
        const img = await worker.fetch(new Request(`https://api.test/api/packimg/pk-foto.webp?v=${sp.img}`), env);
        ok(img.status === 200 && img.headers.get('Content-Type') === 'image/webp' && /immutable/.test(img.headers.get('Cache-Control')), 'paquetes: GET /api/packimg/<id>.webp sirve la foto (caché larga)');
        ok((await worker.fetch(new Request('https://api.test/api/packimg/pk-rojo.webp'), env)).status === 404, 'paquetes: sin foto → 404');
        // Se guarda otra vez sin mandar la foto: se queda; con fondo de colores: se borra
        await localAdmin(env, 'Jefe', '/api/admin/packs', 'POST', { packs: readJson('shop/packs.json').packs.map((p) => (p.id === 'pk-foto' ? { ...p, name: 'Con foto 2' } : p)) });
        ok(readJson('shop/packs.json').packs.find((p) => p.id === 'pk-foto').img === sp.img && files.has('shop/img/pk-foto.webp'), 'paquetes: guardar sin tocar la foto la conserva');
        await localAdmin(env, 'Jefe', '/api/admin/packs', 'POST', { packs: readJson('shop/packs.json').packs.map((p) => (p.id === 'pk-foto' ? { ...p, bg: 'colors' } : p)) });
        ok(!readJson('shop/packs.json').packs.find((p) => p.id === 'pk-foto').img && !files.has('shop/img/pk-foto.webp'), 'paquetes: con fondo de colores la foto se borra');
        // Agotado: ya no se puede comprar
        await localAdmin(env, 'Jefe', '/api/admin/packs', 'POST', { packs: readJson('shop/packs.json').packs.map((p) => (p.id === 'pk-foto' ? { ...p, startsAt: Date.now() - 864e5 * 3, endsAt: Date.now() - 864e5 } : p)) });
        const eva = (await call('POST', '/api/register', { name: 'Eva', password: 'secreta4' })).json.token;
        await call('PUT', '/api/state', { rewards: { rombos: 2000, earned: 2000, cosmetics: { owned: [], equipped: {} } } }, eva);
        const ids = ['nx-gorra', 'fr-rubi', 't-crack'], pay = Math.round(425 * 0.85);
        await call('PUT', '/api/state', { rewards: { earned: 2000, spent: pay, rombos: 2000 - pay, packs: [{ id: 'pk-foto', at: Date.now() }], cosmetics: { owned: ids, equipped: {}, via: Object.fromEntries(ids.map((id) => [id, 'pack'])) } } }, eva);
        ok(!(udoc('eva', 'rewards').packs || []).length && /fuera de la tienda/.test(JSON.stringify(udoc('eva', 'wallet').audit || [])), 'paquetes: uno agotado no se puede comprar (queda en el registro)');
    }
    // ── Iconos de perfil de serie en la base de datos (avatars/) ──
    let av = await acall('GET', '/api/admin/avatars');
    ok(av.status === 200 && av.json.source === 'web', 'iconos: antes del volcado salen de la web');
    ok((await acall('POST', '/api/admin/avatars', { catalog: {} })).status === 409, 'iconos: sin volcar no se pueden editar');
    const mctx = { window: { Nexus: { data: {} } } }; mctx.Nexus = mctx.window.Nexus;
    vm.runInNewContext(asScript(fs.readFileSync(new URL('../assets/avatars/manifest.js', import.meta.url), 'utf8')), mctx);
    const MF = mctx.window.Nexus.data.avatars;
    const seedAv = { default: MF.default, collections: MF.collections.filter((c) => c.id !== 'recompensas'), avatars: MF.avatars.filter((a) => a.collection !== 'recompensas').map((a) => ({ id: a.id, collection: a.collection, name: a.name, tags: a.tags || [] })), retired: {} };
    r = await acall('POST', '/api/admin/avatars', { seed: true, catalog: seedAv });
    ok(r.status === 200 && readJson('avatars/catalog.json').avatars.length === seedAv.avatars.length && readJson('cosmetics/bundle.json').avatars.avatars.length === seedAv.avatars.length, `iconos: ${seedAv.avatars.length} volcados a avatars/catalog.json (y a bundle.json para la web)`);
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const cat2 = readJson('avatars/catalog.json');
    cat2.collections.push({ id: 'deportes', prefix: 'de', name: 'Deportes', accent: '#22c55e', desc: '' });
    cat2.avatars.push({ id: 'de-balon', collection: 'deportes', name: 'Balón', tags: ['fútbol'] });
    cat2.avatars = cat2.avatars.filter((a) => a.id !== 'fa-frog'); cat2.retired = { 'fa-frog': 'fa-fox' };
    cat2.avatars.find((a) => a.id === 'nx-gem').hidden = true;
    r = await acall('POST', '/api/admin/avatars', { catalog: { ...cat2, avatars: cat2.avatars.filter((a) => a.id !== 'nx-star') } });
    ok(r.status === 400 && /nx-star.*retíralo/.test(r.json.error), 'iconos: no se borra uno que existe (se retira)');
    r = await acall('POST', '/api/admin/avatars', { catalog: cat2, images: { 'de-balon': PNG, 'nx-nexo': PNG }, note: 'deportes' });
    const dbAv = readJson('avatars/catalog.json');
    ok(r.status === 200 && files.has('avatars/img/de-balon.png') && files.has('avatars/img/nx-nexo.png') && dbAv.avatars.find((a) => a.id === 'nx-nexo').img, 'iconos: PNG nuevos y cambiados en avatars/img/');
    const imgRes = await worker.fetch(new Request('https://api.test/api/avatars/de-balon.png?v=' + dbAv.avatars.find((a) => a.id === 'de-balon').img), env);
    const bytes = new Uint8Array(await imgRes.arrayBuffer());
    ok(imgRes.status === 200 && imgRes.headers.get('Content-Type') === 'image/png' && bytes[1] === 0x50 && /immutable/.test(imgRes.headers.get('Cache-Control')), 'GET /api/avatars/<id>.png sirve el PNG (caché larga)');
    r = await call('PATCH', '/api/profile', { avatar: 'de-balon' }, cami);
    ok(r.json.user && r.json.user.avatar === 'de-balon', 'iconos: los nuevos de la base de datos se pueden elegir');
    r = await call('PATCH', '/api/profile', { avatar: 'fa-frog' }, cami);
    ok(r.json.user && r.json.user.avatar === 'fa-fox', 'iconos: uno retirado pasa al que lo sustituye');
    r = await acall('POST', '/api/admin/avatars', { catalog: { ...dbAv, avatars: dbAv.avatars.map((a) => (a.id === 'nx-nexo' ? { ...a, hidden: true } : a)) } });
    ok(r.status === 400 && /por defecto/.test(r.json.error), 'iconos: el de por defecto no puede ocultarse');
    r = await acall('POST', '/api/admin/avatars', { catalog: dbAv, images: { 'nx-nexo': null } });
    ok(r.status === 200 && !files.has('avatars/img/nx-nexo.png') && !readJson('avatars/catalog.json').avatars.find((a) => a.id === 'nx-nexo').img, 'iconos: quitar el PNG propio (vuelve el de la web)');
    pub = (await call('GET', '/api/cosmetics')).json;
    ok(pub.avatars && pub.avatars.avatars.find((a) => a.id === 'de-balon').img && pub.avatars.avatars.find((a) => a.id === 'nx-gem').hidden, '/api/cosmetics lleva los iconos de la base de datos a la web');
    ok(readJson('admin.json').log.some((l) => l.action === 'catalog'), 'el cambio de catálogo queda en el registro del panel');
    const cw = udoc('cami', 'wallet'), co = owned();
    r = await save({ rombos: cw.rombos, earned: cw.earned, spent: cw.spent, pet: pet(4, today, 11), cosmetics: { owned: [...co, 'fr-rubi', 't-crack'], equipped: {} } });
    ok(!owned().includes('fr-rubi') && !owned().includes('nx-corona'), 'un cosmético nuevo de pago sin pagar no entra; uno retirado sale');
    const cw2 = udoc('cami', 'wallet');
    r = await save({ rombos: cw2.rombos - 300, earned: cw2.earned, spent: cw2.spent + 300, pet: pet(4, today, 11), cosmetics: { owned: [...owned(), 'fr-rubi'], equipped: { frame: 'fr-rubi' } } });
    ok(owned().includes('fr-rubi') && udoc('cami', 'cosmetics').equipped.frame === 'fr-rubi', 'pagado entra y queda activo (equipped) en cosmetics.json del jugador');
    r = await call('PATCH', '/api/profile', { avatar: 'rw-pirata' }, cami);
    ok(r.json.user && r.json.user.avatar === 'rw-pirata', 'los iconos nuevos son avatares válidos');
    const g = await localAdmin(env, 'Jefe', '/api/admin/rewards', 'POST', { name: 'cami', op: 'grant', id: 'nx-casco', reason: 'regalo' });
    ok(g[1].rewards.owned.some((x) => x.id === 'nx-casco'), 'panel: dar un cosmético nuevo');

    // ── Exclusivos y ocultos ──
    const cur = dbItems();
    await localAdmin(env, 'Jefe', '/api/admin/catalog', 'POST', { catalog: { items: cur.map((x) => (x.id === 'nx-auriculares' ? { ...x, exclusive: true, shop: false } : x.id === 'nx-chef' ? { ...x, shop: false } : x)), retired: readJson('cosmetics/retired.json').retired } });
    const hats = readJson('cosmetics/pet-hats.json').items;
    ok(hats.find((x) => x.id === 'nx-auriculares').exclusive && hats.find((x) => x.id === 'nx-auriculares').shop === undefined && hats.find((x) => x.id === 'nx-chef').shop === false, 'exclusivo (exclusive) y oculto (shop:false) se guardan');
    let cw3 = udoc('cami', 'wallet');
    r = await save({ rombos: cw3.rombos - 900, earned: cw3.earned, spent: cw3.spent + 900, pet: pet(4, today, 11), cosmetics: { owned: [...owned(), 'nx-auriculares', 'nx-chef'], equipped: {}, via: { 'nx-auriculares': 'shop', 'nx-chef': 'shop' } } });
    ok(!owned().includes('nx-auriculares') && !owned().includes('nx-chef'), 'un exclusivo o un oculto no se pueden comprar aunque se pague');

    // ── Ruletas configurables: premios de varios tipos, coste, giros y fechas ──
    const ro1 = { id: 'navidad', name: 'Ruleta de Navidad', items: [{ id: 'nx-auriculares', weight: 3 }, { id: 'fr-fire', weight: 1 }, { id: 'bn-oro', weight: 1 }], cost: 250, spins: 2, startsAt: 0, endsAt: Date.now() + 864e5 };
    r = await acall('POST', '/api/admin/roulettes', { roulettes: [{ ...ro1, items: [...ro1.items, { id: 'nx-nada' }] }] });
    ok(r.status === 400 && /nx-nada no existe/.test(r.json.error), 'ruletas: un premio que no existe → error');
    r = await acall('POST', '/api/admin/roulettes', { roulettes: [...readJson('shop/roulettes.json').roulettes, ro1, { ...ro1, id: 'futura', startsAt: Date.now() + 864e5, endsAt: 0 }] });
    ok(r.status === 200 && readJson('cosmetics/bundle.json').roulettes.length === 3, 'ruletas: guardadas en shop/roulettes.json (y en bundle.json para la web)');
    ok(sanitizeRoulettes({ roulettes: [{ id: 'x', name: 'X', items: [{ id: 'fr-fire' }], startsAt: 5, endsAt: 4 }] }).errors.length === 1, 'ruletas: el fin tiene que ser posterior al inicio');
    ok((await call('POST', '/api/roulette/spin', { id: 'futura' }, cami)).status === 409, 'ruletas: una programada aún no se puede girar');
    // Sin Rombos suficientes
    await acall('POST', '/api/admin/rewards', { name: 'cami', op: 'rombos', amount: -999999 });
    r = await call('POST', '/api/roulette/spin', { id: 'navidad' }, cami);
    ok(r.status === 400 && /Te faltan 250/.test(r.json.error), 'ruletas: sin Rombos no se gira');
    await acall('POST', '/api/admin/rewards', { name: 'cami', op: 'rombos', amount: 600 });
    const before = udoc('cami', 'wallet');
    const got = [];
    for (let i = 0; i < 2; i++) { r = await call('POST', '/api/roulette/spin', { id: 'navidad' }, cami); if (r.status === 200) got.push(r.json.prize); }
    const after = udoc('cami', 'wallet');
    ok(got.length === 2 && new Set(got).size === 2 && got.every((id) => owned().includes(id)) && after.spent === before.spent + 500 && after.rombos === before.rombos - 500, `ruletas: 2 giros de pago (${got.join(', ')}), sin repetir y cobrados (−500)`);
    ok(after.log[0].why.startsWith('Ruleta: Ruleta de Navidad'), 'ruletas: el cobro sale en los movimientos');
    ok((await call('POST', '/api/roulette/spin', { id: 'navidad' }, cami)).status === 409, 'ruletas: con los giros gastados no se puede girar más');
    // Un exclusivo ganado en una ruleta se conserva al guardar
    r = await save({ rombos: after.rombos, earned: after.earned, spent: after.spent, pet: pet(4, today, 11), cosmetics: { owned: [], equipped: {} } });
    ok(got.every((id) => owned().includes(id)), 'ruletas: los premios se conservan al guardar');
    const u0 = await acall('GET', '/api/admin/user?name=cami');
    ok(u0.json.rewards.roulettes.navidad.n === 2, 'panel: la ficha de la cuenta muestra sus giros');

    // ── Banners de Inicio (banners/) ──
    ok(bannerHtmlProblem('<script>x</script>') && bannerHtmlProblem('<a href="https://evil.com">x</a>') && bannerHtmlProblem('<div onclick="x()">x</div>') && bannerHtmlProblem('{{nada}}') && bannerHtmlProblem('{{#ruleta.girada}}x') && bannerHtmlProblem('<div style="position:fixed">x</div>'), 'banners: fuera scripts, eventos, enlaces externos, estilos en línea y marcadores desconocidos');
    ok(!bannerHtmlProblem('<div class="nh-slide-body" style="--c: #fff"><a class="nh-cta" href="{{reto.enlace}}" data-roulette>{{icono.play}} {{reto.titulo}}</a>{{#ruleta.gratis}}<b>gratis</b>{{/ruleta.gratis}}</div>'), 'banners: marcadores, bloques y enlaces internos válidos');
    ok(bannerCssProblem('@import url(x)') && bannerCssProblem('.a { background: url(https://x) }') && !bannerCssProblem('.nh-title { color: red } :scope { --c: #fff }'), 'banners: CSS sin @ ni url() externas');
    const bnCtx = vm.createContext({ window: {} }); bnCtx.Nexus = bnCtx.window.Nexus = {};
    vm.runInContext(fs.readFileSync(new URL('../assets/home/banners.js', import.meta.url), 'utf8'), bnCtx);
    const seedBn = bnCtx.window.NEXUS_BANNERS;
    ok(seedBn.every((b) => !bannerHtmlProblem(b.html) && !bannerCssProblem(b.css)), 'banners: los de la web (assets/home/banners.js) son válidos');
    ok((await acall('POST', '/api/admin/banners', { banners: [] })).status === 409, 'banners: sin volcar no se editan');
    r = await acall('POST', '/api/admin/banners', { seed: true, banners: seedBn });
    ok(r.status === 200 && readJson('banners/index.json').banners.length === 4 && files.has('banners/news.html') && files.has('banners/news.css') && !files.has('banners/brand.css'), 'banners: volcados (index.json + .html/.css de cada uno)');
    r = await acall('POST', '/api/admin/banners', { banners: [{ id: 'brand', html: seedBn[1].html, css: '', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>' }] });
    ok(r.status === 200 && files.has('banners/brand.svg') && readJson('cosmetics/bundle.json').banners.find((b) => b.id === 'brand').svg.includes('circle'), 'banners: SVG añadido y en bundle.json');
    ok((await acall('POST', '/api/admin/banners', { banners: [{ id: 'nuevo', html: '<b>x</b>' }] })).status === 400, 'banners: sólo se editan los que existen');
    ok((await call('GET', '/api/cosmetics')).json.banners.length === 4, '/api/cosmetics lleva los banners a la web');
    // Crear, eliminar, reordenar y desactivar banners (lista completa en order)
    const ord0 = readJson('banners/index.json').banners;
    ok((await acall('POST', '/api/admin/banners', { order: [...ord0, { id: 'nuevo', on: true }], banners: [] })).status === 400, 'banners: uno nuevo sin contenido se rechaza');
    ok((await acall('POST', '/api/admin/banners', { order: [...ord0, { id: 'Mal id', on: true }], banners: [{ id: 'Mal id', html: '<b>x</b>' }] })).status === 400, 'banners: id no válido');
    ok((await acall('POST', '/api/admin/banners', { order: [], banners: [] })).status === 400, 'banners: tiene que quedar al menos uno');
    r = await acall('POST', '/api/admin/banners', { order: [{ id: 'nuevo', on: false }, ...ord0.filter((b) => b.id !== 'news')], banners: [{ id: 'nuevo', html: '<div class="nh-slide-body"><h2 class="nh-title">{{jugador}}</h2></div>', css: '.nh-title { color: red }', svg: '' }] });
    const idx2 = readJson('banners/index.json').banners, bnd2 = readJson('cosmetics/bundle.json').banners;
    ok(r.status === 200 && idx2[0].id === 'nuevo' && idx2[0].on === false && files.has('banners/nuevo.html') && files.has('banners/nuevo.css') && bnd2.some((b) => b.id === 'nuevo'), 'banners: creado (primero y desactivado) con sus archivos y en bundle.json');
    ok(!files.has('banners/news.html') && !files.has('banners/news.css') && !idx2.some((b) => b.id === 'news') && !bnd2.some((b) => b.id === 'news') && JSON.stringify(r.json.removed) === '["news"]', 'banners: eliminado (fuera de index.json, sus archivos y bundle.json)');

    // ── Eliminar un cosmético: sale de las cuentas con reembolso del precio ACTUAL y pop-up ──
    const casco = dbItems().find((x) => x.id === 'nx-casco');
    const wb = udoc('cami', 'wallet');
    ok((await acall('POST', '/api/admin/catalog/delete', { id: 'nx-casco', confirm: 'si' })).status === 400, 'eliminar: hay que escribir BORRAR');
    r = await acall('GET', '/api/admin/catalog/owners?id=nx-casco');
    ok(r.json.count === 1 && r.json.names[0] === 'Cami', 'eliminar: cuántas cuentas lo tienen');
    r = await acall('POST', '/api/admin/catalog/delete', { id: 'nx-casco', confirm: 'BORRAR' });
    const wa = udoc('cami', 'wallet');
    ok(r.status === 200 && r.json.owners === 1 && r.json.refund === casco.price && wa.rombos === wb.rombos + casco.price && wa.earned === wb.earned + casco.price && !owned().includes('nx-casco'), `eliminar: fuera de la cuenta y +${casco.price} Rombos`);
    ok(readJson('admin.json').messages.cami.some((m) => m.title === 'Cosmético retirado' && m.body.includes(String(casco.price))) && readJson('cosmetics/retired.json').retired['nx-casco'] === 0 && !files.has('cosmetics/svg/nx-casco.svg'), 'eliminar: pop-up, id reservado (sin doble reembolso) y dibujo borrado');
    await acall('POST', '/api/admin/roulettes', { roulettes: [...readJson('shop/roulettes.json').roulettes.filter((x) => x.id !== 'futura'), { id: 'futura', name: 'F', items: [{ id: 'bn-oro' }, { id: 'fr-gold' }], startsAt: Date.now() + 864e5 }] });
    r = await acall('POST', '/api/admin/catalog/delete', { id: 'fr-gold', confirm: 'BORRAR' });
    ok(readJson('shop/roulettes.json').roulettes.find((x) => x.id === 'futura').items.every((x) => x.id !== 'fr-gold'), 'eliminar: también sale de las ruletas');
    r = await save({ rombos: wa.rombos + 5000, earned: wa.earned + 5000, spent: wa.spent, pet: pet(4, today, 11), cosmetics: { owned: [...owned(), 'nx-casco'], equipped: {} } });
    ok(!owned().includes('nx-casco'), 'eliminar: una web con datos viejos no lo recupera');

    // ── Logros editables desde el panel (achievements/catalog.json) ──
    {
        let g = await acall('GET', '/api/admin/achievements');
        const nCode = Object.keys(g.json.code).length;
        ok(g.status === 200 && !g.json.db && g.json.list.length === nCode && g.json.metrics.wins && g.json.games.tetris, `logros: antes del volcado, los ${nCode} del código (con juegos y métricas para el editor)`);
        r = await acall('POST', '/api/admin/achievements', { seed: true });
        const db0 = readJson('achievements/catalog.json');
        ok(r.status === 200 && db0.list.length === nCode && db0.list.find((a) => a.id === 'games_10').name === g.json.code.games_10.name, 'logros: volcado con los mismos ids y textos');
        ok((await acall('POST', '/api/admin/achievements', { seed: true })).status === 409, 'logros: no se vuelca dos veces');
        r = await acall('POST', '/api/admin/achievements', { list: db0.list.filter((a) => a.id !== 'games_10') });
        ok(r.status === 400 && /games_10/.test(r.json.error), 'logros: los de la web no se borran (se desactivan)');
        r = await acall('POST', '/api/admin/achievements', { list: [...db0.list, { id: 'x_sin_regla', game: 'general', name: 'Sin regla', rarity: 'rare', reward: { items: [] } }] });
        ok(r.status === 400 && /condición/.test(r.json.error), 'logros: uno nuevo necesita una condición');
        r = await acall('POST', '/api/admin/achievements', { list: [...db0.list, { id: 'x_malo', game: 'general', name: 'Malo', rarity: 'rare', rule: { kind: 'total', metric: 'wins', op: '>=', target: 3 }, reward: { items: ['fr-no-existe'] } }] });
        ok(r.status === 400 && /no existe/.test(r.json.error), 'logros: cosméticos que no existen → error');
        const edited = db0.list.map((a) => (a.id === 'games_10' ? { ...a, name: 'Diez partidas', rarity: 'legendary', reward: { rombos: 777, items: ['t-muy-bueno'] } } : a.id === 'level_5' ? { ...a, disabled: true } : a));
        edited.push({ id: 'x_ganador', game: 'general', name: 'Ganador nato', desc: 'Gana 1 partida.', icon: '🏆', rarity: 'rare', rule: { kind: 'total', metric: 'wins', op: '>=', target: 1 }, reward: { items: ['bn-comunidad'] } });
        r = await acall('POST', '/api/admin/achievements', { list: edited, note: 'pruebas' });
        const db1 = readJson('achievements/catalog.json').list;
        ok(r.status === 200 && db1.find((a) => a.id === 'games_10').reward.rombos === 777 && db1.find((a) => a.id === 'x_ganador').custom && db1.find((a) => a.id === 'level_5').disabled, 'logros: cambios, desactivar y uno nuevo con regla');
        ok((readJson('cosmetics/bundle.json').achievements || []).some((a) => a.id === 'x_ganador'), 'logros: van a bundle.json (la web los aplica)');
        g = await acall('GET', '/api/admin/achievements');
        ok(g.json.db && g.json.achItems.includes('t-muy-bueno') && g.json.achItems.includes('bn-comunidad'), 'logros: el panel ve qué cosméticos dan los logros');
        ok(readJson('admin.json').log.some((l) => l.action === 'achievements'), 'logros: el cambio queda en el registro del panel');
        // Un jugador: el desactivado no se cobra; el editado da su rareza nueva y el nuevo vale
        const lu = (await call('POST', '/api/register', { name: 'Logrera', password: 'secreta7' })).json.token;
        r = await call('POST', '/api/achievements', { ids: ['level_5', 'games_10', 'x_ganador'] }, lu);
        ok(r.status === 200 && r.json.unlocked.map((x) => x.id || x).join() === 'games_10,x_ganador' && r.json.xp === 300 + 60, `logros: desactivado rechazado; legendario editado (+300 XP) y nuevo (+60 XP) → ${r.json.xp}`);
        // Rombos a medida (777) y el título exclusivo de premio: el servidor los admite (fuera del tope diario)
        const lsave = (rw) => call('PUT', '/api/state', { rewards: rw }, lu);
        await lsave({ rombos: 0, earned: 0, cosmetics: { owned: [], equipped: {} } });
        await call('POST', '/api/achievements', { ids: ['first_game'] }, lu);
        r = await lsave({ rombos: 10 + 777 + 25, earned: 10 + 777 + 25, cosmetics: { owned: ['t-muy-bueno', 'bn-comunidad'], equipped: {}, via: { 't-muy-bueno': 'earned', 'bn-comunidad': 'earned' } } });
        const lw = udoc('logrera', 'wallet'), lc = udoc('logrera', 'cosmetics');
        ok(lc.owned.includes('t-muy-bueno') && lc.owned.includes('bn-comunidad'), 'logros: el exclusivo (aunque sea de ruleta) y el fondo de premio entran gratis a quien tiene el logro');
        // Otra cuenta sin esos logros no puede quedárselos
        const otra = (await call('POST', '/api/register', { name: 'SinLogro', password: 'secreta8' })).json.token;
        await call('PUT', '/api/state', { rewards: { rombos: 0, earned: 0, cosmetics: { owned: [], equipped: {} } } }, otra);
        await call('PUT', '/api/state', { rewards: { rombos: 0, earned: 0, cosmetics: { owned: ['t-muy-bueno'], equipped: {}, via: { 't-muy-bueno': 'earned' } } } }, otra);
        ok(!udoc('sinlogro', 'cosmetics').owned.includes('t-muy-bueno'), 'logros: quien no tiene el logro no se lleva su premio');
        ok(lw.rombos >= 10, `logros: Rombos de logro admitidos (${lw.rombos})`);
        // Vuelta atrás para el resto de pruebas
        await acall('POST', '/api/admin/achievements', { list: db0.list });
    }

    // ── Migración: base de datos con el catálogo v2 (todo en cosmetics/catalog.json) ──
    const all = dbItems(), ret = readJson('cosmetics/retired.json').retired;
    for (const n of [...KF, 'retired']) files.delete(`cosmetics/${n}.json`);
    files.delete('shop/roulettes.json');
    const v2 = { v: 2, items: all.map((x) => (['t-muy-bueno', 't-domao', 't-criminal', 't-este-tio'].includes(x.id) ? { ...x, exclusive: undefined, roulette: true, earn: true } : x)), retired: ret };
    const b64 = Buffer.from(JSON.stringify(v2)).toString('base64'); files.set('cosmetics/catalog.json', { content: b64, sha: gitSha(b64) }); blobs.set(gitSha(b64), b64);
    r = await acall('GET', '/api/admin/db');
    ok(r.json.catalog === 'v2' && !r.json.roulettes, 'migración: detecta el catálogo v2');
    r = await acall('POST', '/api/admin/catalog/migrate', {});
    ok(r.json.migrated && !files.has('cosmetics/catalog.json') && dbItems().length === all.length && readJson('shop/roulettes.json').roulettes[0].items.length === 4, 'migración: un archivo por tipo + Ruleta de títulos, sin perder cosméticos');
    ok((await acall('GET', '/api/admin/db')).json.bundleFresh, 'migración: bundle.json al día');
}

ok(readFileSync(new URL('../backend/worker.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n').includes(cosmeticsBlock().replace(/\r\n/g, '\n')), 'catálogo de cosméticos del Worker al día con src/services/rewards.js');

let n429 = 0; for (let i = 0; i < 14; i++) { const x = await worker.fetch(new Request('https://api.test/api/login', { method: 'POST', headers: { 'CF-Connecting-IP': '9.9.9.9', Origin: O }, body: JSON.stringify({ name: 'ana_01', password: 'mal' }) }), env); if (x.status === 429) n429++; }
ok(n429 > 0, 'limitador de intentos de login → 429');


// ── Retransmisor del multijugador (/rt) ──
{
    const rt = (origin, e = env) => worker.fetch(new Request('https://api.test/rt', { headers: { Upgrade: 'websocket', ...(origin ? { Origin: origin } : {}) } }), e);
    ok((await rt(O)).status === 404, '/rt sin Durable Object configurado → 404 con explicación');
    const fakeDO = { idFromName: (n) => n, get: () => ({ fetch: async () => new Response('relay', { status: 200 }) }) };
    const env2 = { ...env, RELAY: fakeDO, ALLOWED_ORIGIN: 'https://yo.github.io/arcade-nexus' };
    ok(await (await rt('https://yo.github.io', env2)).text() === 'relay', '/rt deja pasar el origen de la web (ALLOWED_ORIGIN con ruta se compara por origen)');
    ok((await rt('https://malo.example', env2)).status === 403, '/rt rechaza otros orígenes');
    ok(await (await rt('http://localhost:8080', env2)).text() === 'relay' && await (await rt('null', env2)).text() === 'relay', '/rt admite localhost y file:// para desarrollo');
    ok(topicMatch('a/+/c', 'a/b/c') && topicMatch('a/#', 'a/b/c') && !topicMatch('a/+', 'a/b/c') && !topicMatch('a/b', 'a/c'), 'comodines + y # como en MQTT');
    // Objeto con un contexto falso
    const store = new Map(), socks = new Set();
    const ctx = { acceptWebSocket: (w) => socks.add(w), getWebSockets: () => [...socks],
        storage: { list: async ({ prefix }) => new Map([...store].filter(([k]) => k.startsWith(prefix))), put: async (k, v) => store.set(k, v), delete: async (k) => store.delete(k) } };
    const mk = () => ({ out: [], a: null, serializeAttachment(v) { this.a = JSON.parse(JSON.stringify(v)); }, deserializeAttachment() { return this.a && JSON.parse(JSON.stringify(this.a)); }, send(s) { this.out.push(s); }, close() {} });
    let R = new NexusRelay(ctx, {});
    const a = mk(), b = mk(); R.accept(a); R.accept(b);
    const T = 'nexusarcade/pong/v1/rooms/ABCDE';
    await R.webSocketMessage(a, JSON.stringify({ op: 'will', t: T, p: '', r: 1 }));
    await R.webSocketMessage(a, JSON.stringify({ op: 'pub', t: T, p: '{"_m":"x.1","code":"ABCDE"}', r: 1 }));
    await R.webSocketMessage(b, JSON.stringify({ op: 'sub', f: 'nexusarcade/pong/v1/rooms/+' }));
    ok(b.out.length === 1 && JSON.parse(b.out[0]).r === 1, 'retenido entregado al suscribirse');
    await R.webSocketMessage(a, JSON.stringify({ op: 'pub', t: T, p: '{"_m":"x.2"}' }));
    ok(b.out.length === 2 && JSON.parse(b.out[1]).r === 0, 'mensaje en vivo a los suscritos');
    await R.webSocketMessage(a, JSON.stringify({ op: 'pub', t: 'otra/cosa', p: 'x' }));
    await R.webSocketMessage(b, JSON.stringify({ op: 'sub', f: '#' }));
    await R.webSocketMessage(a, JSON.stringify({ op: 'pub', t: T, p: 'x'.repeat(RELAY.MAX_MSG) }));
    ok(b.out.length === 2, 'temas ajenos al juego, suscripciones a todo y mensajes enormes se ignoran');
    // Retenidos: sobreviven a la «hibernación» y no se reescriben en disco en cada refresco
    const w0 = store.get('r:' + T).w;
    await R.webSocketMessage(a, JSON.stringify({ op: 'pub', t: T, p: '{"_m":"x.3","code":"ABCDE"}', r: 1 }));
    ok(store.get('r:' + T).w === w0, 'refrescar una sala igual no escribe en disco');
    R = new NexusRelay(ctx, {});
    const c = mk(); R.accept(c);
    await R.webSocketMessage(c, JSON.stringify({ op: 'sub', f: T }));
    ok(c.out.length === 1, 'tras hibernar, los retenidos se recuperan del almacenamiento');
    // Último deseo: si el anfitrión se cae, se borra su sala; si se despide («bye»), no
    await R.webSocketClose(a, 1006);
    ok(!store.has('r:' + T) && R.retained && !R.retained.has(T), 'al caerse la conexión se cumple el último deseo (borra la sala)');
    const d = mk(); R.accept(d);
    await R.webSocketMessage(d, JSON.stringify({ op: 'will', t: T, p: '', r: 1 }));
    await R.webSocketMessage(d, JSON.stringify({ op: 'pub', t: T, p: '{"k":1}', r: 1 }));
    await R.webSocketMessage(d, JSON.stringify({ op: 'bye' }));
    await R.webSocketClose(d, 1000);
    ok(store.has('r:' + T), 'cierre limpio («bye»): no se dispara el último deseo');
    // Límite de mensajes por segundo
    const e = mk(); R.accept(e); const f = mk(); R.accept(f);
    await R.webSocketMessage(f, JSON.stringify({ op: 'sub', f: 'nexusarcade/x/v1/g/1' }));
    for (let i = 0; i < RELAY.RATE + 30; i++) await R.webSocketMessage(e, JSON.stringify({ op: 'pub', t: 'nexusarcade/x/v1/g/1', p: '{}' }));
    ok(f.out.length === RELAY.RATE, `límite de ${RELAY.RATE} mensajes por segundo y conexión`);
}

// ── Recuperar contraseña ────────────────────────────────────
{
    let r = await call('POST', '/api/register', { name: 'Olvido', password: 'primera1' });
    const code1 = r.json.recoveryCode, t0 = r.json.token;
    ok(r.status === 201 && /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/.test(code1) && r.json.user.recovery === true, 'registro: devuelve un código de recuperación (XXXX-XXXX-XXXX-XXXX)');
    const acc = () => udoc('olvido', 'account');
    ok(acc().recovery && acc().recovery.hash && !JSON.stringify(acc()).includes(code1.replace(/-/g, '')), 'account.json guarda sólo el hash del código');
    r = await call('POST', '/api/recover', { name: 'olvido', code: 'AAAA-BBBB-CCCC-DDDD', password: 'nueva123' });
    ok(r.status === 401 && r.json.code === 'bad_recovery', 'código incorrecto → 401');
    r = await call('POST', '/api/recover', { name: 'nadie', code: code1, password: 'nueva123' }); ok(r.status === 401, 'usuario inexistente → 401 (mismo mensaje)');
    r = await call('POST', '/api/recover', { name: 'olvido', code: code1, password: '123' }); ok(r.status === 400, 'contraseña nueva corta → 400');
    r = await call('POST', '/api/recover', { name: 'OLVIDO', code: code1.toLowerCase().replace(/-/g, ' '), password: 'nueva123' });
    const code2 = r.json && r.json.recoveryCode;
    ok(r.status === 200 && r.json.token && code2 && code2 !== code1 && r.json.via === 'recovery', 'código correcto (minúsculas/espacios): cambia la contraseña, entra y da un código nuevo');
    ok((await call('GET', '/api/session', null, t0)).status === 401, 'las sesiones anteriores se cierran');
    ok((await call('POST', '/api/login', { name: 'olvido', password: 'primera1' })).status === 401 && (await call('POST', '/api/login', { name: 'olvido', password: 'nueva123' })).status === 200, 'vale la contraseña nueva y no la vieja');
    ok((await call('POST', '/api/recover', { name: 'olvido', code: code1, password: 'otra1234' })).status === 401, 'un código ya usado no vuelve a valer');
    // Nuevo código desde el perfil
    const t1 = (await call('POST', '/api/login', { name: 'olvido', password: 'nueva123' })).json.token;
    ok((await call('POST', '/api/recovery', { password: 'mal' }, t1)).status === 401, 'nuevo código: contraseña incorrecta → 401');
    r = await call('POST', '/api/recovery', { password: 'nueva123' }, t1);
    const code3 = r.json.recoveryCode;
    ok(r.status === 200 && code3 && code3 !== code2 && (await call('POST', '/api/recover', { name: 'olvido', code: code2, password: 'otra1234' })).status === 401, 'nuevo código desde el perfil: el anterior deja de valer');
    // Cuenta antigua sin código + código temporal del administrador
    { const path = `${pdir('olvido')}/account.json`, a = readJson(path); delete a.recovery; files.set(path, { ...files.get(path), content: Buffer.from(JSON.stringify(a)).toString('base64') }); }
    r = await acall('POST', '/api/admin/reset-code', { name: 'olvido' });
    ok(r.status === 200 && /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(r.json.code) && r.json.exp > Date.now(), 'panel: genera un código temporal (24 h)');
    const tmp = r.json.code;
    r = await acall('GET', '/api/admin/user?name=olvido'); ok(r.json.account.reset && r.json.account.reset.exp && !JSON.stringify(r.json).includes('"hash"'), 'panel: ve que hay código temporal, sin hashes');
    r = await call('POST', '/api/recover', { name: 'olvido', code: tmp, password: 'temporal1' });
    ok(r.status === 200 && r.json.via === 'temporal' && r.json.recoveryCode && r.json.user.recovery, 'código temporal: cambia la contraseña y crea un código de recuperación');
    ok(!acc().reset && (await call('POST', '/api/recover', { name: 'olvido', code: tmp, password: 'otra1234' })).status === 401, 'el código temporal es de un solo uso');
    // Reloj inyectable (setSystem): un código temporal caduca a las 24 h
    r = await acall('POST', '/api/admin/reset-code', { name: 'olvido' }); const tmpOld = r.json.code;
    setSystem({ now: () => Date.now() + 25 * 3600e3 });
    ok((await call('POST', '/api/recover', { name: 'olvido', code: tmpOld, password: 'otra1234' })).status === 401, 'reloj inyectado: el código temporal caduca a las 24 h');
    setSystem();
    r = await acall('POST', '/api/admin/reset-code', { name: 'olvido' }); const tmp2 = r.json.code;
    await acall('POST', '/api/admin/reset-code/cancel', { name: 'olvido' });
    ok((await call('POST', '/api/recover', { name: 'olvido', code: tmp2, password: 'otra1234' })).status === 401, 'código temporal anulado → ya no vale');
}

console.log(bad ? `\nFALLOS: ${bad}` : '\nRESULT: OK'); process.exit(bad ? 1 : 0);
