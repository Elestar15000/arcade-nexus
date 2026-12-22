/* ============================================================
   NEXUS ARCADE · model/store.js
   Almacén observable (fase 5b, Observador). Por fuera es de sólo
   lectura: get() da una copia congelada del estado, subscribe(fn)
   avisa de cada cambio y sólo cambia con apply(evento), que llaman
   los controladores. Cada almacén tiene su función reduce(estado,
   evento) → estado nuevo (sin efectos: no llama a nadie).
   ============================================================ */
const freeze = (o) => {
    if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const k of Object.keys(o)) freeze(o[k]); }
    return o;
};

export function createStore(name, initial, reduce) {
    let state = freeze(initial);
    const subs = new Set();
    return Object.freeze({
        name,
        get: () => state,
        /** fn(estado, anterior) en cada cambio. Devuelve la función para darse de baja. */
        subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
        /** Aplica un evento { type, … }. Sólo lo llaman los controladores. */
        apply(event) {
            const next = reduce(state, event);
            if (next === state || next === undefined) return state;
            const prev = state;
            state = freeze(next);
            for (const fn of Array.from(subs)) {
                try { fn(state, prev); } catch (e) { console.error(`[${name}]`, e); }
            }
            return state;
        }
    });
}
