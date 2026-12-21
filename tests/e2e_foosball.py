"""Futbolín (Tsunami): menú, contra la CPU (barras con el ratón, chut cargado, pausa, guardado), victoria y logros,
2 jugadores con teclado, ajustes del juego, online en tiempo real entre dos navegadores (mando del invitado, foto del
anfitrión, goles, abandono) y móvil en vertical. Arranca dos brokers MQTT locales.   python3 tests/e2e_foosball.py"""
import pathlib, subprocess, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, local_mode
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path('/tmp/shots'); SHOTS.mkdir(exist_ok=True)
PORTS = (18891, 18892)
BROKERS = [f'ws://localhost:{p}' for p in PORTS]
URL = f'file://{ROOT}/index.html'
HOOK = """() => { const g = Nexus.games.registry.get('foosball'); const m = g.mount; g.mount = (r) => (window.__fb = m(r)); }"""
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); (not c) and bad.append(m)
brokers = [subprocess.Popen(['node', str(ROOT / 'tests/mqtt_test_broker.mjs'), str(p)], stdout=subprocess.DEVNULL) for p in PORTS]
time.sleep(0.6)

def player(browser, name, errs, mobile=False):
    ctx = browser.new_context(**({'viewport': {'width': 390, 'height': 840}, 'has_touch': True, 'is_mobile': True} if mobile else {'viewport': {'width': 1366, 'height': 860}}))
    page = ctx.new_page()
    page.on('pageerror', lambda e: errs.append(f'{name}: {e}'))
    page.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text and errs.append(f'{name}: {m.text}'))
    local_mode(page, BROKERS)
    page.goto(URL); register(page, name, 'secreta1'); page.evaluate(HOOK)
    return page

def open_game(page):
    if page.evaluate('location.hash').startswith('#/game/'): page.goto(URL + '#/home'); page.wait_for_timeout(150)
    page.goto(URL + '#/game/foosball'); page.wait_for_timeout(500)

def screen(page, x, y):
    """Coordenadas del campo → píxeles (campo sin girar ni reflejar)."""
    bb = page.locator('#fb-canvas').bounding_box()
    lw, lh = page.evaluate('[__fb.cv.lw, __fb.cv.lh]')
    return bb['x'] + (x + 46) / lw * bb['width'], bb['y'] + (y + 46) / lh * bb['height']

SCORE_INTO = """([team, score]) => { const st = __fb.st; st.phase = 'live'; st.score = score.slice(); const b = st.ball;
    b.x = team === 0 ? Nexus.games.foosballLogic.W + 4 : -4; b.y = Nexus.games.foosballLogic.H / 2; b.vx = team === 0 ? 600 : -600; b.vy = 0; }"""

try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--disable-features=WebRtcHideLocalIpsWithMdns'])
        errs = []
        A = player(b, 'Ana', errs)
        A.goto(URL + '#/library'); A.wait_for_timeout(300)
        check(A.locator('a.game-card[href="#/game/foosball"]').count() == 1, 'futbolín en la biblioteca')
        open_game(A)
        check(A.locator('.fb-choice').count() == 3 and A.locator('.fb-rules').count() == 1, 'menú: CPU, 2 jugadores, online y reglas')
        A.screenshot(path=str(SHOTS / 'foosball_menu.png'))

        # ── Contra la CPU ──
        A.click('[data-do=go-cpu]'); A.wait_for_timeout(150)
        check(A.locator('.ax-mode').count() == 4, '4 niveles')
        A.click('.ax-mode[data-mode=normal]'); A.click('[data-do=start]'); A.wait_for_timeout(400)
        check(A.evaluate("__fb.kind === 'cpu' && __fb.phase === 'play' && __fb.st.target === 5"), 'partido contra la CPU a 5 goles')
        A.mouse.move(*screen(A, 500, 120)); A.wait_for_timeout(300)
        midOff = "__fb.st.bars.find(b => b.team === 0 && b.role === 'mid').off"
        o0 = A.evaluate(midOff)
        A.mouse.move(*screen(A, 500, 150)); A.wait_for_timeout(300)
        check(abs(A.evaluate(midOff) - min(50, o0 + 30)) < 1.5, 'la barra bajo el ratón se mueve entera lo mismo que el ratón')
        # Recorrer el campo de arriba abajo: la barra va siempre en el mismo sentido y sin saltos de una figura a otra
        A.mouse.move(*screen(A, 500, 30)); A.wait_for_timeout(300)
        seq = []
        for yy in range(30, 540, 30):
            A.mouse.move(*screen(A, 500, yy)); A.wait_for_timeout(60); seq.append(A.evaluate(midOff))
        jumps = [seq[i + 1] - seq[i] for i in range(len(seq) - 1)]
        check(all(-0.5 <= d <= 31 for d in jumps), f'sin saltos al recorrer los medios ({[round(x) for x in seq]})')
        offs = A.evaluate("__fb.st.bars.filter(b => b.team === 0).map(b => b.off)")
        A.mouse.move(*screen(A, 470, 420)); A.wait_for_timeout(300)
        offs2 = A.evaluate("__fb.st.bars.filter(b => b.team === 0).map(b => b.off)")
        check(offs2[0] == offs[0] and offs2[1] == offs[1] and offs2[3] == offs[3] and offs2[2] != offs[2], 'sólo se mueve la barra bajo el ratón (medios); portero, defensas y delanteros quietos')
        # Levantar los medios con clic derecho y pasar a los delanteros: siguen levantados
        A.mouse.click(*screen(A, 470, 420), button='right'); A.wait_for_timeout(300)
        A.mouse.move(*screen(A, 700, 200)); A.wait_for_timeout(400)
        st_m = A.evaluate("(() => { const bs = __fb.st.bars.filter(b => b.team === 0); return [bs[2].lock, bs[2].theta, bs[3].lock, __fb.activeBars[0] === bs[3].i]; })()")
        check(st_m[0] is True and st_m[1] > 1.2 and st_m[2] is False and st_m[3], 'los medios siguen levantados al pasar a los delanteros (barra activa)')
        A.mouse.click(*screen(A, 450, 300), button='right'); A.wait_for_timeout(400)
        check(A.evaluate("__fb.st.bars.filter(b => b.team === 0)[2].lock") is False, 'clic derecho otra vez en los medios los baja')
        A.mouse.move(*screen(A, 500, 120)); A.wait_for_timeout(300)
        A.mouse.down(); A.wait_for_timeout(350)
        check(A.evaluate("__fb.st.teams[0].phase") == 'charge', 'mantener el clic carga el chut')
        A.screenshot(path=str(SHOTS / 'foosball_charge.png'))
        A.mouse.up(); A.wait_for_timeout(100)
        check(A.evaluate("__fb.st.stats[0].shots") >= 1, 'al soltar, chuta')
        A.wait_for_timeout(1500)
        check(A.evaluate("__fb.st.phase") in ('live', 'goal', 'serve'), 'el partido avanza (saque y bola en juego)')
        A.screenshot(path=str(SHOTS / 'foosball_cpu.png'))
        # Pausa y guardado
        A.keyboard.press('p'); A.wait_for_timeout(150)
        check(A.evaluate("__fb.phase") == 'paused' and 'PAUSA' in A.inner_text('#fb-overlay'), 'P pausa el partido')
        A.evaluate("__fb.st.score = [2, 1]; __fb.save()")
        t0 = A.evaluate("__fb.st.time")
        A.goto(URL + '#/home'); A.wait_for_timeout(200); open_game(A)
        check(A.evaluate("__fb.kind === 'cpu' && __fb.phase === 'paused' && __fb.st.score.join() === '2,1'"), 'partido recuperado (en pausa) al volver')
        A.click('[data-do=resume]'); A.wait_for_timeout(300)
        check(A.evaluate("__fb.phase") == 'play' and A.evaluate("__fb.st.time") > t0, 'seguir tras la pausa')
        # Victoria
        A.evaluate(SCORE_INTO, [0, [4, 0]])
        A.wait_for_selector('.modal-overlay.active .modal-stats-grid', timeout=8000)
        t = A.inner_text('.modal-overlay.active')
        check('VICTORIA' in t and '5 – 0' in t, 'marcar el quinto gol: victoria')
        check(A.evaluate("Nexus.services.progress.stats('foosball').byMode.normal.wins") == 1, 'victoria registrada en Normal')
        um = A.evaluate("Nexus.services.achievements.unlockedMap()")
        check(bool(um.get('fb_first')) and bool(um.get('fb_normal')) and bool(um.get('fb_clean')) and bool(um.get('fb_rout')), 'logros: primera victoria, Normal, portería a cero y goleada')
        A.screenshot(path=str(SHOTS / 'foosball_win.png'))
        A.evaluate('Nexus.ui.modal.closeAll()'); A.wait_for_timeout(300)
        check(A.evaluate("Nexus.storage.get('run:' + Nexus.services.users.current().id + ':foosball')") is None, 'al acabar se borra el guardado')

        # ── 2 jugadores ──
        A.evaluate("__fb.showHome()"); A.click('[data-do=local]'); A.wait_for_timeout(300)
        check(A.evaluate("__fb.kind") == 'local', '2 jugadores en el mismo dispositivo')
        A.wait_for_timeout(200)
        y1, y2 = A.evaluate("[__fb.pads[0].aim, __fb.pads[1].aim]")
        A.keyboard.down('w'); A.keyboard.down('ArrowDown'); A.wait_for_timeout(300); A.keyboard.up('w'); A.keyboard.up('ArrowDown')
        n1, n2 = A.evaluate("[__fb.pads[0].aim, __fb.pads[1].aim]")
        check(n1 < y1 - 20 and n2 > y2 + 20, 'rojo con W/S y azul con ↑/↓, a la vez (mueven su barra entera)')
        A.keyboard.down('ArrowLeft'); A.wait_for_timeout(250)
        check(A.evaluate("__fb.st.teams[1].phase") == 'charge' and A.evaluate("__fb.st.teams[0].phase") != 'charge', '← carga el chut del azul')
        A.keyboard.up('ArrowLeft')
        A.evaluate(SCORE_INTO, [1, [0, 4]])
        A.wait_for_selector('.modal-overlay.active .modal-stats-grid', timeout=8000)
        check('GANA EL AZUL' in A.inner_text('.modal-overlay.active'), 'final a dos: gana el azul')
        check(bool(A.evaluate("Nexus.services.achievements.unlockedMap().fb_local")), 'logro «Pique en el bar»')
        A.evaluate('Nexus.ui.modal.closeAll()'); A.wait_for_timeout(300)

        # Ajustes del juego
        A.click('.game-settings-btn'); A.wait_for_timeout(250)
        check(A.locator('.modal-overlay.active [data-choice="foosball.goals"]').count() >= 1, 'ajustes del juego: goles para ganar')
        A.keyboard.press('Escape'); A.wait_for_timeout(200)
        A.evaluate("Nexus.services.settings.set('foosball.goals', '3')")
        A.evaluate("__fb.showHome()"); A.click('[data-do=go-cpu]'); A.click('[data-do=start]'); A.wait_for_timeout(200)
        check(A.evaluate("__fb.st.target") == 3, 'el ajuste cambia los goles del partido')
        A.evaluate("__fb.pause()")

        # ── Online ──
        B = player(b, 'Bruno', errs)
        open_game(A); open_game(B)
        if A.locator('[data-do=go-online]').count() == 0: A.evaluate("__fb.showHome()")
        A.click('[data-do=go-online]'); B.click('[data-do=go-online]')
        A.wait_for_selector('.ol-status[data-state=online]', timeout=8000)
        A.click('[data-ol-do=create]'); A.wait_for_selector('.ol-code-big', timeout=8000)
        code = A.evaluate('__fb.lobby.code')
        B.wait_for_selector(f'[data-ol-do=join][data-code="{code}"]', timeout=8000); B.click(f'[data-ol-do=join][data-code="{code}"]')
        A.wait_for_selector('.ol-seats', timeout=15000); B.wait_for_selector('.ol-seats', timeout=15000)
        B.click('[data-ol-do=ready]'); A.wait_for_function('__fb.lobby.net.ready[1]', timeout=6000); A.click('[data-ol-do=ready]')
        A.wait_for_function("__fb.kind === 'online' && __fb.phase === 'play'", timeout=8000); B.wait_for_function("__fb.kind === 'online' && __fb.phase === 'play'", timeout=8000)
        check(A.evaluate("__fb.me") == 0 and B.evaluate("__fb.me") == 1 and B.evaluate("__fb.mirror"), 'online: anfitrión a la izquierda; el invitado ve el campo reflejado')
        check(A.evaluate("__fb.st.target") == B.evaluate("__fb.st.target"), 'online: mismos goles para ganar')
        # Mando del invitado → anfitrión
        B.evaluate("__fb.pads[0].dy = -40")
        A.wait_for_function("__fb.remote.off !== null && Math.abs(__fb.remote.off) > 5", timeout=4000)
        check(True, 'online: el anfitrión recibe el mando del invitado (desplazamiento de su barra)')
        A.wait_for_function("(() => { const bar = __fb.st.bars[__fb.remote.bar]; return bar && bar.team === 1 && Math.abs(bar.off - __fb.remote.off) < 1.5; })()", timeout=4000)
        check(True, 'online: las barras del invitado se mueven en la mesa del anfitrión')
        # Foto del anfitrión → invitado
        A.wait_for_function("__fb.st.phase === 'live'", timeout=6000)
        B.wait_for_timeout(500)
        ax, ay = A.evaluate("[__fb.st.ball.x, __fb.st.ball.y]"); bx, by = B.evaluate("[__fb.st.ball.x, __fb.st.ball.y]")
        check(abs(ax - bx) < 120 and abs(ay - by) < 120, f'online: la bola va igual en los dos ({ax:.0f},{ay:.0f} / {bx:.0f},{by:.0f})')
        B.screenshot(path=str(SHOTS / 'foosball_online_guest.png'))
        # Gol del anfitrión
        A.evaluate(SCORE_INTO, [0, [0, 0]])
        B.wait_for_function("__fb.st.score[0] === 1", timeout=5000)
        check(B.evaluate("__fb.st.score.join()") == '1,0' and B.evaluate("!!__fb.flash"), 'online: el gol llega al invitado')
        # Abandono
        B.evaluate("__fb.lobby.send({ t: 'resign' }); __fb.st.winner = 0; __fb.st.phase = 'over'; __fb.finish('resign')")
        A.wait_for_selector('.modal-overlay.active .modal-stats-grid', timeout=8000)
        check('VICTORIA' in A.inner_text('.modal-overlay.active'), 'online: si el rival se rinde, ganas')
        check(A.evaluate("Nexus.services.progress.stats('foosball').byMode.online.played") == 1, 'online: partido registrado')
        check(bool(A.evaluate("Nexus.services.achievements.unlockedMap().fb_online")), 'logro «Futbolín en red»')

        # ── Móvil en vertical ──
        M = player(b, 'Mia', errs, mobile=True)
        open_game(M); M.click('[data-do=local]'); M.wait_for_timeout(700)
        check(M.evaluate("__fb.vertical") is True, 'móvil: el campo se gira en vertical')
        check(M.locator('#fb-touch .fb-kick-m').is_visible() and M.locator('#fb-touch2 .fb-kick-m').is_visible(), 'móvil: botones de chutar flotantes (uno por jugador a dos)')
        check(M.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), 'móvil: sin scroll horizontal')
        kb = M.locator('#fb-touch .fb-kick-m').bounding_box()
        M.evaluate("(() => { const el = document.querySelector('#fb-touch .fb-kick-m'); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7 })); })()")
        M.wait_for_timeout(250)
        check(M.evaluate("__fb.st.teams[0].phase") == 'charge', 'móvil: mantener «Chutar» carga el chut')
        M.evaluate("(() => { const el = document.querySelector('#fb-touch .fb-kick-m'); el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 })); })()")
        M.screenshot(path=str(SHOTS / 'foosball_mobile.png'), full_page=True)

        real = [e for e in errs if 'fonts.g' not in e]
        check(not real, 'sin errores de JavaScript' + ('' if not real else ': ' + ' | '.join(real[:5])))
        b.close()
finally:
    for pr in brokers: pr.terminate()

print('\n' + ('TODO OK' if not bad else f'{len(bad)} FALLOS'))
sys.exit(1 if bad else 0)
