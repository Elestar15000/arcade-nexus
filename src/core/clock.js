/* ============================================================
   NEXUS ARCADE · core/clock.js
   Reloj y aleatoriedad de la aplicación (puertos Clock y RandomSource).
   Todo lo que dependa de "qué día es" o de un sorteo usa esto en vez de
   Date.now() / new Date() / Math.random(), para que:
     · la hora del servidor corrija un reloj del dispositivo adelantado
       (core/backend.js fija `offset` con la cabecera Date), y
     · las pruebas fijen la fecha y la semilla (window.NEXUS_TEST_CLOCK).
   Las animaciones y los bucles de los juegos siguen usando el reloj del
   navegador: no es lógica de negocio.

   Pruebas:  window.NEXUS_TEST_CLOCK = { at: '2026-03-02T10:00:00', seed: 42 }
             (antes de cargar la página; el tiempo avanza desde esa fecha)
   ============================================================ */
import { Nexus } from './namespace.js';
(function () {
    'use strict';

    const test = (typeof window !== 'undefined' && window.NEXUS_TEST_CLOCK) || null;
    const start = Date.now();
    const base = test && test.at !== undefined ? (typeof test.at === 'number' ? test.at : Date.parse(test.at)) : null;

    /** Generador determinista (mulberry32) para las pruebas. */
    function seeded(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    const rand = test && test.seed !== undefined ? seeded(Number(test.seed) || 1) : Math.random;

    const Clock = {
        /** Desfase con la hora del servidor (ms); lo fija core/backend.js. */
        offset: 0,
        /** true si una prueba ha fijado la fecha. */
        fixed: base !== null && !isNaN(base),
        /** Milisegundos «de verdad» para la aplicación. */
        now() { return (this.fixed ? base + (Date.now() - start) : Date.now()) + this.offset; },
        /** Date de ahora. */
        date() { return new Date(this.now()); },
        /** Número aleatorio en [0, 1). */
        random() { return rand(); }
    };

    // pet.js y backend.js usaban un reloj mínimo: se conserva su contrato (offset + now()).
    Nexus.clock = Clock;
})();
