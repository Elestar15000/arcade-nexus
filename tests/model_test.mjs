// Cliente MVC (fase 5b): almacenes del modelo y contrato de los juegos (sdk), sin navegador.   node tests/model_test.mjs
import { createStore } from '../src/model/store.js';
import { Nexus } from '../src/core/namespace.js';
import '../src/model/stores.js';
import { arcade, bindContext, definePlugin } from '../src/games/sdk.js';

let bad = 0;
const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const throws = (fn) => { try { fn(); return false; } catch (e) { return true; } };

// ── createStore ──
{
    const s = createStore('t', { n: 0, list: [1] }, (st, e) => e.type === 'add' ? { ...st, n: st.n + e.by } : st);
    const seen = [];
    const off = s.subscribe((now, prev) => seen.push([prev.n, now.n]));
    check(Object.isFrozen(s.get()) && Object.isFrozen(s.get().list), 'el estado está congelado (sólo lectura por fuera)');
    check(throws(() => { 'use strict'; s.get().n = 5; }) && s.get().n === 0, 'no se puede cambiar desde fuera');
    s.apply({ type: 'add', by: 2 }); s.apply({ type: 'otro' });
    check(s.get().n === 2 && seen.length === 1 && seen[0][0] === 0 && seen[0][1] === 2, 'apply cambia el estado y avisa sólo si cambia');
    off(); s.apply({ type: 'add', by: 1 });
    check(seen.length === 1 && s.get().n === 3, 'darse de baja deja de avisar');
    const t = createStore('t2', { x: 1 }, (st) => ({ ...st }));
    let calls = 0; t.subscribe(() => { calls++; throw new Error('vista rota'); }); t.subscribe(() => calls++);
    const err = console.error; console.error = () => {}; t.apply({}); console.error = err;
    check(calls === 2, 'una vista que falla no impide avisar a las demás');
}

// ── Almacenes de la aplicación ──
{
    const { session, progress, wallet } = Nexus.model;
    check(session && progress && wallet, 'existen los almacenes session, progress y wallet');
    session.apply({ type: 'login', user: { id: 'u1', name: 'Ana', avatar: 'nx-a', token: 'secreto', email: 'x' } });
    check(session.get().user.name === 'Ana' && !('token' in session.get().user) && !('email' in session.get().user), 'la sesión sólo guarda lo público de la cuenta');
    const before = session.get();
    session.apply({ type: 'user', user: { id: 'u1', name: 'Ana', avatar: 'nx-a' } });
    check(session.get() === before, 'los mismos datos no generan un cambio');
    session.apply({ type: 'sync', state: 'syncing' });
    check(session.get().sync === 'syncing' && session.get().user === before.user, 'el estado del guardado cambia sin tocar la cuenta');
    session.apply({ type: 'look', look: { title: 't-x', frame: 'fr-gold' } });
    check(session.get().look.title === 't-x' && session.get().look.banner === '', 'lo que lleva puesto (título, marco, fondo)');
    progress.apply({ type: 'level', level: { level: 4, xp: 120, next: 300, pct: 40, rank: { name: 'Plata', icon: '🥈', extra: 1 } } });
    check(progress.get().level === 4 && progress.get().rank.name === 'Plata' && !('extra' in progress.get().rank), 'nivel, XP y rango');
    wallet.apply({ type: 'balance', balance: 250 }); wallet.apply({ type: 'balance', balance: NaN });
    check(wallet.get().balance === 250, 'Rombos (y se ignora un saldo no válido)');
    session.apply({ type: 'logout' }); progress.apply({ type: 'reset' }); wallet.apply({ type: 'reset' });
    check(session.get().user === null && session.get().look === null && progress.get().level === 1 && wallet.get().balance === 0, 'al cerrar sesión todo vuelve al principio');
}

// ── Contrato de los juegos ──
{
    check(throws(() => arcade.finish({})), 'sin partida montada el contexto no deja registrar nada');
    check(arcade.player() === null && arcade.data() === null, 'sin contexto: sin jugador ni datos (no falla)');
    const log = [];
    const host = {
        gameId: 'g', finish: (r) => (log.push(['finish', r]), { xp: 5 }), stats: (g) => ({ g }), modeStats: () => ({}), level: () => ({ level: 2 }),
        player: () => ({ id: 'u1' }), identity: () => ({ name: 'Ana' }), data: () => ({ saves: {} }), save: () => log.push(['save']),
        on: (e, fn) => { log.push(['on', e]); return () => log.push(['off', e]); }, emit: (e) => log.push(['emit', e]),
        settings: { get: (k) => k === 'a', set() {}, getUI: (k, d) => d, setUI() {}, betaOn: () => false, betaUnlocked: () => true, BETA: [{ id: 'b' }] },
        audio: { play: (n) => log.push(['audio', n]) }, net: { id: 'net' }, leaderboard: { id: 'lb' },
        local: { get: (k, d) => d, set() {}, remove() {} }
    };
    bindContext(host);
    check(arcade.gameId === 'g' && arcade.finish({ won: true }).xp === 5 && log[0][0] === 'finish', 'el contexto delega en el de la partida');
    check(arcade.settings.get('a') === true && arcade.settings.BETA.length === 1 && arcade.settings.betaUnlocked('b'), 'ajustes del juego');
    arcade.audio.play('click');
    check(arcade.net.id === 'net' && arcade.leaderboard.id === 'lb' && log.some((l) => l[0] === 'audio'), 'audio, red y ranking');
    check(arcade.local.get('x', 7) === 7 && arcade.stats('z').g === 'z' && arcade.level().level === 2, 'almacén local, estadísticas y nivel');
    const off = arcade.on('settings:change', () => {}); off();
    check(log.some((l) => l[0] === 'on') && log.some((l) => l[0] === 'off'), 'suscripciones con baja');
    const p = definePlugin({ a: (root, ctx) => ({ root, ctx }), b: () => ({}) });
    check(Object.isFrozen(p) && p.ids.join() === 'a,b' && p.mount('a', 'R').root === 'R' && p.mount('a', 'R').ctx === arcade, 'definePlugin: ids y montaje (el contexto por defecto es arcade)');
    check(throws(() => p.mount('c', 'R')) && throws(() => definePlugin({})), 'un juego que el archivo no trae, o un archivo sin juegos, es un error');
}

console.log(bad ? `\nFALLOS: ${bad}` : '\nRESULT: OK'); process.exit(bad ? 1 : 0);
