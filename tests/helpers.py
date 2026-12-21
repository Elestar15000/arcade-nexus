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

# ── Servidor de desarrollo (tools/dev/server.mjs) ────────────────────────────────
# La web ya no tiene un backend propio en el navegador: las pruebas hablan con el Worker de verdad, arrancado en
# local con una base de datos en memoria. Cada contexto del navegador usa una sesión aislada (/sb/<id>), como antes
# cada contexto tenía su propio localStorage.
import atexit, itertools, json as _json, os as _os, pathlib as _pl, subprocess as _sp, urllib.request as _ur, uuid as _uuid
_DEV = {'url': None, 'proc': None}
_ids = itertools.count(1)

def dev_server():
    """URL del servidor de desarrollo (lo arranca la primera vez; se cierra al acabar la prueba)."""
    if _DEV['url']: return _DEV['url']
    root = _pl.Path(__file__).resolve().parent.parent
    proc = _sp.Popen(['node', str(root / 'tools/dev/server.mjs'), '--port', '0', '--quiet'], stdout=_sp.PIPE, stderr=_sp.STDOUT, text=True)
    line = proc.stdout.readline().strip()
    if not line.startswith('READY '):
        proc.kill(); raise RuntimeError('No arranca el servidor de desarrollo: ' + line + (proc.stdout.read() or ''))
    _DEV.update(url=line.split(' ', 1)[1], proc=proc)
    atexit.register(proc.kill)
    return _DEV['url']

def sandbox_of(page):
    """Id de la sesión aislada del servidor para la página (una por contexto del navegador)."""
    ctx = page.context
    sid = getattr(ctx, '_nexus_sb', None)
    if not sid:
        sid = 't%d-%s' % (next(_ids), _uuid.uuid4().hex[:8])
        setattr(ctx, '_nexus_sb', sid)
    return sid

def api_url(page):
    return '%s/sb/%s' % (dev_server(), sandbox_of(page))

def _dev_post(page, action, body):
    req = _ur.Request(api_url(page) + '/__dev/' + action, data=_json.dumps(body).encode(), headers={'Content-Type': 'application/json'}, method='POST')
    try:
        with _ur.urlopen(req, timeout=30) as r: return _json.loads(r.read() or b'{}')
    except _ur.HTTPError as e: return _json.loads(e.read() or b'{}')

def toasts_passthrough(page):
    """Los avisos (toasts) se pueden tocar para cerrarlos, así que tapan lo que hay debajo. En las pruebas que hacen clic
    por la interfaz mientras llegan avisos (correcciones del servidor, racha…), que los clics los atraviesen."""
    page.add_init_script("""document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style');
        s.textContent = '#toast-root, #toast-root * { pointer-events: none !important; }'; document.head.appendChild(s); });""")

def server_rewards(page, name):
    """Recompensas de una cuenta tal como están en el servidor (vista del panel)."""
    return dev_admin(page, '/api/admin/user?name=' + name, method='GET')['rewards']

def dev_admin(page, path, body=None, method='POST'):
    """Acción de administración en la sesión de la página, como la haría el panel de escritorio (localAdmin)."""
    return _dev_post(page, 'admin', {'path': path, 'method': method, 'body': body or {}})

def local_mode(page, brokers=None, force_relay=False):
    """Apunta la web al servidor de desarrollo (sesión aislada de su contexto) aunque config.js tenga otra API_URL,
    sin retransmisor propio, y opcionalmente a brokers MQTT de prueba (tests/mqtt_test_broker.mjs)."""
    url = api_url(page)
    js = """(() => { let v; Object.defineProperty(window, 'NEXUS_CONFIG', { configurable: true,
        get() { return v; }, set(x) { v = Object.assign({}, x, { API_URL: %s }); } }); })();""" % _json.dumps(url)
    over = {'RELAY_URL': ''}
    if brokers: over.update({'BROKERS': brokers, 'FORCE_RELAY': force_relay})
    js += "window.NEXUS_P2P_OVERRIDE = Object.assign({}, window.NEXUS_P2P_OVERRIDE || {}, %s);" % _json.dumps(over)
    page.add_init_script(js)


def without_server(page):
    """La página se comporta como un sitio publicado sin API_URL (anula el servidor de desarrollo)."""
    page.add_init_script("""(() => { let v; Object.defineProperty(window, 'NEXUS_CONFIG', { configurable: true,
        get() { return v; }, set(x) { v = Object.assign({}, x, { API_URL: '' }); } }); })();""")


# Todas las páginas que creen las pruebas usan el servidor de desarrollo (nunca el real aunque config.js tenga
# API_URL). Las pruebas multijugador añaden sus brokers con local_mode(page, brokers).
def _auto_local():
    from playwright.sync_api._generated import Browser, BrowserContext
    if getattr(Browser, '_nexus_local', False): return
    ob, oc = Browser.new_page, BrowserContext.new_page
    def bp(self, *a, **k): pg = ob(self, *a, **k); local_mode(pg); return pg
    def cp(self, *a, **k): pg = oc(self, *a, **k); local_mode(pg); return pg
    Browser.new_page = bp; BrowserContext.new_page = cp; Browser._nexus_local = True
_auto_local()

def fixed_clock(page, at='2026-03-02T10:00:00', seed=7):
    """Fija la fecha y la semilla de la web (core/clock.js) y el reloj del servidor de su sesión: pruebas que no
    dependen del día en que se ejecutan."""
    page.add_init_script(f"window.NEXUS_TEST_CLOCK = {{ at: '{at}', seed: {int(seed)} }};")
    _dev_post(page, 'clock', {'at': at})
