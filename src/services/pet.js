/* ============================================================
   NEXUS ARCADE · services/pet.js — Nexito, la mascota de racha
   Una sola racha diaria: un día cuenta con sólo ENTRAR en la web
   (al iniciar sesión o al volver a la pestaña). Si pasa un día
   entero sin entrar, la racha vuelve a empezar. Hitos con premio.
   Nexito no tiene estados ni necesidades: siempre es igual (se
   personaliza con el sombrero, el accesorio, la ropa y la cúpula).
   Estado en data.rewards.pet (ver core/schema.js · petData).
   ============================================================ */
import { Nexus } from '../core/namespace.js';
(function () {
    'use strict';

    const { dayKey } = Nexus.util;
    const U = () => Nexus.services.users;
    const RW = () => Nexus.services.rewards;
    const A = () => Nexus.services.achievements;

    const NAME_RE = /^[\p{L}\p{N} _-]{2,16}$/u;
    const MILESTONES = [
        { days: 3, rombos: 60 },
        { days: 7, rombos: 200, items: ['nx-bufanda'] },
        { days: 14, rombos: 400 },
        { days: 30, rombos: 1000, items: ['nx-cupula-estrellas'] },
        { days: 100, items: ['fr-nexito'] },
        { days: 365, items: ['av:rw-nexito', 'nx-cupula-leyenda'] }
    ];
    const SLOTS = { 'pet-hat': 'Sombrero', 'pet-glasses': 'Accesorio', 'pet-scarf': 'Ropa', 'pet-dome': 'Cúpula' };
    // Frases del bocadillo: siempre en positivo
    const LINES = ['¡Vamos a jugar un rato!', '¿A qué jugamos hoy?', '¡Eres mi jugador favorito!', '¡Qué bien que hayas venido!',
        'Me apetece probar algo nuevo.', '¿Otra partida? ¡Venga!', '¡Un día más juntos!', '¡Hoy estoy a tope!'];

    const addDays = (k, n) => { const [y, m, d] = k.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n)); };
    const emit = (n, p) => Nexus.bus.emit(n, p || {});
    // Reloj: hora del servidor cuando la hay (core/backend.js fija el desfase)
    const clock = Nexus.clock;

    const Pet = {
        MILESTONES, SLOTS,

        now() { return clock.now(); },
        data() { const r = RW() && RW().data(); return r ? r.pet : null; },

        /**
         * Visita: el día de hoy cuenta para la racha. Si el último día contado fue ayer, la racha sigue;
         * si fue antes, vuelve a empezar en 1. Devuelve { count, prizes } la primera vez del día, si no null.
         */
        visit(now = this.now()) {
            const p = this.data(); if (!p) return null;
            const st = p.streak, today = dayKey(now);
            if (st.last >= today) return null;
            const lost = st.last && st.last !== addDays(today, -1) ? st.count : 0;
            st.count = st.last === addDays(today, -1) ? st.count + 1 : 1;
            st.last = today;
            st.best = Math.max(st.best, st.count);
            p.caredDays++;
            const h = new Date(now).getHours();
            if (h < 5) p.stats.nightVisits++;
            if (lost > 0) emit('pet:broken', { lost });
            const prizes = this._milestone(st.count);
            emit('pet:cared', { count: st.count, prizes });
            this._checkAch(now);
            return { count: st.count, prizes };
        },
        _milestone(count) {
            const m = MILESTONES.find(x => x.days === count), p = this.data();
            if (!m || p.streak.milestones.includes(count)) return null;
            p.streak.milestones.push(count);
            const got = [];
            if (m.rombos) { const n = RW().earn(m.rombos, `Racha de Nexito: ${count} días`, { double: false }); got.push({ kind: 'rombos', n, name: `${m.rombos} Rombos` }); }
            (m.items || []).forEach(id => { const it = RW().grant(id, `Racha de Nexito: ${count} días`); if (it) got.push(it); });
            emit('pet:milestone', { days: count, got });
            return got;
        },

        // ── Vestir ──────────────────────────────────────────
        outfit() { const o = {}; Object.keys(SLOTS).forEach(k => { o[k] = RW() ? RW().equipped(k) : ''; }); return o; },
        equip(slot, id) { return !!(SLOTS[slot] && RW().equip(slot, id)); },

        /** Caricia (tocar a Nexito en su página). */
        poke(now = this.now()) {
            const p = this.data(); if (!p) return;
            p.stats.pokes++;
            U().saveData(); this._checkAch(now);
        },

        // ── Estado ──────────────────────────────────────────
        nextMilestone() { const st = (this.data() || {}).streak || { count: 0 }; return MILESTONES.find(m => m.days > st.count) || null; },
        /** Frase del bocadillo: cambia cada media hora. */
        line(now = this.now()) { return LINES[Math.floor(now / 18e5) % LINES.length]; },
        /** ¿Ya contó el día de hoy? */
        visitedToday(now = this.now()) { const p = this.data(); return !!(p && p.streak.last === dayKey(now)); },
        streak() { const p = this.data(); return p ? p.streak : null; },
        name() { const p = this.data(); return (p && p.name) || 'Nexito'; },
        rename(name) {
            const v = String(name || '').trim();
            if (!NAME_RE.test(v)) return { ok: false, error: 'Entre 2 y 16 letras, números, espacios, guiones o guiones bajos.' };
            this.data().name = v; U().saveData(); emit('pet:change', { kind: 'name' }); return { ok: true };
        },
        setHidden(v) { const p = this.data(); p.hidden = !!v; U().saveData(); emit('pet:change', { kind: 'hidden' }); },
        setAlerts(v) { const p = this.data(); p.noAlerts = !v; U().saveData(); },
        isHidden() { const p = this.data(); return !!(p && p.hidden); },

        _checkAch(now = this.now()) { if (A()) A().check({ game: 'nexito', mode: 'pet', at: now }); },

        /** Al iniciar sesión y al volver a la pestaña: cuenta la visita de hoy. */
        sync() {
            if (!this.data()) return;
            const r = this.visit();
            if (r) U().saveData();
            emit('pet:change', { kind: 'sync' });
        }
    };

    Nexus.services.pet = Pet;
    Nexus.bus.on('user:login', () => setTimeout(() => Pet.sync(), 0));
    const active = () => U() && U().isLoggedIn && U().isLoggedIn();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && active()) Pet.sync(); });
    // Con la pestaña abierta al cambiar de día: el nuevo día cuenta igual
    setInterval(() => { if (document.visibilityState === 'visible' && active() && Pet.data() && !Pet.visitedToday()) Pet.sync(); }, 60e3);
})();
