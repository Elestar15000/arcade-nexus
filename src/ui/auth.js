/* ============================================================
   NEXUS ARCADE · ui/auth.js
   Pantalla de acceso: iniciar sesión o crear cuenta.
   Cuenta con usuario y contraseña obligatorios; los datos viven en
   el servidor (o en este navegador si no hay servidor configurado).
   ============================================================ */
import { Nexus } from '../core/namespace.js';
(function () {
    'use strict';

    const { esc, $ } = Nexus.util;
    const users = () => Nexus.controllers.session;     // las acciones de la cuenta van por su controlador

    const STRENGTH_TEXT = ['', 'Muy débil', 'Podría ser mejor', 'Buena', 'Muy buena'];

    const Auth = {
        mode: 'login',

        show(mode) {
            const el = $('#auth-screen');
            $('#shell').hidden = true;
            el.hidden = false;
            this.mode = mode || 'login';
            this.render();
        },

        hide() { $('#auth-screen').hidden = true; },

        render() {
            const el = $('#auth-screen');
            const games = Nexus.games.registry.available();
            const registering = this.mode === 'register', recovering = this.mode === 'recover';
            const U = users();
            const blocked = !!Nexus.backend.unavailable;

            const B = Nexus.ui.brand;
            el.innerHTML = `
                ${B.decor('auth')}
                <div class="auth-layout position-relative z-1 d-grid">
                    <section class="auth-hero d-flex flex-column align-items-center text-center" aria-label="Nexus Arcade">
                        <div class="auth-brand d-flex align-items-center">
                            ${B.logo3d('auth-logo')}
                            <h1 class="auth-wordmark d-flex flex-column align-items-start text-start"><span>Nexus</span><span class="w-2">Arcade</span></h1>
                        </div>
                        <p class="auth-tagline fw-medium">Muchos juegos. Un solo universo.</p>
                        <span class="auth-line" aria-hidden="true"></span>
                        <p class="auth-facts flex-wrap justify-content-center gap-2"><span>🎮 ${games.length} juegos</span><span>🏆 Rankings y logros</span><span>🌐 Online con amigos</span></p>
                    </section>

                    <section class="auth-panel">
                        <div class="auth-card">
                            <div class="auth-tabs d-grid" role="tablist" aria-label="Acceso">
                                <button class="auth-tab fw-semibold" role="tab" type="button" data-tab="login" aria-selected="${!registering && !recovering}">Iniciar sesión</button>
                                <button class="auth-tab fw-semibold" role="tab" type="button" data-tab="register" aria-selected="${registering}">Crear cuenta</button>
                            </div>
                            <form class="auth-form" id="auth-form" novalidate>
                                ${registering ? this.registerFields() : recovering ? this.recoverFields() : this.loginFields()}
                                <p class="alert alert-danger d-flex align-items-start gap-2 fw-semibold text-start form-error" id="au-error" role="alert" hidden></p>
                                <button class="btn btn-primary auth-submit w-100" id="au-submit" type="submit"${blocked ? ' disabled' : ''}>${registering ? 'Crear mi cuenta' : recovering ? 'Cambiar contraseña y entrar' : 'Entrar'}</button>
                                <p class="auth-switch text-body-secondary text-center">${registering || recovering
                                    ? (recovering ? '¿Ya te acuerdas? ' : '¿Ya tienes cuenta? ') + '<button type="button" data-tab="login">Inicia sesión</button>'
                                    : '¿Aún no tienes cuenta? <button type="button" data-tab="register">Créala gratis</button>'}</p>
                            </form>
                            <div class="auth-foot">
                                <div class="auth-status d-flex align-items-center gap-2 text-body-tertiary justify-content-center text-center" id="au-status" data-state="${blocked ? 'offline' : 'checking'}">${blocked
                                    ? 'Este sitio no tiene servidor de cuentas. Para desarrollar: node tools/dev/server.mjs'
                                    : 'Conectando con el servidor…'}</div>
                                <p class="auth-legal text-body-tertiary text-center"><a href="#" data-legal="privacy">Política de privacidad</a> · <a href="#" data-legal="terms">Términos y condiciones</a></p>
                            </div>
                        </div>
                        ${Nexus.storage.volatile ? '<p class="auth-warning text-center">Tu navegador bloquea el almacenamiento local: no se podrá mantener la sesión al recargar.</p>' : ''}
                    </section>
                </div>`;

            this.bind(el);
            if (!blocked) this.ping();
            const first = $(registering ? '#au-name' : recovering ? ($('#au-name', el).value ? '#au-code' : '#au-name') : (U.lastUsername() ? '#au-pass' : '#au-name'), el);
            if (first) first.focus({ preventScroll: true });
        },

        loginFields() {
            return `
                <div class="auth-head text-center"><h2>Bienvenido de nuevo</h2>
                    <p class="lead">Tu progreso y tus récords te están esperando.</p></div>
                <label class="field auth-field position-relative"><span class="visually-hidden">Usuario</span>
                    <span class="auth-ic position-absolute d-grid pe-none">${Nexus.ui.brand.icon('user', 20)}</span>
                    <input class="form-control" id="au-name" name="username" type="text" placeholder="Usuario" autocomplete="username" autocapitalize="none" spellcheck="false"
                        maxlength="${users().limits.NAME_MAX}" value="${esc(users().lastUsername())}" /></label>
                <label class="field auth-field position-relative"><span class="visually-hidden">Contraseña</span>
                    <span class="auth-ic position-absolute d-grid pe-none">${Nexus.ui.brand.icon('lock', 20)}</span>
                    <input class="form-control" id="au-pass" name="password" type="password" placeholder="Contraseña" autocomplete="current-password" />
                    <button class="auth-eye position-absolute d-grid" type="button" data-toggle="au-pass" aria-label="Mostrar contraseña" title="Mostrar contraseña">${Nexus.ui.brand.icon('eye', 20)}</button></label>
                <p class="auth-forgot text-end"><button type="button" data-tab="recover">¿Has olvidado tu contraseña?</button></p>`;
        },

        recoverFields() {
            const U = users();
            const name = (this.recoverName !== undefined ? this.recoverName : '') || U.lastUsername();
            return `
                <div class="auth-head text-center"><h2>Recupera tu cuenta</h2>
                    <p class="lead">Escribe tu código de recuperación y elige una contraseña nueva.</p></div>
                <label class="field auth-field position-relative"><span class="visually-hidden">Usuario</span>
                    <span class="auth-ic position-absolute d-grid pe-none">${Nexus.ui.brand.icon('user', 20)}</span>
                    <input class="form-control" id="au-name" name="username" type="text" placeholder="Usuario" autocomplete="username" autocapitalize="none" spellcheck="false"
                        maxlength="${U.limits.NAME_MAX}" value="${esc(name)}" /></label>
                <label class="field auth-field position-relative"><span class="visually-hidden">Código de recuperación</span>
                    <span class="auth-ic position-absolute d-grid pe-none">${Nexus.ui.brand.icon('key', 20)}</span>
                    <input class="form-control auth-code-in" id="au-code" type="text" placeholder="Código de recuperación" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="24" aria-describedby="au-code-hint" /></label>
                <small class="auth-hint text-body-tertiary" id="au-code-hint">El que te dimos al crear la cuenta (o en Perfil), tipo <b>ABCD-EFGH-JKLM-NPQR</b>. Si no lo tienes, pide al administrador un código temporal.</small>
                <label class="field auth-field position-relative"><span class="visually-hidden">Nueva contraseña</span>
                    <span class="auth-ic position-absolute d-grid pe-none">${Nexus.ui.brand.icon('lock', 20)}</span>
                    <input class="form-control" id="au-pass" name="password" type="password" placeholder="Nueva contraseña (mínimo ${U.limits.PASS_MIN} caracteres)" autocomplete="new-password" />
                    <button class="auth-eye position-absolute d-grid" type="button" data-toggle="au-pass" aria-label="Mostrar contraseña" title="Mostrar contraseña">${Nexus.ui.brand.icon('eye', 20)}</button></label>
                <span class="auth-strength d-block"><span class="strength" id="au-strength" data-level="0" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
                    <span class="strength-text text-body-tertiary mt-1" id="au-strength-text"></span></span>
                <label class="field auth-field position-relative"><span class="visually-hidden">Repite la nueva contraseña</span>
                    <span class="auth-ic position-absolute d-grid pe-none">${Nexus.ui.brand.icon('lock', 20)}</span>
                    <input class="form-control" id="au-pass2" type="password" placeholder="Repite la nueva contraseña" autocomplete="new-password" /></label>`;
        },

        registerFields() {
            const U = users();
            return `
                <div class="auth-head text-center"><h2>Crea tu cuenta</h2>
                    <p class="lead">Tu progreso se guarda y puedes entrar desde cualquier dispositivo.</p></div>
                <label class="field auth-field position-relative"><span class="visually-hidden">Usuario</span>
                    <span class="auth-ic position-absolute d-grid pe-none">${Nexus.ui.brand.icon('user', 20)}</span>
                    <input class="form-control" id="au-name" name="username" type="text" placeholder="Usuario" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="${U.limits.NAME_MAX}" aria-describedby="au-name-hint" /></label>
                <small class="auth-hint text-body-tertiary" id="au-name-hint">3–${U.limits.NAME_MAX} caracteres: letras, números, - y _</small>
                <label class="field auth-field position-relative"><span class="visually-hidden">Contraseña</span>
                    <span class="auth-ic position-absolute d-grid pe-none">${Nexus.ui.brand.icon('lock', 20)}</span>
                    <input class="form-control" id="au-pass" name="password" type="password" placeholder="Contraseña (mínimo ${U.limits.PASS_MIN} caracteres)" autocomplete="new-password" />
                    <button class="auth-eye position-absolute d-grid" type="button" data-toggle="au-pass" aria-label="Mostrar contraseña" title="Mostrar contraseña">${Nexus.ui.brand.icon('eye', 20)}</button></label>
                <span class="auth-strength d-block"><span class="strength" id="au-strength" data-level="0" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
                    <span class="strength-text text-body-tertiary mt-1" id="au-strength-text"></span></span>
                <label class="field auth-field position-relative"><span class="visually-hidden">Repite la contraseña</span>
                    <span class="auth-ic position-absolute d-grid pe-none">${Nexus.ui.brand.icon('lock', 20)}</span>
                    <input class="form-control" id="au-pass2" type="password" placeholder="Repite la contraseña" autocomplete="new-password" /></label>
                <p class="form-text" style="margin:0">Al crear la cuenta te daremos un <b>código de recuperación</b>: guárdalo, sirve para cambiar la contraseña si la olvidas.</p>
                <label class="auth-accept text-body-secondary mt-1 d-flex align-items-start"><input type="checkbox" id="au-accept" /><span>Tengo al menos 14 años (o autorización de mis padres) y acepto los
                    <a href="#" data-legal="terms">Términos y condiciones</a> y la <a href="#" data-legal="privacy">Política de privacidad</a>.</span></label>`;
        },

        bind(el) {
            const U = users();
            el.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
                if (b.dataset.tab !== this.mode) { const n = $('#au-name', el); this.recoverName = n ? n.value.trim() : ''; this.mode = b.dataset.tab; this.render(); }
            }));
            el.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', () => {
                const input = $('#' + b.dataset.toggle, el);
                const show = input.type === 'password';
                input.type = show ? 'text' : 'password';
                b.innerHTML = Nexus.ui.brand.icon(show ? 'eyeOff' : 'eye', 20);
                b.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña'); b.title = b.getAttribute('aria-label');
            }));

            if (this.mode === 'register' || this.mode === 'recover') {
                const pass = $('#au-pass', el), bar = $('#au-strength', el), txt = $('#au-strength-text', el);
                pass.addEventListener('input', () => {
                    const lv = U.passwordStrength(pass.value);
                    bar.dataset.level = lv; txt.textContent = STRENGTH_TEXT[lv];
                });
            }
            const codeIn = $('#au-code', el);
            if (codeIn) codeIn.addEventListener('input', () => {     // mayúsculas y guiones cada 4 mientras se escribe
                const raw = codeIn.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
                const f = raw.match(/.{1,4}/g); const v = f ? f.join('-') : '';
                if (v !== codeIn.value) codeIn.value = v;
            });
            $('#auth-form', el).addEventListener('submit', (e) => { e.preventDefault(); this.submit(); });
            el.querySelectorAll('[data-legal]').forEach(a => a.addEventListener('click', (e) => { e.preventDefault(); Nexus.ui.legal.open(a.dataset.legal); }));
        },

        async ping() {
            const st = $('#au-status');
            try {
                await Nexus.backend.ping();
                if (st) { st.dataset.state = 'online'; st.textContent = 'Conectado al servidor'; }
            } catch (e) {
                if (st) { st.dataset.state = 'offline'; st.textContent = 'No hay conexión con el servidor. Inténtalo de nuevo en unos segundos.'; }
            }
        },

        setError(msg, field) {
            const box = $('#au-error');
            box.textContent = msg; box.hidden = !msg;
            document.querySelectorAll('#auth-form .form-control').forEach(i => i.removeAttribute('aria-invalid'));
            if (field && $('#' + field)) { $('#' + field).setAttribute('aria-invalid', 'true'); $('#' + field).focus(); }
        },

        async submit() {
            const U = users();
            const btn = $('#au-submit');
            const name = $('#au-name').value.trim(), pass = $('#au-pass').value;
            this.setError('');
            try {
                if (this.mode === 'register') {
                    let msg = U.validateName(name);
                    if (msg) return this.setError(msg, 'au-name');
                    msg = U.validatePassword(pass);
                    if (msg) return this.setError(msg, 'au-pass');
                    if (pass !== $('#au-pass2').value) return this.setError('Las contraseñas no coinciden.', 'au-pass2');
                    if (!$('#au-accept').checked) return this.setError('Para crear la cuenta tienes que aceptar los Términos y condiciones y la Política de privacidad.', 'au-accept');
                } else if (this.mode === 'recover') {
                    if (!name) return this.setError('Escribe tu usuario.', 'au-name');
                    if ($('#au-code').value.replace(/[^A-Za-z0-9]/g, '').length < 8) return this.setError('Escribe el código de recuperación completo.', 'au-code');
                    const msg = U.validatePassword(pass);
                    if (msg) return this.setError(msg, 'au-pass');
                    if (pass !== $('#au-pass2').value) return this.setError('Las contraseñas no coinciden.', 'au-pass2');
                } else if (!name || !pass) {
                    return this.setError('Escribe tu usuario y tu contraseña.', name ? 'au-pass' : 'au-name');
                }
                if (Nexus.backend.unavailable) return this.setError('El servidor de cuentas no está configurado.');
                btn.classList.add('is-loading'); btn.disabled = true;
                if (this.mode === 'register') {
                    Nexus.ui.legal.acceptNextLogin();   // aceptó con la casilla al registrarse
                    await U.register({ name, password: pass, avatar: Nexus.services.avatars.DEFAULT });
                    // Paso de bienvenida: elegir avatar (se puede dejar para más tarde)
                    // Primero el código de recuperación (sólo se enseña ahora) y después el paso del avatar
                    const code = U.lastRecoveryCode;
                    setTimeout(async () => {
                        if (code) await this.showRecoveryCode(code, name, { intro: 'Tu cuenta está lista. Guarda este código: es la única forma de recuperar la cuenta si olvidas la contraseña.' });
                        Nexus.ui.avatarPicker.open({ onboarding: true });
                    }, 350);
                } else if (this.mode === 'recover') {
                    const r = await U.recover(name, $('#au-code').value, pass);
                    this.mode = 'login';
                    Nexus.ui.toast('Contraseña cambiada. ¡Bienvenido de nuevo!', { type: 'success' });
                    if (r.code) setTimeout(() => this.showRecoveryCode(r.code, name, { intro: r.via === 'temporal'
                        ? 'Contraseña cambiada. Este es tu código de recuperación: guárdalo para la próxima vez.'
                        : 'Contraseña cambiada. El código que has usado ya no vale: guarda este nuevo.' }), 350);
                } else await U.login(name, pass);
                // user:login se encarga de mostrar la aplicación
            } catch (e) {
                Nexus.ui.legal.acceptNextLogin(false);
                btn.classList.remove('is-loading'); btn.disabled = false;
                const field = (e.status === 409 || e.status === 404) ? 'au-name' : (this.mode === 'login' && e.status === 401 ? 'au-pass' : this.mode === 'recover' && e.status === 401 ? 'au-code' : null);
                this.setError(e.message || 'No se pudo completar la operación.', field);
            }
        }
    };

    /**
     * Enseña un código de recuperación (sólo se ve una vez): copiar, descargar como .txt y confirmar que se ha guardado.
     * @returns {Promise} se resuelve al cerrar
     */
    Auth.showRecoveryCode = function (code, name, { intro } = {}) {
        const body = document.createElement('div');
        body.className = 'rc-box';
        body.innerHTML = `
            <p class="modal-text left">${esc(intro || 'Guarda este código en un lugar seguro.')}</p>
            <div class="rc-code" aria-label="Código de recuperación">${code.split('-').map(g => `<span>${esc(g)}</span>`).join('')}</div>
            <div class="btn-row d-flex flex-wrap rc-actions justify-content-center">
                <button class="btn btn-ghost btn-sm" type="button" data-rc="copy">📋 Copiar</button>
                <button class="btn btn-ghost btn-sm" type="button" data-rc="save">💾 Descargar .txt</button>
            </div>
            <ul class="rc-tips text-body-secondary text-start">
                <li>Con él y tu usuario puedes poner una contraseña nueva desde «¿Has olvidado tu contraseña?».</li>
                <li>Sólo vale una vez: al usarlo te damos otro. No se lo des a nadie.</li>
                <li>No lo volveremos a enseñar. Si lo pierdes, crea otro en <b>Perfil → Cuenta y seguridad</b>.</li>
            </ul>
            <label class="rc-ok"><input type="checkbox" id="rc-ok" /> <span>Lo he guardado</span></label>`;
        const m = Nexus.ui.modal.open({
            title: 'Tu código de recuperación', icon: '🔑', className: 'modal-sm', body, dismissable: false,
            actions: [{ label: 'Hecho', kind: 'primary', keepOpen: true, onClick: (api) => {
                if (!$('#rc-ok', body).checked) { const l = $('.rc-ok', body); l.classList.remove('rc-nudge'); void l.offsetWidth; l.classList.add('rc-nudge'); return false; }
                api.close(true); return false;
            } }]
        });
        body.querySelector('[data-rc="copy"]').addEventListener('click', async (e) => {
            try { await navigator.clipboard.writeText(code); e.currentTarget.textContent = '✅ Copiado'; }
            catch (err) { const r = document.createRange(); r.selectNodeContents($('.rc-code', body)); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
        });
        body.querySelector('[data-rc="save"]').addEventListener('click', () => {
            const txt = `Nexus Arcade · código de recuperación\r\n\r\nUsuario: ${name}\r\nCódigo:  ${code}\r\nCreado:  ${new Date().toLocaleString('es-ES')}\r\n\r\nÚsalo en «¿Has olvidado tu contraseña?». Sólo vale una vez.\r\n`;
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' }));
            a.download = `nexus-recuperacion-${String(name).toLowerCase()}.txt`;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        });
        return m.closed;
    };

    // Cuentas sin código de recuperación (creadas antes de que existiera): se recuerda al entrar (cada 3 días como mucho)
    Nexus.bus.on('user:login', (u) => {
        if (!u || u.recovery || users().lastRecoveryCode) return;
        const key = 'rcNag:' + u.id;
        if (Date.now() - (Nexus.storage.get(key, 0) || 0) < 3 * 86400000) return;
        setTimeout(async () => {
            const cur = users().current();
            if (!cur || cur.id !== u.id || cur.recovery || document.querySelector('.modal-overlay')) return;
            Nexus.storage.set(key, Date.now());
            const ok = await Nexus.ui.modal.confirm({ title: 'Protege tu cuenta', icon: '🔑', confirmLabel: 'Crear código', cancelLabel: 'Más tarde',
                message: 'Crea un código de recuperación y guárdalo: si algún día olvidas la contraseña, con él podrás poner una nueva. Tarda 10 segundos.' });
            if (ok) Nexus.ui.pages.profile.openRecovery(() => { const R = Nexus.ui.router; if (R && R.current && R.current.name === 'profile') R.render(); });
        }, 2500);
    });

    Nexus.ui.auth = Auth;
})();
