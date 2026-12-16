"""Utilidades comunes de las pruebas E2E (acceso con cuenta)."""
def register(page, name='Tester', pw='secreta1'):
    """Crea una cuenta nueva desde la pantalla de acceso y espera a ver la aplicación."""
    page.wait_for_selector('#auth-screen:not([hidden])')
    page.click('.auth-tab[data-tab=register]')
    page.fill('#au-name', name); page.fill('#au-pass', pw); page.fill('#au-pass2', pw)
    page.check('#au-accept')
    page.click('#au-submit')
    page.wait_for_selector('#shell:not([hidden])')
    skip_avatar_onboarding(page)

def dismiss_recovery_code(page, timeout=4000):
    """Tras registrarse (o recuperar la contraseña) se enseña el código de recuperación: «Lo he guardado» + «Hecho»."""
    try:
        page.wait_for_selector('#rc-ok', timeout=timeout)
        code = page.inner_text('.rc-code').replace('\n', '-')
        page.check('#rc-ok')
        page.click('.rc-box ~ .modal-buttons .btn-primary, .modal:has(.rc-box) .modal-buttons .btn-primary')
        page.wait_for_selector('#rc-ok', state='detached', timeout=3000)
        return code
    except Exception:
        return None

def skip_avatar_onboarding(page):
    """Tras registrarse se enseña el código de recuperación y luego el selector de avatar de bienvenida: «Más tarde» lo cierra."""
    dismiss_recovery_code(page, 2500)
    try:
        page.wait_for_selector('.avp [data-close]', timeout=4000)
        page.click('.avp [data-close]')
        page.wait_for_selector('.avp', state='detached', timeout=3000)
    except Exception:
        pass

def login(page, name='Tester', pw='secreta1'):
    page.wait_for_selector('#auth-screen:not([hidden])')
    page.fill('#au-name', name); page.fill('#au-pass', pw)
    page.click('#au-submit')
    page.wait_for_selector('#shell:not([hidden])')
    accept_legal(page)

def accept_legal(page, timeout=1500):
    """Cuentas sin la versión vigente de la Política de privacidad y los Términos: aviso único que hay que aceptar."""
    try:
        page.wait_for_selector('.legal-accept', timeout=timeout)
        page.click('.legal-accept .modal-buttons .btn-primary')
        page.wait_for_selector('.legal-accept', state='detached', timeout=3000)
        return True
    except Exception:
        return False

def local_mode(page, brokers=None, force_relay=False):
    """Fuerza el modo local (sin servidor de cuentas) aunque config.js tenga API_URL, y opcionalmente
    apunta el multijugador a brokers MQTT de prueba (tests/mqtt_test_broker.mjs)."""
    js = """(() => { let v; Object.defineProperty(window, 'NEXUS_CONFIG', { configurable: true,
        get() { return v; }, set(x) { v = Object.assign({}, x, { API_URL: '' }); } }); })();"""
    if brokers:
        import json
        js += "window.NEXUS_P2P_OVERRIDE = %s;" % json.dumps({'BROKERS': brokers, 'FORCE_RELAY': force_relay})
    page.add_init_script(js)


# Todas las páginas que creen las pruebas arrancan en modo local (las cuentas no tocan el servidor real
# aunque config.js tenga API_URL). Las pruebas multijugador añaden sus brokers con local_mode(page, brokers).
def _auto_local():
    from playwright.sync_api._generated import Browser, BrowserContext
    if getattr(Browser, '_nexus_local', False): return
    ob, oc = Browser.new_page, BrowserContext.new_page
    def bp(self, *a, **k): pg = ob(self, *a, **k); local_mode(pg); return pg
    def cp(self, *a, **k): pg = oc(self, *a, **k); local_mode(pg); return pg
    Browser.new_page = bp; BrowserContext.new_page = cp; Browser._nexus_local = True
_auto_local()
