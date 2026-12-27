"""Recuperar contraseña (modo local): código al registrarse, «¿Has olvidado tu contraseña?», código nuevo desde Perfil."""
import sys, os, time, re
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from helpers import accept_legal, skip_avatar_onboarding, dismiss_recovery_code

ROOT = 'file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'index.html'))
bad = 0
def ok(c, m):
    global bad
    print(('PASS ' if c else 'FAIL ') + m)
    if not c: bad += 1

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1280, 'height': 860})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(ROOT)
    pg.wait_for_selector('#auth-screen:not([hidden])')
    pg.click('.auth-tab[data-tab=register]')
    pg.fill('#au-name', 'Olvidona'); pg.fill('#au-pass', 'primera1'); pg.fill('#au-pass2', 'primera1'); pg.check('#au-accept')
    pg.click('#au-submit'); pg.wait_for_selector('#shell:not([hidden])')
    pg.wait_for_selector('#rc-ok', timeout=4000)
    code = pg.inner_text('.rc-code').replace('\n', '-')
    ok(re.fullmatch(r'[A-Z2-9]{4}(-[A-Z2-9]{4}){3}', code) is not None, 'al registrarse se enseña el código: ' + code)
    ok(not pg.query_selector('.avp'), 'el selector de avatar espera a que se cierre el código')
    pg.click('.modal:has(.rc-box) .modal-buttons .btn-primary'); time.sleep(.4)
    ok(pg.query_selector('#rc-ok') is not None, 'sin marcar «Lo he guardado» no se cierra')
    pg.screenshot(path='/tmp/rc_modal.png')
    pg.check('#rc-ok'); pg.click('.modal:has(.rc-box) .modal-buttons .btn-primary')
    pg.wait_for_selector('#rc-ok', state='detached')
    skip_avatar_onboarding(pg)
    # Cerrar sesión y recuperar
    pg.evaluate("Nexus.app.logout()"); pg.wait_for_selector('#auth-screen:not([hidden])')
    ok(pg.query_selector('.auth-forgot button') is not None, 'el inicio tiene «¿Has olvidado tu contraseña?»')
    pg.click('.auth-forgot button'); pg.wait_for_selector('#au-code')
    ok(pg.input_value('#au-name') == 'Olvidona', 'recuperar: el usuario ya viene escrito')
    pg.fill('#au-code', 'ZZZZ-ZZZZ-ZZZZ-ZZZZ'); pg.fill('#au-pass', 'nueva123'); pg.fill('#au-pass2', 'nueva123'); pg.click('#au-submit')
    pg.wait_for_selector('#au-error:not([hidden])'); ok('código' in pg.inner_text('#au-error'), 'código incorrecto: ' + pg.inner_text('#au-error'))
    pg.fill('#au-code', ''); pg.type('#au-code', code.replace('-', '').lower())
    ok(pg.input_value('#au-code') == code, 'el código se formatea solo (mayúsculas y guiones)')
    pg.screenshot(path='/tmp/rc_form.png')
    pg.click('#au-submit'); pg.wait_for_selector('#shell:not([hidden])')
    code2 = dismiss_recovery_code(pg, 15000)
    ok(code2 and code2 != code, 'tras recuperar se entra y se da un código nuevo')
    pg.evaluate("Nexus.app.logout()"); pg.wait_for_selector('#auth-screen:not([hidden])')
    pg.fill('#au-name', 'Olvidona'); pg.fill('#au-pass', 'nueva123'); pg.click('#au-submit'); pg.wait_for_selector('#shell:not([hidden])')
    ok(True, 'entra con la contraseña nueva')
    # Los términos se aceptaron al registrarse: el aviso no vuelve a salir al entrar (se guardaba donde no llegaba al servidor)
    ok(pg.evaluate("Nexus.ui.legal.accepted()"), 'los términos aceptados al registrarse siguen aceptados tras cerrar sesión')
    ok(not accept_legal(pg, 2500), 'el aviso de privacidad no se repite en cada entrada')
    pg.evaluate("Nexus.services.settings.reset()"); ok(pg.evaluate("Nexus.ui.legal.accepted()"), 'restablecer ajustes no olvida la aceptación')
    # Perfil: nuevo código
    pg.evaluate("location.hash = '#/profile'"); pg.wait_for_selector('#pf-rc')
    pg.click('#pf-rc'); pg.fill('#rc-pw', 'nueva123'); pg.click('.modal:has(#rc-pw) .modal-buttons .btn-primary')
    code3 = dismiss_recovery_code(pg)
    ok(code3 and code3 not in (code, code2), 'perfil: genera un código nuevo')
    pg.screenshot(path='/tmp/rc_profile.png')
    # Cuenta sin código: al entrar se avisa (a los 2,5 s) y desde el aviso se puede crear
    pg.evaluate("() => { const U = Nexus.services.users; U.lastRecoveryCode = ''; U.current().recovery = false; Nexus.bus.emit('user:login', U.current()); }")
    try: pg.wait_for_selector('text=Protege tu cuenta', timeout=6000); nag = True
    except Exception: nag = False
    ok(nag, 'cuenta sin código: sale el aviso «Protege tu cuenta»')
    if nag:
        pg.click('.modal-overlay.active .modal-buttons .btn-primary'); pg.wait_for_selector('#rc-pw'); ok(True, 'el aviso lleva a crear el código')
    ok(not errs, 'sin errores JS ' + str(errs[:2]))
    b.close()
print('\nFALLOS: %d' % bad if bad else '\nRESULT: OK'); sys.exit(1 if bad else 0)
