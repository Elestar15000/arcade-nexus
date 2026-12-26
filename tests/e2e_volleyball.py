"""Vóley playa: menú, Nexito con su ropa, contra la CPU (teclado, pausa, guardado, victoria y logros), 2 jugadores, ajustes,
online en tiempo real entre dos navegadores (cada uno con su conjunto, respuesta inmediata del invitado, puntos, abandono) y
móvil (pide girar, pantalla completa en horizontal, mandos táctiles).   python3 tests/e2e_volleyball.py"""
import pathlib, subprocess, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, local_mode
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path('/tmp/shots'); SHOTS.mkdir(exist_ok=True)
PORTS = (18895, 18896)
BROKERS = [f'ws://localhost:{p}' for p in PORTS]
URL = f'file://{ROOT}/index.html'
HOOK = """() => { const g = Nexus.games.registry.get('volleyball'); const m = g.mount; g.mount = (r) => (window.__vb = m(r)); }"""
WEAR = """(o) => { const pet = Nexus.services.pet; pet.outfit = () => ({ 'pet-hat': o[0], 'pet-glasses': o[1], 'pet-scarf': o[2], 'pet-dome': '' }); }"""
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m, flush=True); (not c) and bad.append(m)
brokers = [subprocess.Popen(['node', str(ROOT / 'tests/mqtt_test_broker.mjs'), str(p)], stdout=subprocess.DEVNULL) for p in PORTS]
time.sleep(0.6)

def player(browser, name, errs, mobile=False, wear=None):
    ctx = browser.new_context(**({'viewport': {'width': 390, 'height': 844}, 'has_touch': True, 'is_mobile': True} if mobile else {'viewport': {'width': 1100, 'height': 760}}))
    page = ctx.new_page()
    page.on('pageerror', lambda e: errs.append(f'{name}: {e}'))
    page.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text and errs.append(f'{name}: {m.text}'))
    local_mode(page, BROKERS)
    page.goto(URL); register(page, name, 'secreta1'); page.evaluate(HOOK)
    page.evaluate("Nexus.services.settings.set('volleyball.scene', 'day')")
    if wear: page.evaluate(WEAR, wear)
    return page

def open_game(page):
    if page.evaluate('location.hash').startswith('#/game/'): page.goto(URL + '#/home'); page.wait_for_timeout(150)
    page.goto(URL + '#/game/volleyball'); page.wait_for_function('window.__vb && !window.__vb.destroyed'); page.wait_for_timeout(200)

# La bola cae en el campo del equipo indicado
DROP = """([team, score]) => { const st = __vb.st; st.phase = 'live'; st.score = score.slice(); st.touches = 0; st.side = team; st.p[team].x = team ? 940 : 60;
    Object.assign(st.ball, { x: team ? 620 : 380, y: 380, vx: 0, vy: 200 }); }"""
LOOKS = "__vb.sprites.map(s => [s.outfit['pet-hat'], s.outfit['pet-glasses'], s.outfit['pet-scarf']].join())"

try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--disable-features=WebRtcHideLocalIpsWithMdns'])
        errs = []
        A = player(b, 'Ana', errs, wear=['nx-corona', 'nx-gafas-sol', 'nx-capa'])
        A.goto(URL + '#/library'); A.wait_for_timeout(300)
        check(A.locator('a.game-card[href="#/game/volleyball"]').count() == 1, 'vóley playa en la biblioteca')
        open_game(A)
        check(A.locator('.vb-choice').count() == 3 and A.locator('.vb-rules').count() == 1, 'menú: CPU, 2 jugadores, online y reglas')
        check(not A.locator('#vb-turn').is_visible(), 'en un ordenador no pide girar nada')

        # ── Contra la CPU ──
        A.click('[data-do=go-cpu]'); check(A.locator('.ax-mode').count() == 4, '4 niveles')
        A.click('.ax-mode[data-mode=normal]'); A.click('[data-do=start]'); A.wait_for_timeout(300)
        check(A.evaluate("__vb.kind === 'cpu' && __vb.phase === 'play' && __vb.st.target === 11"), 'partido contra la CPU a 11 puntos')
        looks = A.evaluate(LOOKS)
        check(looks[0] == 'nx-corona,nx-gafas-sol,nx-capa', 'tu Nexito juega con su sombrero, accesorio y ropa')
        check(looks[1] != looks[0] and len(looks[1]) > 4, f'la CPU lleva otro conjunto ({looks[1]})')
        plain = A.evaluate("(() => { const d = document.createElement('div'); d.innerHTML = Nexus.ui.art.nexito({ outfit: {} }); return d.querySelectorAll('svg *').length; })()")
        check(A.evaluate("__vb.sprites[0].el.querySelectorAll('svg *').length") > plain + 6, 'las prendas están dibujadas en la pista')
        # Los pies del dibujo caen donde dice la lógica
        d = A.evaluate("""(() => { const s = __vb.sprites[0].el.getBoundingClientRect(), g = document.querySelector('#vb-stage').getBoundingClientRect(), k = document.querySelector('#vb-stage').clientWidth / __vb.cv.lw;
            return [s.left - g.left - 2 - __vb.sx(__vb.st.p[0].x) * k, s.top - g.top - 2 - Nexus.games.volleyballLogic.GROUND * k]; })()""")
        check(abs(d[0]) < 4 and abs(d[1]) < 5, f'el dibujo está en su sitio ({d[0]:.1f}, {d[1]:.1f})')
        A.evaluate("Nexus.games.volleyballLogic.placeServe(__vb.st, 0)")
        x0 = A.evaluate('__vb.st.p[0].x'); A.keyboard.down('ArrowRight'); A.wait_for_timeout(300); A.keyboard.up('ArrowRight')
        check(A.evaluate('__vb.st.p[0].x') > x0 + 40, '→ mueve a tu Nexito')
        A.keyboard.press('ArrowUp'); A.wait_for_timeout(120)
        check(A.evaluate("__vb.st.phase") == 'live', 'saltar lanza la bola para sacar')
        A.keyboard.press('w'); A.wait_for_timeout(120)
        check(A.evaluate("!__vb.st.p[0].ground || __vb.st.phase !== 'live'"), 'W también salta')
        A.screenshot(path=str(SHOTS / 'volleyball_cpu.png'))
        A.keyboard.press('p'); A.wait_for_timeout(150)
        check(A.evaluate("__vb.phase") == 'paused' and 'PAUSA' in A.inner_text('#vb-overlay'), 'P pausa')
        A.evaluate("__vb.st.score = [4, 2]; __vb.save()"); rival = A.evaluate(LOOKS)[1]
        A.goto(URL + '#/home'); A.wait_for_timeout(200); open_game(A)
        check(A.evaluate("__vb.kind === 'cpu' && __vb.phase === 'paused' && __vb.st.score.join() === '4,2'") and A.evaluate(LOOKS)[1] == rival, 'partido recuperado en pausa, con el mismo rival')
        A.click('[data-do=resume]'); A.wait_for_timeout(200)
        check(A.evaluate("__vb.phase") == 'play', 'seguir tras la pausa')
        A.evaluate("__vb.count = 0"); A.evaluate("__vb.st.stats[0].smashPoints = 6"); A.evaluate(DROP, [1, [10, 0]])
        A.wait_for_selector('.modal-overlay.active .modal-stats-grid', timeout=9000)
        t = A.inner_text('.modal-overlay.active')
        check('VICTORIA' in t and '11 – 0' in t, 'punto 11: victoria')
        check(A.evaluate("Nexus.services.progress.stats('volleyball').byMode.normal.wins") == 1, 'victoria registrada en Normal')
        um = A.evaluate("Nexus.services.achievements.unlockedMap()")
        check(all(um.get(k) for k in ('vb_first', 'vb_normal', 'vb_smash', 'vb_clean')), 'logros: primera victoria, Normal, remates y sin puntos en contra')
        A.evaluate('Nexus.ui.modal.closeAll()'); A.wait_for_timeout(300)
        check(A.evaluate("Nexus.storage.get('run:' + Nexus.services.users.current().id + ':volleyball')") is None, 'al acabar se borra el guardado')

        # ── 2 jugadores ──
        A.evaluate("__vb.showHome()"); A.click('[data-do=local]'); A.wait_for_timeout(200)
        A.evaluate("Nexus.games.volleyballLogic.placeServe(__vb.st, 0)")
        x1, x2 = A.evaluate("__vb.st.p.map(p => p.x)")
        A.keyboard.down('a'); A.keyboard.down('ArrowLeft'); A.wait_for_timeout(300); A.keyboard.up('a'); A.keyboard.up('ArrowLeft')
        n1, n2 = A.evaluate("__vb.st.p.map(p => p.x)")
        check(n1 < x1 - 30 and n2 < x2 - 30, 'A mueve al de la izquierda y ← al de la derecha, a la vez')
        A.evaluate(DROP, [0, [3, 10]]); A.wait_for_selector('.modal-overlay.active .modal-stats-grid', timeout=9000)
        check('GANA LA DERECHA' in A.inner_text('.modal-overlay.active') and bool(A.evaluate("Nexus.services.achievements.unlockedMap().vb_local")), 'final a dos y su logro')
        A.evaluate('Nexus.ui.modal.closeAll()'); A.wait_for_timeout(300)
        A.click('.game-settings-btn'); A.wait_for_timeout(250)
        check(A.locator('.modal-overlay.active [data-choice="volleyball.points"]').count() >= 1 and A.locator('.modal-overlay.active [data-choice="volleyball.scene"]').count() >= 1, 'ajustes: puntos y playa')
        A.keyboard.press('Escape'); A.wait_for_timeout(200)
        A.evaluate("Nexus.services.settings.set('volleyball.scene', 'night')"); A.wait_for_timeout(200)
        check(A.evaluate("__vb.scene.id") == 'night', 'el ajuste de la playa se aplica al momento')

        # ── Online ──
        B = player(b, 'Bruno', errs, wear=['nx-pirata', 'nx-parche', ''])
        open_game(A); open_game(B)
        A.click('[data-do=go-online]'); B.click('[data-do=go-online]')
        A.wait_for_selector('.ol-status[data-state=online]', timeout=8000)
        A.click('[data-ol-do=create]'); A.wait_for_selector('.ol-code-big', timeout=8000)
        code = A.evaluate('__vb.lobby.code')
        B.wait_for_selector(f'[data-ol-do=join][data-code="{code}"]', timeout=8000); B.click(f'[data-ol-do=join][data-code="{code}"]')
        A.wait_for_selector('.ol-seats', timeout=15000); B.wait_for_selector('.ol-seats', timeout=15000)
        B.click('[data-ol-do=ready]'); A.wait_for_function('__vb.lobby.net.ready[1]', timeout=6000); A.click('[data-ol-do=ready]')
        for X in (A, B): X.wait_for_function("__vb.kind === 'online' && __vb.phase === 'play'", timeout=8000)
        check(A.evaluate("__vb.me") == 0 and B.evaluate("__vb.me") == 1 and B.evaluate("__vb.mirror"), 'online: el invitado también se ve a la izquierda')
        A.wait_for_function(f"{LOOKS}[1] === 'nx-pirata,nx-parche,'", timeout=5000); B.wait_for_function(f"{LOOKS}[0] === 'nx-corona,nx-gafas-sol,nx-capa'", timeout=5000)
        check(True, 'online: cada uno ve el Nexito del otro con su propia ropa')
        A.evaluate("Nexus.games.volleyballLogic.placeServe(__vb.st, 1)"); B.wait_for_function("__vb.st.server === 1 && __vb.st.phase === 'serve'", timeout=4000)
        xb = B.evaluate("__vb.st.p[1].x")
        B.keyboard.down('ArrowRight'); B.wait_for_timeout(60); quick = B.evaluate("__vb.st.p[1].x"); B.wait_for_timeout(260); B.keyboard.up('ArrowRight')
        check(quick < xb, 'online: el invitado se mueve al momento (→ es hacia la red, reflejado)')
        A.wait_for_timeout(400)
        pa, pb = A.evaluate("__vb.st.p[1].x"), B.evaluate("__vb.st.p[1].x")
        check(pa < xb - 25 and abs(pa - pb) < 6, f'online: los dos coinciden en dónde está ({pa:.0f} / {pb:.0f})')
        B.keyboard.press('ArrowUp'); A.wait_for_function("__vb.st.phase === 'live'", timeout=4000); B.wait_for_function("__vb.st.phase === 'live'", timeout=4000)
        check(True, 'online: el saque del invitado sale en los dos')
        A.wait_for_timeout(300); B.screenshot(path=str(SHOTS / 'volleyball_online_guest.png'))
        A.wait_for_function("__vb.st.phase === 'serve'", timeout=12000)
        A.evaluate(DROP, [1, [2, 1]]); B.wait_for_function("__vb.st.score.join() === '3,1'", timeout=5000)
        check('show' in B.get_attribute('#vb-flash', 'class'), 'online: el punto llega al invitado')
        # El invitado con el móvil en vertical: el saque espera
        A.wait_for_function("__vb.st.phase === 'serve'", timeout=6000); B.evaluate("__vb.turned = true"); A.wait_for_function("__vb.remote.turned", timeout=3000)
        t0 = A.evaluate("__vb.st.timer"); A.wait_for_timeout(500)
        check(abs(A.evaluate("__vb.st.timer") - t0) < 0.12, 'online: si el rival tiene que girar el móvil, el saque espera')
        B.evaluate("__vb.turned = false")
        B.evaluate("__vb.lobby.send({ t: 'resign' }); __vb.st.winner = 0; __vb.st.phase = 'over'; __vb.finish('resign')")
        A.wait_for_selector('.modal-overlay.active .modal-stats-grid', timeout=8000)
        check('VICTORIA' in A.inner_text('.modal-overlay.active') and A.evaluate("Nexus.services.progress.stats('volleyball').byMode.online.played") == 1, 'online: si el rival se rinde, ganas y se registra')
        A.context.close(); B.context.close()

        # ── Móvil ──
        M = player(b, 'Mia', errs, mobile=True, wear=['nx-vaquero', '', 'nx-bandana'])
        open_game(M)
        check(M.locator('.vb-turn-hint').is_visible() and not M.locator('#vb-turn').is_visible(), 'móvil en vertical: el menú se ve y avisa de que se juega en horizontal')
        check(M.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), 'móvil: sin scroll horizontal')
        M.screenshot(path=str(SHOTS / 'volleyball_mobile_menu.png'))
        M.tap('[data-do=go-cpu]'); M.tap('[data-do=start]'); M.wait_for_timeout(400)
        check(M.locator('#vb-turn').is_visible() and 'Gira el móvil' in M.inner_text('#vb-turn'), 'móvil en vertical: al jugar pide girar la pantalla')
        t0 = M.evaluate("__vb.st.time"); M.wait_for_timeout(400)
        check(M.evaluate("__vb.st.time") == t0, 'el partido espera mientras está en vertical')
        M.screenshot(path=str(SHOTS / 'volleyball_mobile_turn.png'))
        M.set_viewport_size({'width': 844, 'height': 390}); M.wait_for_timeout(500)
        check(not M.locator('#vb-turn').is_visible() and M.evaluate("document.querySelector('.volleyball').classList.contains('vb-full')"), 'al girarlo, la pista ocupa la pantalla')
        bb = M.locator('#vb-stage').bounding_box()
        check(bb['height'] >= 375 and bb['width'] >= 820 and bb['x'] >= 0 and bb['x'] + bb['width'] <= 845, f"pista a pantalla completa ({bb['width']:.0f}×{bb['height']:.0f})")
        top = M.evaluate("[[20, 40], [20, 200], [400, 20]].every(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest('.volleyball'); })")
        check(top, 'ni el menú lateral ni la barra de arriba tapan la pista')
        M.wait_for_function("__vb.count <= 0 && __vb.st.time > 0", timeout=6000); check(True, 'cuenta atrás y sigue')
        M.evaluate("Nexus.games.volleyballLogic.placeServe(__vb.st, 0)")
        PT = """([sel, type, fx]) => { const el = document.querySelector(sel), r = el.getBoundingClientRect(); el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 5, clientX: r.left + r.width * fx, clientY: r.top + r.height * .6 })); }"""
        x0 = M.evaluate("__vb.st.p[0].x")
        M.evaluate(PT, ['[data-lr="0"]', 'pointerdown', .8]); M.wait_for_timeout(300); x1 = M.evaluate("__vb.st.p[0].x")
        M.evaluate(PT, ['[data-lr="0"]', 'pointermove', .2]); M.wait_for_timeout(450); x2 = M.evaluate("__vb.st.p[0].x"); M.evaluate(PT, ['[data-lr="0"]', 'pointerup', .2])
        check(x1 > x0 + 30 and x2 < x1 - 30, 'mando táctil: ▶ y, deslizando el dedo, ◀')
        M.evaluate(PT, ['[data-jump="0"]', 'pointerdown', .5]); M.evaluate(PT, ['[data-jump="0"]', 'pointerup', .5]); M.wait_for_timeout(200)
        check(M.evaluate("__vb.st.phase") == 'live', 'mando táctil: un toque corto en ▲ saca')
        M.wait_for_timeout(300); M.screenshot(path=str(SHOTS / 'volleyball_mobile_land.png'))
        M.set_viewport_size({'width': 390, 'height': 844}); M.wait_for_timeout(300)
        check(M.locator('#vb-turn').is_visible(), 'si se vuelve a poner en vertical, lo vuelve a pedir')
        M.tap('#vb-turn-exit'); M.wait_for_timeout(200)
        check(not M.locator('#vb-turn').is_visible() and M.locator('.vb-choice').count() == 3, 'se puede volver al menú sin girar')
        M.set_viewport_size({'width': 844, 'height': 390}); M.wait_for_timeout(400); M.screenshot(path=str(SHOTS / 'volleyball_mobile_land_menu.png'))
        M.tap('.vb-overlay [data-nav-open]'); M.wait_for_timeout(400)
        check(M.evaluate("(() => { const l = document.querySelector('#sidebar .nav-item').getBoundingClientRect(); return document.querySelector('#sidebar').contains(document.elementFromPoint(l.left + 20, l.top + 10)); })()"), 'móvil: ☰ abre la navegación de la web'); M.screenshot(path=str(SHOTS / 'volleyball_nav.png')); M.mouse.click(836, 200); M.wait_for_timeout(300)
        M.tap('[data-do=local]'); M.wait_for_timeout(400)
        check(M.locator('[data-lr="1"]').is_visible() and M.locator('[data-jump="1"]').is_visible(), 'a dos en el móvil: un juego de botones por lado')
        M.screenshot(path=str(SHOTS / 'volleyball_mobile_two.png'))
        M.tap('#vb-pause-m'); M.wait_for_timeout(200); check(M.evaluate("__vb.phase") == 'paused', 'botón de pausa en la pista')

        real = [e for e in errs if 'fonts.g' not in e]
        check(not real, 'sin errores de JavaScript' + ('' if not real else ': ' + ' | '.join(real[:5])))
        b.close()
finally:
    for pr in brokers: pr.terminate()

print('\n' + ('TODO OK' if not bad else f'{len(bad)} FALLOS'))
sys.exit(1 if bad else 0)
