/* ============================================================
   NEXUS ARCADE · services/users.js
   Cuentas y sesión del jugador:
   - Registro / inicio de sesión contra Nexus.backend (servidor
     global). Contraseña obligatoria.
   - Sesión persistente en este navegador: al recargar se entra
     directamente con los datos en caché y se sincroniza en segundo
     plano. La sesión va en una cookie HttpOnly que pone el servidor
     (JavaScript nunca ve el token); aquí sólo se recuerda quién es.
   - Partidas (fase 4): el servidor es quien calcula XP, estadísticas,
     récords, historial y logros. Cada partida se abre con un billete
     (game.start, al entrar en el juego) y se cierra con game.finish;
     los comandos esperan en una cola persistente (sin conexión
     también) y la web adopta lo que responde el servidor.
   - Lo que sigue siendo del jugador (ajustes, partidas a medias y
     recompensas, que el servidor controla) se guarda al instante en
     local y se envía agrupado (2,5 s) o de inmediato con flush().
   - Si hay cambios sin enviar (sin conexión), se reintentan solos.
   ============================================================ */
import { Nexus } from '../core/namespace.js';
(function () {
    'use strict';

    const store = Nexus.storage;
    const B = () => Nexus.backend;

    const P = Nexus.domain.player;
    const NAME_MIN = 3, NAME_MAX = 16, PASS_MIN = P.PASSWORD_MIN, PASS_MAX = P.PASSWORD_MAX;
    const PUSH_DELAY = 2500, RETRY_EVERY = 20000;
    /** Marca de «hay sesión» (una por inicio de sesión, para reconocer respuestas de una sesión anterior). El token de verdad no lo ve JavaScript. */
    const newSession = () => ({ session: true });

    // Avatares: ids del catálogo PNG (assets/avatars/manifest.js). El color de la cuenta es el acento del avatar.
    const AV = () => Nexus.services.avatars;
    const AVATARS = AV().list().map(a => a.id);
    const COLORS = ['#6c5ce7', '#0984e3', '#00cec9', '#00b894', '#fdcb6e', '#e17055', '#fd79a8', '#d63031'];
    /** Usuario con el avatar ya traducido a id (las cuentas antiguas guardan un emoji) y su color de acento. */
    const normUser = (u) => {
        if (!u) return u;
        const a = AV().info(u.avatar);
        return Object.assign({}, u, { avatar: a.id, color: a.accent });
    };

    class UserService {
        constructor() {
            this._user = null;      // { id, name, avatar, color, createdAt }
            this._data = null;      // datos de juego del usuario activo
            this._token = null;     // marca de sesión abierta (la credencial real va en la cookie HttpOnly)
            this._serverAt = 0;     // updatedAt del servidor sobre el que se basan los datos locales
            this._dirty = false;    // hay cambios sin enviar
            this._timer = null;
            this._pushing = null;
            this._outbox = [];      // comandos de partida pendientes: { kind: 'finish'|'claim', … } (persisten en local)
            this._sending = null;
            this._tickets = {};     // juego → billete de partida ya abierto (game.start)
            this._activeGame = null;
            this.sync = 'idle';     // idle | pending | syncing | synced | offline | error
            this.AVATARS = AVATARS;
            this.COLORS = COLORS;
            this.limits = { NAME_MIN, NAME_MAX, PASS_MIN, PASS_MAX };

            window.addEventListener('online', () => this.flush());
            window.addEventListener('pagehide', () => this.flush({ keepalive: true }));
            document.addEventListener('visibilitychange', () => { if (document.hidden) this.flush({ keepalive: true }); });
            setInterval(() => {
                if (!this._token) return;
                if (this._outbox.length) this.sendOutbox();
                if (this._dirty && this.sync !== 'syncing') this.flush();
            }, RETRY_EVERY);
        }

        // ── Lectura ─────────────────────────────────────────
        current() { return this._user; }
        isLoggedIn() { return !!this._user; }
        token() { return this._token; }
        isAdmin() { return !!(this._user && this._user.admin); }
        data() { return this._data; }
        lastUsername() { return store.get('lastUser', ''); }

        // ── Validación (misma que el servidor) ──────────────
        validateName(name) {
            name = (name || '').trim();
            if (!/^[A-Za-z0-9_-]+$/.test(name)) return 'Usa sólo letras, números, guion y guion bajo (sin espacios ni acentos).';
            if (name.length < NAME_MIN) return `El usuario debe tener al menos ${NAME_MIN} caracteres.`;
            if (name.length > NAME_MAX) return `El usuario no puede superar ${NAME_MAX} caracteres.`;
            return P.nameProblem(name) || null;     // la regla del servidor (reservados incluidos)
        }
        validatePassword(pw) {
            if (!pw) return 'Escribe una contraseña.';
            if (pw.length < PASS_MIN) return `La contraseña debe tener al menos ${PASS_MIN} caracteres.`;
            if (pw.length > PASS_MAX) return `La contraseña no puede superar ${PASS_MAX} caracteres.`;
            return null;
        }
        /** 0–4 según longitud y variedad de caracteres. */
        passwordStrength(pw) {
            if (!pw) return 0;
            let s = 0;
            if (pw.length >= 6) s++;
            if (pw.length >= 10) s++;
            if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
            if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
            else if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) s += pw.length >= 8 ? 1 : 0;
            return Math.min(4, s);
        }

        // ── Alta e inicio de sesión ─────────────────────────
        async register({ name, password, avatar, color }) {
            if (this._leaving) await this._leaving;
            name = (name || '').trim();
            const err = this.validateName(name) || this.validatePassword(password);
            if (err) throw new Error(err);
            const res = await B().register({
                name, password,
                avatar: AV().resolve(avatar),
                color: AV().info(avatar).accent
            });
            this._begin(res);
            return this._user;
        }

        async login(name, password) {
            if (this._leaving) await this._leaving;
            name = (name || '').trim();
            if (!name || !password) throw new Error('Escribe tu usuario y tu contraseña.');
            const res = await B().login({ name, password });
            this._begin(res);
            return this._user;
        }

        /** ¿Olvidaste tu contraseña?: usuario + código de recuperación + contraseña nueva. Entra y devuelve el código nuevo. */
        async recover(name, code, password) {
            if (this._leaving) await this._leaving;
            name = (name || '').trim();
            const err = this.validatePassword(password);
            if (err) throw new Error(err);
            const res = await B().recover({ name, code, password });
            this._begin(res);
            return { code: res.recoveryCode || '', via: res.via || 'recovery' };
        }

        /** Genera un código de recuperación nuevo (el anterior deja de valer). */
        async newRecoveryCode(password) {
            const r = await B().newRecovery(this._token, password);
            this._user = normUser(Object.assign({}, this._user, r.user));
            this._writeCache();
            Nexus.bus.emit('user:update', this._user);
            return r.recoveryCode;
        }

        _begin(res) {
            this.lastRecoveryCode = res.recoveryCode || '';
            const id = res.user.id;
            let data = Nexus.schema.normalize(res.data);
            const cache = store.get('cache:' + id);
            this._dirty = false;
            // Cambios locales sin enviar (p. ej. se cerró sin conexión): ajustes, partidas a medias y recompensas se
            // conservan; el progreso lo manda el servidor (las partidas pendientes van en la cola y se envían ahora)
            if (cache && cache.dirty && cache.data) {
                const local = Nexus.schema.normalize(cache.data);
                data = Object.assign(data, { settings: local.settings, saves: local.saves, rewards: local.rewards });
                this._dirty = true;
            }
            this._user = normUser(res.user); this._token = newSession(); this._data = data; this._serverAt = res.updatedAt || 0;
            this._tickets = {};
            this._outbox = this._loadOutbox(id);
            store.set('session', { id, name: res.user.name });
            store.set('lastUser', res.user.name);
            this._writeCache();
            this._setSync(this._dirty || this._outbox.length ? 'pending' : 'synced');
            if (this._outbox.length) this.sendOutbox();
            if (this._dirty) this.flush();
            Nexus.services.settings.apply();
            Nexus.bus.emit('user:login', this._user);
        }

        /** Entra con la sesión guardada usando la caché local; sincroniza en segundo plano. */
        restoreSession() {
            const s = store.get('session');
            if (!s || !s.id) return false;
            // Sesión de antes de la fase 3 (token en localStorage, sin cookie): el servidor ya no la acepta. Se olvida sin
            // llamarle (así no hay errores 401) y se pide entrar otra vez; lo no enviado sigue en la caché y se conserva.
            if (s.token) { store.remove('session'); return false; }
            const cache = store.get('cache:' + s.id);
            if (!cache || !cache.user || !cache.data) { store.remove('session'); return false; }
            this._user = normUser(cache.user); this._token = newSession(); this._serverAt = cache.serverAt || 0;
            this._data = Nexus.schema.normalize(cache.data);
            this._dirty = !!cache.dirty;
            this._tickets = {};
            this._outbox = this._loadOutbox(s.id);
            this._setSync(this._dirty || this._outbox.length ? 'pending' : 'synced');
            Nexus.services.settings.apply();
            Nexus.bus.emit('user:login', this._user);
            this.refresh();
            return true;
        }

        /** Compara con el servidor: adopta sus datos si son más nuevos o envía los locales. */
        async refresh() {
            const token = this._token;
            if (!token) return;
            try {
                this._setSync('syncing');
                await this.sendOutbox();                 // primero las partidas pendientes: el servidor parte de ellas
                if (this._token !== token) return;
                const r = await B().session(token);
                if (this._token !== token) return;
                this._user = normUser(r.user);
                const server = Nexus.schema.normalize(r.data);
                if (this._outbox.length) { /* aún hay partidas sin enviar (sin conexión): se mantiene lo local */ }
                else if (this._dirty) {
                    // El progreso es del servidor; ajustes, partidas a medias y recompensas locales se envían
                    this._adoptProgress(server);
                    this._serverAt = r.updatedAt; this._writeCache(); this.flush(); return;
                } else if (r.updatedAt !== this._serverAt) this._adopt(server, r.updatedAt);
                this._writeCache();
                this._setSync('synced');
                Nexus.bus.emit('user:update', this._user);
            } catch (e) {
                if (e.code === 'suspended') this.suspended(e);
                else if (e.status === 401) this._expire();
                else this._setSync(this._dirty ? 'pending' : 'offline');
            }
        }

        /** Gira una ruleta de la Tienda: lo hace el servidor (cobra, elige el premio y lo da); aquí se adopta el resultado. */
        async spinRoulette(id) {
            if (!this._token || !this._data) throw Object.assign(new Error('Inicia sesión para girar la ruleta.'), { status: 401 });
            await this.flush();                 // primero se guarda lo pendiente: el servidor parte de lo último
            const token = this._token;
            const r = await B().spin(token, id);
            if (this._token !== token) return r;
            this._adoptRewards(r.rewards);
            this._writeCache();
            return r;
        }

        _adoptRewards(rewards, notes) {
            const fixed = Nexus.schema.normalize(Object.assign({}, this._data, { rewards }));
            this._data.rewards = fixed.rewards;
            if (notes && notes.length) console.info('[sync] el servidor corrigió las recompensas:', notes.join(' · '));
            Nexus.bus.emit('rewards:change', { kind: 'server' });
            Nexus.bus.emit('progress:update', { synced: true });
        }

        _adopt(data, at) {
            this._data = data; this._serverAt = at; this._dirty = false;
            Nexus.services.settings.apply();
            Nexus.bus.emit('progress:update', { synced: true });
        }

        /** La cuenta ha sido suspendida por un administrador: cierra la sesión y lo explica. */
        suspended(info) {
            if (!this._user) return;
            const id = this._user.id;
            this._dirty = false;
            store.remove('cache:' + id);
            this.logout();
            const until = info && info.until ? new Date(info.until).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' }) : null;
            const reason = info && info.reason;
            if (Nexus.ui && Nexus.ui.modal) Nexus.ui.modal.open({
                icon: '⛔', title: 'Cuenta suspendida', className: 'modal-sm notice-modal notice-alert',
                body: `<p class="modal-text">Un administrador ha suspendido tu cuenta${until ? ` hasta el <strong>${Nexus.util.esc(until)}</strong>` : ''}.</p>
                    ${reason ? `<p class="notice-quote text-start">${Nexus.util.esc(reason)}</p>` : ''}
                    <p class="modal-text text-body-tertiary small">Mientras dure la suspensión no podrás iniciar sesión.</p>`,
                actions: [{ label: 'Entendido', kind: 'primary' }]
            });
        }

        _expire() {
            Nexus.ui && Nexus.ui.toast && Nexus.ui.toast('Tu sesión ha caducado. Vuelve a iniciar sesión.', { type: 'error', duration: 6000 });
            this.logout();
        }

        logout() {
            if (!this._user) return;
            // Aviso ANTES de cerrar: la interfaz desmonta la página abierta (una partida a medias se guarda con la sesión aún abierta)
            Nexus.bus.emit('user:leaving');
            if (!this._user) return;
            const flushing = this._dirty ? this.flush({ keepalive: true }) : null;
            const id = this._user.id;
            if (!this._dirty) store.remove('cache:' + id);
            this._user = null; this._data = null; this._token = null; this._dirty = false;
            this._tickets = {}; this._outbox = []; this._activeGame = null;
            clearTimeout(this._timer);
            store.remove('session');
            // El servidor borra la cookie de sesión (después de enviar lo pendiente, que aún la necesita). Un inicio de
            // sesión nuevo espera a que acabe, para que el cierre no le borre su cookie.
            const leaving = this._leaving = Promise.resolve(flushing).catch(() => {}).then(() => B().logout())
                .catch(() => { /* sin conexión: la cookie caduca sola */ }).then(() => { if (this._leaving === leaving) this._leaving = null; });
            this._setSync('idle');
            Nexus.bus.emit('user:logout');
        }

        // ── Datos y sincronización ──────────────────────────
        _writeCache() {
            if (!this._user) return;
            store.set('cache:' + this._user.id, { user: this._user, data: this._data, serverAt: this._serverAt, dirty: this._dirty });
        }

        _setSync(state) {
            if (this.sync === state) return;
            this.sync = state;
            Nexus.bus.emit('sync:state', state);
        }

        /** Guarda en local al instante y programa el envío al servidor. */
        saveData() {
            if (!this._user || !this._data) return true;
            this._data.meta.updatedAt = Nexus.clock.now();
            this._dirty = true;
            this._writeCache();
            this._setSync('pending');
            clearTimeout(this._timer);
            this._timer = setTimeout(() => this.flush(), PUSH_DELAY);
            return true;
        }

        /** Envía ya los cambios pendientes. Devuelve una promesa que no rechaza. */
        async flush({ keepalive = false } = {}) {
            clearTimeout(this._timer);
            if (this._pushing) { try { await this._pushing; } catch (e) { /* ya gestionado */ } }
            if (!this._token || !this._dirty || !this._data) return;
            const token = this._token, data = this._data, stamp = data.meta.updatedAt;
            this._pushing = (async () => {
                try {
                    this._setSync('syncing');
                    const state = { settings: data.settings, saves: data.saves, rewards: data.rewards };
                    const small = keepalive && JSON.stringify(state).length < 60000;
                    const r = await B().saveState(token, state, small);
                    if (this._token !== token) return;
                    this._serverAt = r.updatedAt;
                    // El servidor controla Rombos, cosméticos y racha: si corrigió algo (o tiene un ajuste del administrador), manda lo suyo
                    if (r.rewards && this._data === data && data.meta.updatedAt === stamp) this._adoptRewards(r.rewards, r.control);
                    if (data.meta.updatedAt === stamp) this._dirty = false;
                    this._writeCache();
                    this._setSync(this._dirty ? 'pending' : 'synced');
                    if (this._dirty) this._timer = setTimeout(() => this.flush(), PUSH_DELAY);
                } catch (e) {
                    if (e.code === 'suspended') this.suspended(e);
                    else if (e.status === 401) this._expire();
                    else if (e.offline || e.status === 0) this._setSync('offline');
                    // 409: otro guardado se cruzó con este en el servidor; se reintenta solo en unos segundos
                    else if (e.status === 409) { this._setSync('pending'); clearTimeout(this._timer); this._timer = setTimeout(() => this.flush(), 4000 + Math.random() * 2000); }
                    else { this._setSync('error'); if (Nexus.ui && Nexus.ui.toast) Nexus.ui.toast(e.message, { type: 'error' }); }
                } finally { this._pushing = null; }
            })();
            await this._pushing;
        }

        // ── Cuenta ──────────────────────────────────────────
        async updateProfile(patch) {
            const clean = {};
            if (AV().isValid(patch.avatar)) {
                if (!AV().isUnlocked(AV().get(patch.avatar))) throw new Error('Ese avatar todavía está bloqueado.');
                clean.avatar = patch.avatar;
                clean.color = AV().get(patch.avatar).accent;
            }
            if (!clean.avatar) throw new Error('Elige un avatar de la lista.');
            const r = await B().profile(this._token, clean);
            this._user = normUser(Object.assign({}, this._user, r.user));
            this._writeCache();
            Nexus.bus.emit('user:update', this._user);
            return this._user;
        }

        async changePassword(current, next) {
            const err = this.validatePassword(next);
            if (err) throw new Error(err);
            await B().password(this._token, { current, next });     // el servidor renueva la cookie de sesión
        }

        async deleteAccount(password) {
            await B().deleteAccount(this._token, password);
            const id = this._user.id;
            this._dirty = false;
            store.remove('cache:' + id);
            this.logout();
        }

        /** Borra el progreso (stats, logros, XP) pero conserva la cuenta y los ajustes. */
        resetProgress() {
            if (!this._data) return;
            // Se ve al momento; lo hace el servidor (los Rombos, los cosméticos, Nexito y los ajustes se conservan)
            const fresh = Nexus.schema.userData();
            Object.assign(this._data, { xp: fresh.xp, stats: {}, history: [], achievements: {}, meta: Object.assign({}, this._data.meta, { playTime: 0, daysPlayed: 0, dayStreak: 0, bestDayStreak: 0, lastDay: null }) });
            this._outbox = []; this._saveOutbox();
            this._writeCache();
            const token = this._token;
            B().resetProgress().then((r) => { if (this._token === token) { this._adoptProgress(r.progress); this._serverAt = r.updatedAt; this._writeCache(); } })
                .catch((e) => { if (Nexus.ui && Nexus.ui.toast) Nexus.ui.toast(e.message, { type: 'error' }); });
            Nexus.bus.emit('progress:update', { reset: true });
        }

        // ── Partidas (fase 4) ───────────────────────────────
        /** Al entrar en un juego: abre su billete en el servidor (o lo deja preparado). null = se sale del juego. */
        prepareGame(game) {
            this._activeGame = game || null;
            if (game) this._ticket(game).catch(() => { /* sin conexión: se pedirá al enviar la partida */ });
        }
        async _ticket(game) {
            const t = this._tickets[game];
            if (t && (t.ticket || t.pending)) return t.pending || t.ticket;
            const token = this._token;
            const pending = B().gameStart(game).then((r) => { if (this._token === token) this._tickets[game] = { ticket: r.ticket }; return r.ticket; })
                .catch((e) => { if (this._tickets[game] && this._tickets[game].pending === pending) delete this._tickets[game]; throw e; });
            this._tickets[game] = { pending };
            return pending;
        }
        /** Fin de partida: a la cola (con el billete abierto si lo hay) y se envía ya. */
        finishGame({ game, mode, result, achievements, extra }) {
            if (!this._token) return;
            const t = this._tickets[game];
            const cmd = { kind: 'finish', game, mode, result, achievements: (achievements || []).slice(0, 40), tz: -new Date().getTimezoneOffset(), at: Nexus.clock.now() };
            if (extra) cmd.extra = extra;
            if (t && t.ticket) { cmd.ticket = t.ticket; delete this._tickets[game]; }
            this._outbox.push(cmd);
            this._saveOutbox();
            this._setSync('pending');
            this.sendOutbox();
        }
        /** Logros conseguidos fuera de una partida (el servidor da su XP). */
        claimAchievements(ids) {
            if (!this._token || !ids || !ids.length) return;
            this._outbox.push({ kind: 'claim', ids: ids.slice(0, 40), at: Nexus.clock.now() });
            this._saveOutbox();
            this.sendOutbox();
        }
        _loadOutbox(id) { const o = store.get('outbox:' + id); return Array.isArray(o) ? o.slice(0, 200) : []; }
        _saveOutbox() { if (this._user) { if (this._outbox.length) store.set('outbox:' + this._user.id, this._outbox.slice(-200)); else store.remove('outbox:' + this._user.id); } }
        /** Envía la cola de partidas en orden. Al vaciarla, adopta el progreso que calculó el servidor. */
        sendOutbox() {
            if (this._sending) return this._sending;
            if (!this._token || !this._outbox.length) return Promise.resolve();
            const token = this._token;
            this._sending = (async () => {
                let last = null;
                while (this._token === token && this._outbox.length) {
                    const cmd = this._outbox[0];
                    try {
                        if (cmd.kind === 'finish') {
                            const ticket = cmd.ticket || await this._ticket(cmd.game).then((t) => { delete this._tickets[cmd.game]; return t; });
                            const body = { ticket, mode: cmd.mode, tz: cmd.tz, result: cmd.result, achievements: cmd.achievements, ...(cmd.extra ? { extra: cmd.extra } : {}) };
                            // Lo pendiente del jugador (misiones, Nexito, Rombos…) viaja con la última partida: un solo guardado
                            const data = this._data, stamp = this._dirty && this._outbox.length === 1 && data ? data.meta.updatedAt : null;
                            if (stamp !== null) body.state = { settings: data.settings, saves: data.saves, rewards: data.rewards };
                            last = await B().gameFinish(body);
                            if (stamp !== null && this._data === data && data.meta.updatedAt === stamp) {
                                if (last.rewards) this._adoptRewards(last.rewards, last.control);
                                this._dirty = false; clearTimeout(this._timer);
                            }
                            if (this._token === token && this._activeGame === cmd.game) this._ticket(cmd.game).catch(() => {});   // la siguiente partida
                        } else last = await B().claimAchievements(cmd.ids);
                    } catch (e) {
                        if (e.code === 'suspended') { this.suspended(e); return; }
                        if (e.status === 401) { this._expire(); return; }
                        // Sin conexión o el servidor no responde: se reintenta más tarde
                        if (e.offline || e.status === 0 || e.status === 409 || e.status === 429 || e.status >= 500) { this._setSync('offline'); return; }
                        // Rechazado (billete caducado, resultado no válido…): se descarta; el servidor manda
                        console.warn('[partidas] el servidor rechazó un resultado:', e.message);
                    }
                    if (this._token !== token) return;
                    this._outbox.shift();
                    this._saveOutbox();
                }
                if (last && last.progress && this._token === token && !this._outbox.length) {
                    this._adoptProgress(last.progress);
                    this._serverAt = Math.max(this._serverAt, last.updatedAt || 0);
                    this._writeCache();
                    this._setSync(this._dirty ? 'pending' : 'synced');
                }
            })().finally(() => { this._sending = null; });
            return this._sending;
        }
        /** Adopta lo que calculó el servidor: XP y nivel, estadísticas, historial, tiempo/días jugados y logros. */
        _adoptProgress(p) {
            if (!this._data || !p) return;
            const d = this._data;
            if (p.xp) d.xp = Object.assign({}, p.xp);
            if (p.meta) d.meta = Object.assign({}, d.meta, p.meta);
            if (p.stats) d.stats = p.stats;
            if (Array.isArray(p.history)) d.history = p.history;
            if (p.achievements) d.achievements = p.achievements;
            if (typeof p.points === 'number' && d.rewards) d.rewards.points = p.points;
            this._data = Nexus.schema.normalize(d);
            // adopted (no synced): en mitad de un juego no se repinta la página (perdería la partida y su resultado)
            Nexus.bus.emit('progress:update', { adopted: true });
        }
    }

    Nexus.services.users = new UserService();
})();
