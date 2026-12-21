"""Avisos al jugador: mantenimiento, pop-ups y suspensión. No hay panel de administración en la web: las acciones se
hacen como las hace el panel de escritorio (localAdmin del Worker) sobre la sesión del servidor de desarrollo de la
prueba. También comprueba que no queda rastro del panel web.
python3 tests/e2e_notices.py"""
import sys, pathlib, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, dev_admin
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = f'file://{ROOT}/index.html'
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); (not c) and bad.append(m)

BIG = 4102444800000   # 2100: «indefinida» a efectos de la prueba

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 820})
    errs = []
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); register(pg, 'Ana_01')

    # Sin panel web
    check(pg.evaluate("typeof Nexus.ui.admin === 'undefined' && !Nexus.backend.admin"), 'la web no tiene panel ni API de administración')
    check(pg.locator('[href="#/admin"], .auth-admin-link, #au-admin').count() == 0, 'sin enlaces al panel en la barra lateral ni en el menú')
    pg.evaluate("location.hash = '#/admin'"); pg.wait_for_timeout(400)
    check(pg.locator('.adm, #admin-screen').count() == 0, '#/admin ya no abre nada')

    # Pop-up
    dev_admin(pg, '/api/admin/message', {'to': ['Ana_01'], 'title': 'Torneo', 'body': 'El sábado a las 18:00', 'kind': 'warn'})
    pg.evaluate("Nexus.services.notices.check()"); pg.wait_for_timeout(800)
    check(pg.locator('.notice-modal').count() == 1 and 'Torneo' in pg.inner_text('.notice-modal'), 'el pop-up enviado desde el panel le aparece al jugador')
    pg.locator('.notice-modal .modal-buttons .btn, .notice-modal button').last.click(); pg.wait_for_timeout(400)
    pg.wait_for_timeout(600)
    msgs = dev_admin(pg, '/api/admin/user?name=ana_01', method='GET').get('messages', [])
    check(len(msgs) == 1 and msgs[0].get('readAt'), 'al cerrarlo queda como leído (lo ve el panel)')

    # Mantenimiento
    dev_admin(pg, '/api/admin/maintenance', {'on': True, 'message': 'Volvemos a las 18:00'})
    pg.evaluate("Nexus.services.notices.check()"); pg.wait_for_timeout(600)
    check(pg.locator('#maint-screen').is_visible() and 'Volvemos a las 18:00' in pg.inner_text('#maint-screen'), 'mantenimiento: pantalla fija con el mensaje')
    check(pg.locator('#maint-screen [data-maint=admin]').count() == 0, 'mantenimiento: sin botón de acceso al panel')
    dev_admin(pg, '/api/admin/maintenance', {'on': False})
    pg.evaluate("Nexus.services.notices.check()"); pg.wait_for_timeout(600)
    check(pg.locator('#maint-screen').count() == 0, 'mantenimiento: se quita sola al desactivarlo')

    # Suspensión
    dev_admin(pg, '/api/admin/suspend', {'name': 'Ana_01', 'reason': 'Trampas', 'days': 1})
    for _ in range(10):
        if not pg.evaluate("Nexus.services.users.current()"): break
        pg.evaluate("Nexus.services.notices.check()"); pg.wait_for_timeout(500)
    check(not pg.evaluate("Nexus.services.users.current()") and 'Trampas' in pg.inner_text('body'), 'suspensión: cierra la sesión y explica el motivo')

    # Cuenta administradora: franja en vez de pantalla
    ctx2 = b.new_context(viewport={'width': 1366, 'height': 820})
    pg2 = ctx2.new_page(); pg2.on('pageerror', lambda e: errs.append(str(e)))
    pg2.goto(URL); register(pg2, 'Jefe')
    dev_admin(pg2, '/api/admin/maintenance', {'on': True, 'message': 'x'})
    pg2.evaluate("Nexus.services.notices.check()"); pg2.wait_for_timeout(600)
    check(pg2.locator('#maint-band').is_visible() and pg2.locator('#maint-screen').count() == 0 and pg2.locator('#maint-band button').count() == 0, 'administrador: sólo una franja (sin botón al panel web)')
    dev_admin(pg2, '/api/admin/maintenance', {'on': False})

    check(not errs, f'sin errores de JS {errs[:2]}')
    b.close()
print('\nRESULT: ' + ('OK' if not bad else f'FALLOS: {len(bad)}')); sys.exit(1 if bad else 0)
