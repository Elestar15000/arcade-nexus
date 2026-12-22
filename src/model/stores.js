/* ============================================================
   NEXUS ARCADE · model/stores.js
   El MODELO del cliente: el estado que pintan las vistas, en
   almacenes observables (Nexus.model.*). Los rellenan los
   controladores con lo que dicen los servicios y el servidor; las
   vistas sólo leen y se suscriben.
     session   cuenta abierta (datos públicos), lo que lleva puesto (título, marco, fondo) y estado del guardado
     progress  nivel, XP y rango
     wallet    Rombos
   (El estado de una partida en curso es del propio juego.)
   ============================================================ */
import { Nexus } from '../core/namespace.js';
import { createStore } from './store.js';

const pickUser = (u) => (u ? { id: u.id, name: u.name, avatar: u.avatar, color: u.color || '', role: u.role || '' } : null);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

Nexus.model.session = createStore('session', { user: null, sync: 'idle', look: null }, (s, e) => {
    switch (e.type) {
        case 'login': case 'user': { const user = pickUser(e.user); return same(user, s.user) ? s : { ...s, user }; }
        case 'look': { const look = e.look ? { title: e.look.title || '', frame: e.look.frame || '', banner: e.look.banner || '' } : null; return same(look, s.look) ? s : { ...s, look }; }
        case 'logout': return { user: null, sync: 'idle', look: null };
        case 'sync': return e.state === s.sync ? s : { ...s, sync: e.state };
        default: return s;
    }
});

Nexus.model.progress = createStore('progress', { level: 1, xp: 0, next: 0, pct: 0, rank: null }, (s, e) => {
    if (e.type === 'reset') return { level: 1, xp: 0, next: 0, pct: 0, rank: null };
    if (e.type !== 'level' || !e.level) return s;
    const L = e.level, next = { level: L.level, xp: L.xp, next: L.next, pct: L.pct, rank: L.rank ? { name: L.rank.name, icon: L.rank.icon } : null };
    return same(next, s) ? s : next;
});

Nexus.model.wallet = createStore('wallet', { balance: 0 }, (s, e) => {
    if (e.type === 'reset') return { balance: 0 };
    if (e.type !== 'balance' || !Number.isFinite(e.balance) || e.balance === s.balance) return s;
    return { balance: e.balance };
});
