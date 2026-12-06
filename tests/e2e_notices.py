"""Avisos al jugador (modo local): mantenimiento, pop-ups y suspensión. Ya no hay panel de administración en la web:
el estado de administración se escribe directamente como lo haría el panel de escritorio (admin.json del repo de datos;
en modo local, la base de datos del navegador). También comprueba que no queda rastro del panel web.
python3 tests/e2e_notices.py"""
import sys, pathlib, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = f'file://{ROOT}/index.html'
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); (not c) and bad.append(m)

SET_ADMIN = """(patch) => { const d = Nexus.storage.get('ldb', { users: [] });
    d.admin = Object.assign({ maintenance: { on: false, message: '', since: 0, by: '' }, suspended: {}, messages: {}, log: [] }, d.admin || {});
    patch(d.admin); Nexus.storage.set('ldb', d); }"""

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 820})
    ctx.add_init_script("window.NEXUS_LOCAL_ADMIN = { users: ['Jefe'] };")
    errs = []
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); register(pg, 'Ana_01')

    # Sin panel web
    check(pg.evaluate("typeof Nexus.ui.admin === 'undefined' && !Nexus.backend.admin"), 'la web no tiene panel ni API de administración')
    check(pg.locator('[href="#/admin"], .auth-admin-link, #au-admin').count() == 0, 'sin enlaces al panel en la barra lateral ni en el menú')
    pg.evaluate("location.hash = '#/admin'"); pg.wait_for_timeout(400)
    check(pg.locator('.adm, #admin-screen').count() == 0, '#/admin ya no abre nada')

    # Pop-up
    pg.evaluate(f"""(() => {{ const f = {SET_ADMIN}; f((A) => {{ A.messages.ana_01 = [{{ id: 'm1', title: 'Torneo', body: 'El sábado a las 18:00', kind: 'warn', at: Date.now(), by: 'Jefe' }}]; }}); }})()""")
    pg.evaluate("Nexus.services.notices.check()"); pg.wait_for_timeout(800)
    check(pg.locator('.notice-modal').count() == 1 and 'Torneo' in pg.inner_text('.notice-modal'), 'el pop-up enviado desde el panel le aparece al jugador')
    pg.locator('.notice-modal .modal-buttons .btn, .notice-modal button').last.click(); pg.wait_for_timeout(400)
    check(pg.evaluate("Nexus.storage.get('ldb').admin.messages.ana_01[0].readAt > 0"), 'al cerrarlo queda como leído (lo ve el panel)')

    # Mantenimiento
    pg.evaluate(f"""(() => {{ const f = {SET_ADMIN}; f((A) => {{ A.maintenance = {{ on: true, message: 'Volvemos a las 18:00', since: Date.now(), by: 'Jefe' }}; }}); }})()""")
    pg.evaluate("Nexus.services.notices.check()"); pg.wait_for_timeout(600)
    check(pg.locator('#maint-screen').is_visible() and 'Volvemos a las 18:00' in pg.inner_text('#maint-screen'), 'mantenimiento: pantalla fija con el mensaje')
    check(pg.locator('#maint-screen [data-maint=admin]').count() == 0, 'mantenimiento: sin botón de acceso al panel')
    pg.evaluate(f"""(() => {{ const f = {SET_ADMIN}; f((A) => {{ A.maintenance.on = false; }}); }})()""")
    pg.evaluate("Nexus.services.notices.check()"); pg.wait_for_timeout(600)
    check(pg.locator('#maint-screen').count() == 0, 'mantenimiento: se quita sola al desactivarlo')

    # Suspensión
    pg.evaluate(f"""(() => {{ const f = {SET_ADMIN}; f((A) => {{ A.suspended.ana_01 = {{ reason: 'Trampas', until: Date.now() + 86400000, at: Date.now(), by: 'Jefe' }}; }}); }})()""")
    for _ in range(10):
        if not pg.evaluate("Nexus.services.users.current()"): break
        pg.evaluate("Nexus.services.notices.check()"); pg.wait_for_timeout(500)
    check(not pg.evaluate("Nexus.services.users.current()") and 'Trampas' in pg.inner_text('body'), 'suspensión: cierra la sesión y explica el motivo')

    # Cuenta administradora: franja en vez de pantalla
    ctx2 = b.new_context(viewport={'width': 1366, 'height': 820}); ctx2.add_init_script("window.NEXUS_LOCAL_ADMIN = { users: ['Jefe'] };")
    pg2 = ctx2.new_page(); pg2.on('pageerror', lambda e: errs.append(str(e)))
    pg2.goto(URL); register(pg2, 'Jefe')
    pg2.evaluate(f"""(() => {{ const f = {SET_ADMIN}; f((A) => {{ A.maintenance = {{ on: true, message: 'x', since: Date.now(), by: 'Jefe' }}; }}); }})()""")
    pg2.evaluate("Nexus.services.notices.check()"); pg2.wait_for_timeout(600)
    check(pg2.locator('#maint-band').is_visible() and pg2.locator('#maint-screen').count() == 0 and pg2.locator('#maint-band button').count() == 0, 'administrador: sólo una franja (sin botón al panel web)')
    pg2.evaluate(f"""(() => {{ const f = {SET_ADMIN}; f((A) => {{ A.maintenance.on = false; }}); }})()""")

    check(not errs, f'sin errores de JS {errs[:2]}')
    b.close()
print('\nRESULT: ' + ('OK' if not bad else f'FALLOS: {len(bad)}')); sys.exit(1 if bad else 0)
