/* ============================================================
   NEXUS ARCADE · controllers/session.js
   SessionController (AuthController de la auditoría): inicio de
   sesión, registro, recuperar la contraseña y cerrar sesión. Las
   vistas (ui/auth.js, el menú de la cuenta…) le piden las acciones;
   él llama al servicio de cuentas y mantiene al día el modelo
   (session, progress, wallet) con lo que pasa en los servicios.
   ============================================================ */
import { Nexus } from '../core/namespace.js';
import '../model/stores.js';

const S = Nexus.services, M = Nexus.model, bus = Nexus.bus;
const users = () => S.users;

/** Pasa al modelo el estado actual de los servicios (Adaptador: eventos de los servicios → eventos del modelo). */
function refresh() {
    const u = users() && users().current();
    if (!u) { M.session.apply({ type: 'logout' }); M.progress.apply({ type: 'reset' }); M.wallet.apply({ type: 'reset' }); return; }
    M.session.apply({ type: 'user', user: u });
    M.session.apply({ type: 'sync', state: users().sync });
    try { M.progress.apply({ type: 'level', level: S.progress.level() }); } catch (e) { /* sin datos aún */ }
    try { if (S.rewards) M.wallet.apply({ type: 'balance', balance: S.rewards.balance() }); } catch (e) { /* sin datos aún */ }
    try {
        const RW = S.rewards;
        if (RW && RW.data()) M.session.apply({ type: 'look', look: { title: RW.equipped('title'), frame: RW.equipped('frame'), banner: RW.equipped('banner') } });
    } catch (e) { /* sin datos aún */ }
}

bus.on('user:login', () => { M.session.apply({ type: 'login', user: users().current() }); refresh(); });
bus.on('user:update', refresh);
bus.on('progress:update', refresh);
bus.on('rewards:change', refresh);
bus.on('sync:state', (state) => M.session.apply({ type: 'sync', state }));
bus.on('user:logout', refresh);
// Antes de cerrar la sesión se desmonta la página abierta (una partida a medias se guarda con la sesión aún abierta)
bus.on('user:leaving', () => { if (Nexus.ui.router) Nexus.ui.router.reset(); });

Nexus.controllers.session = {
    get limits() { return users().limits; },
    get lastRecoveryCode() { return users().lastRecoveryCode; },
    current: () => users().current(),
    lastUsername: () => users().lastUsername(),
    passwordStrength: (pw) => users().passwordStrength(pw),
    validateName: (name) => users().validateName(name),
    validatePassword: (pw) => users().validatePassword(pw),
    login: (name, password) => users().login(name, password),
    register: (form) => users().register(form),
    recover: (name, code, password) => users().recover(name, code, password),
    restore: () => users().restoreSession(),
    /** Cierra la sesión (antes desmonta la página abierta: user:leaving). */
    logout: () => users().logout(),
    refresh
};
