/* ============================================================
   NEXUS ARCADE · namespace.js
   Registro de la aplicación (fase 5b): un módulo ES, NO un global.
   Cada módulo lo importa (import { Nexus } from '…/core/namespace.js')
   y publica en él lo suyo; src/main.js es la raíz de composición que
   los carga en orden. Los juegos no lo usan para llegar a los
   servicios: reciben su contexto (games/sdk.js).
   ============================================================ */
export const Nexus = {
    VERSION: '2.0.0',
    core: {},             // utilidades de bajo nivel (storage, eventos, hash…)
    services: {},         // lógica de negocio (usuarios, progreso, logros…)
    ui: { pages: {} },    // componentes de interfaz y páginas
    model: {},            // almacenes observables (src/model)
    controllers: {},      // casos de uso de la interfaz (src/controllers)
    games: {},            // registro y módulos de juegos
    data: {}              // datos de serie (iconos de perfil)
};
export default Nexus;
