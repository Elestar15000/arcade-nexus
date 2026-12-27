/* ============================================================
   NEXUS ARCADE · main.js
   Punto de entrada ÚNICO de la web (fase 5b): un módulo ES que importa
   el resto, por capas. No hay ningún objeto global: el registro Nexus
   (core/namespace.js) se importa donde hace falta.
     core/        utilidades y acceso al servidor
     services/    lógica de la aplicación en el cliente
     model/       almacenes observables (estado que pintan las vistas)
     controllers/ casos de uso de la interfaz (sesión, partida…)
     ui/          vistas: componentes y páginas
     games/       catálogo de juegos (fichas); el código de cada juego
                  se descarga al abrirlo (games/catalog.js → import())
   ============================================================ */
// Núcleo
import './core/namespace.js';
import './core/clock.js';
import './core/domain.js';
import './core/utils.js';
import './ui/icons.js';
import './core/events.js';
import './core/storage.js';
import './core/hash.js';
import './core/schema.js';
import './core/audio.js';
import './core/backend.js';
import './core/net.js';

// Servicios (y sus datos de serie)
import '../assets/avatars/manifest.js';
import './services/avatars.js';
import './services/settings.js';
import './services/users.js';
import './services/progress.js';
import './services/achievements.js';
import '../assets/cosmetics/catalog.js';
import './services/rewards.js';
import './services/pet.js';
import './services/leaderboard.js';
import './services/notices.js';

// Vistas
import './ui/toast.js';
import './ui/celebrate.js';
import './ui/art.js';
import './ui/pack-card.js';
import './ui/nexito.js';
import './ui/modal.js';
import './ui/fx.js';
import './ui/particles.js';
import './ui/avatar.js';
import './ui/avatar-picker.js';
import './ui/components.js';
import './ui/game-settings.js';
import './ui/game-bar.js';
import './ui/launcher.js';
import './ui/sidebar.js';
import './ui/router.js';
import './ui/auth.js';
import './ui/brand.js';
import '../assets/home/banners.js';
import './ui/banners.js';
import './ui/pages/home.js';
import './ui/pages/library.js';
import './ui/pages/info.js';
import './ui/pages/achievements.js';
import './ui/pages/cosmetics.js';
import './ui/pages/pet.js';
import './ui/pages/rankings.js';
import './ui/pages/stats.js';
import './ui/pages/profile.js';
import './ui/pages/settings.js';
import './ui/legal.js';

// Juegos: fichas y logros (el código de cada uno, bajo demanda)
import './games/registry.js';
import './games/collections.js';
import './games/catalog.js';

// Modelo y controladores
import './model/stores.js';
import './controllers/session.js';
import './controllers/game-session.js';

// Arranque (raíz de composición)
import { Nexus } from './core/namespace.js';
import { boot } from './app.js';

// Pruebas automáticas: con window.NEXUS_DEBUG (lo pone el navegador de pruebas antes de cargar la página) el registro se
// expone como window.Nexus para inspeccionarlo y el código de todos los juegos se trae antes de arrancar (las pruebas
// montan los juegos y miran sus piezas al momento). NEXUS_LAZY deja la carga bajo demanda, como en uso normal.
// En uso normal no hay ningún global y cada juego se descarga al abrirlo.
let ready = Promise.resolve();
if (window.NEXUS_DEBUG === true) {
    window.Nexus = Nexus;
    if (window.NEXUS_LAZY !== true) ready = Promise.all(Nexus.games.registry.available().map((g) => g.load())).catch((e) => console.error(e));
}
ready.then(boot);
