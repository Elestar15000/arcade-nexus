"""Fútbol chapas: colección Deportes, menú y equipos, partido contra la máquina arrastrando chapas con el ratón,
gol, victoria registrada con logros, rendición, teclado, 2 jugadores (y reanudar), online entre dos navegadores
(brokers MQTT locales, sin Internet) y móvil con el campo en vertical.
python3 tests/e2e_chapas.py"""
import pathlib, subprocess, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, local_mode
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path('/tmp/shots'); SHOTS.mkdir(exist_ok=True)
PORTS = (18881, 18882)
BROKERS = [f'ws://localhost:{p}' for p in PORTS]
URL = f'file://{ROOT}/index.html'
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); (not c) and bad.append(m)

HOOK = """() => { const g = Nexus.games.registry.get('chapas'); const m = g.mount; g.mount = (r) => (window.__fc = m(r)); }"""
# Coloca chapas y balón: {índice: [x, y]} (0–4 equipo izquierdo, 5–9 derecho, 10 balón); el resto se aparta a las esquinas.
SETUP = """([pos, turn]) => { const g = __fc, L = Nexus.games.chapasLogic, W = L.W, H = L.H;
  const park = [[40, 40], [110, 40], [180, 40], [250, 40], [320, 40], [W - 40, H - 40], [W - 110, H - 40], [W - 180, H - 40], [W - 250, H - 40], [W - 320, H - 40]];
  g.st.b.forEach((p, i) => { if (i < 10) { p.x = park[i][0]; p.y = park[i][1]; } });
  for (const [i, xy] of Object.entries(pos)) { g.st.b[+i].x = xy[0]; g.st.b[+i].y = xy[1]; }
  g.st.turn = turn; g.beginTurn(); }"""
brokers = [subprocess.Popen(['node', str(ROOT / 'tests/mqtt_test_broker.mjs'), str(p)], stdout=subprocess.DEVNULL) for p in PORTS]
time.sleep(0.6)

def player(browser, name, errs, mobile=False):
    ctx = browser.new_context(**({'viewport': {'width': 390, 'height': 840}, 'has_touch': True, 'is_mobile': True} if mobile else {'viewport': {'width': 1366, 'height': 860}}))
    page = ctx.new_page()
    page.on('pageerror', lambda e: errs.append(f'{name}: {e}'))
    page.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text and errs.append(f'{name}: {m.text}'))
    local_mode(page, BROKERS)
    page.goto(URL); register(page, name, 'secreta1')
    page.evaluate(HOOK)
    return page

def open_game(page):
    if page.evaluate('location.hash').startswith('#/game/'): page.goto(URL + '#/home'); page.wait_for_timeout(150)
    page.goto(URL + '#/game/chapas'); page.wait_for_timeout(500)

def setup(page, pos, turn=0): page.evaluate(SETUP, [{str(k): v for k, v in pos.items()}, turn])

def flick(page, i, ang=None, pull=150, touch=False):
    """Arrastra la chapa i hacia atrás (al lado contrario de ang, o del balón) y suelta."""
    pts = page.evaluate("""([i, ang, pull]) => { const g = __fc, c = g.st.b[i], ball = g.st.b[10];
        const a = ang === null ? Math.atan2(ball.y - c.y, ball.x - c.x) : ang;
        const p0 = g.toScreen(c.x, c.y), p1 = g.toScreen(c.x - Math.cos(a) * pull, c.y - Math.sin(a) * pull);
        return [p0.x, p0.y, p1.x, p1.y]; }""", [i, ang, pull])
    x0, y0, x1, y1 = pts
    if touch:
        page.evaluate("""([x0, y0, x1, y1]) => { const cv = __fc.canvas, ev = (t, x, y) => cv.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 7, pointerType: 'touch', bubbles: true }));
            ev('pointerdown', x0, y0); for (let k = 1; k <= 6; k++) ev('pointermove', x0 + (x1 - x0) * k / 6, y0 + (y1 - y0) * k / 6);
            window.dispatchEvent(new PointerEvent('pointerup', { clientX: x1, clientY: y1, pointerId: 7, pointerType: 'touch' })); }""", pts)
        return
    page.mouse.move(x0, y0); page.mouse.down()
    page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, steps=4); page.mouse.move(x1, y1, steps=4)
    page.mouse.up()

def wait_turn(page, t=30000):
    page.wait_for_function("__fc.myTurn || __fc.phase === 'over'", timeout=t)

try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--disable-features=WebRtcHideLocalIpsWithMdns'])
        errs = []
        A = player(b, 'Ana', errs)
        A.goto(URL + '#/library'); A.wait_for_timeout(300)
        check(A.locator('[data-game="chapas"]').count() >= 1, 'Fútbol chapas aparece en la biblioteca')
        check(A.evaluate("Nexus.games.collections.of('chapas').id") == 'deportes', 'está en la colección Deportes')

        # ── Menú y equipos ──
        open_game(A)
        check(A.locator('.fc-choice').count() == 3 and A.locator('.fc-rules').count() == 1, 'menú: CPU, online, 2 jugadores y reglas')
        A.click('[data-do=go-cpu]')
        check(A.locator('.fc-team-pick').count() == 6, 'se puede elegir entre 6 equipos')
        A.click('[data-team=fenix]')
        check(A.evaluate("Nexus.services.settings.get('chapas.team')") == 'fenix' and A.locator('.fc-team-pick.on[data-team=fenix]').count() == 1, 'el equipo elegido se guarda')
        A.screenshot(path=str(SHOTS / 'fc_menu.png'))

        # ── Contra la máquina ──
        A.click('[data-mode=easy]'); A.click('[data-do=start]'); A.wait_for_timeout(300)
        check(A.evaluate('__fc.teams[__fc.me].id') == 'fenix' and A.evaluate('__fc.teams[1 - __fc.me].id') != 'fenix', 'juegas con tu equipo y la CPU con otro')
        wait_turn(A)
        me = A.evaluate('__fc.me')
        fw = 4 if me == 0 else 9
        before = A.evaluate(f'[__fc.st.b[{fw}].x, __fc.st.b[{fw}].y]')
        flick(A, fw)
        A.wait_for_function("__fc.phase === 'moving' || __fc.st.shots >= 1", timeout=3000)
        check(A.evaluate('__fc.lastShot && __fc.lastShot.i') == fw, 'arrastrar y soltar lanza la chapa')
        A.wait_for_function('__fc.st.shots >= 2', timeout=30000); wait_turn(A)
        check(A.evaluate('__fc.st.turn') == me, 'la CPU responde y vuelve el turno')
        A.screenshot(path=str(SHOTS / 'fc_cpu.png'))

        # Gol
        A.evaluate('__fc.st.score = [0, 0]')
        gx = 1000 if me == 0 else 0
        d = 1 if me == 0 else -1
        setup(A, {fw: [gx - d * 220, 300], 10: [gx - d * 150, 300]}, me)
        flick(A, fw, 0 if me == 0 else 3.14159265, 170)
        A.wait_for_function('__fc.st.score[__fc.me] === 1', timeout=8000)
        check(True, 'gol: sube al marcador')
        check(A.inner_text('#fc-s%d' % me) == '1', 'el marcador de encima del campo se actualiza')
        check(A.evaluate('__fc.st.turn') != me and A.evaluate('__fc.st.b[10].x') == 500, 'tras el gol se recoloca y saca la CPU')
        A.wait_for_function('__fc.st.shots >= 1 && __fc.myTurn', timeout=30000)

        # Victoria (portería a cero)
        A.evaluate('__fc.st.score = [0, 0]; __fc.st.score[__fc.me] = __fc.st.target - 1; __fc.stats.against = 0')
        setup(A, {fw: [gx - d * 220, 300], 10: [gx - d * 150, 300]}, me)
        flick(A, fw, 0 if me == 0 else 3.14159265, 170)
        A.wait_for_selector('.modal-overlay.active', timeout=10000)
        check('VICTORIA' in A.inner_text('.modal-overlay.active'), 'llegar a los goles pactados gana el partido')
        check(A.evaluate("Nexus.services.progress.stats('chapas').wins") == 1, 'victoria registrada en estadísticas')
        ach = A.evaluate("Object.keys(Nexus.services.users.data().achievements)")
        check('fc_first' in ach and 'fc_clean' in ach, 'logros: primera victoria y portería a cero')
        A.evaluate('Nexus.ui.modal.closeAll()'); A.wait_for_timeout(200)

        # Rendición
        open_game(A)
        A.click('[data-do=go-cpu]'); A.click('[data-do=start]'); A.wait_for_timeout(300)
        A.click('#fc-resign'); A.click('.modal-buttons .btn-danger')
        A.wait_for_selector('.modal-overlay.active', timeout=5000)
        check('DERROTA' in A.inner_text('.modal-overlay.active'), 'rendirse cuenta como derrota')
        A.evaluate('Nexus.ui.modal.closeAll()'); A.wait_for_timeout(200)

        # ── 2 jugadores + teclado ──
        open_game(A)
        A.click('[data-do=local]'); A.wait_for_timeout(300)
        check(A.evaluate("__fc.kind") == 'local' and A.evaluate('__fc.st.turn') == 0, '2 jugadores: empieza el equipo de la izquierda')
        A.focus('#fc-canvas'); A.keyboard.press('5'); A.keyboard.press('ArrowUp'); A.keyboard.press('Space')
        A.wait_for_function("__fc.st.shots === 1 && __fc.phase === 'aim'", timeout=10000)
        check(A.evaluate('__fc.lastShot.i') == 4, 'teclado: 5 elige el delantero y espacio lanza')
        check(A.evaluate('__fc.st.turn') == 1, '2 jugadores: turno del equipo de la derecha')
        flick(A, 9)
        A.wait_for_function("__fc.st.shots === 2 && __fc.phase === 'aim'", timeout=10000)
        check(A.evaluate('__fc.st.turn') == 0, '2 jugadores: los dos equipos lanzan en el mismo dispositivo')
        A.screenshot(path=str(SHOTS / 'fc_local.png'))

        # ── Online ──
        B = player(b, 'Beto', errs)
        open_game(A); open_game(B)
        check(A.evaluate("__fc.kind === 'local' && __fc.st.shots === 2") and A.locator('#fc-overlay').is_hidden(), '2 jugadores: el partido se reanuda al volver')
        A.click('#fc-menu'); A.wait_for_selector('[data-do=go-online]')
        A.click('[data-do=go-online]'); B.click('[data-do=go-online]')
        A.wait_for_selector('.ol-status[data-state=online]', timeout=8000)
        A.click('[data-ol-do=create]'); A.wait_for_selector('.ol-code-big', timeout=8000)
        code = A.evaluate('__fc.lobby.code')
        B.wait_for_selector(f'[data-ol-do=join][data-code="{code}"]', timeout=8000)
        B.click(f'[data-ol-do=join][data-code="{code}"]')
        A.wait_for_selector('.ol-seats', timeout=15000); B.wait_for_selector('.ol-seats', timeout=15000)
        B.click('[data-ol-do=ready]'); A.wait_for_function('__fc.lobby.net.ready[1]', timeout=6000); A.click('[data-ol-do=ready]')
        A.wait_for_function("__fc.phase === 'aim' && __fc.kind === 'online'", timeout=10000); B.wait_for_function("__fc.phase === 'aim' && __fc.kind === 'online'", timeout=10000)
        A.wait_for_timeout(400)
        check(A.evaluate('__fc.teams.map(t => t.id).join()') == B.evaluate('__fc.teams.map(t => t.id).join()'), 'online: los dos ven los mismos equipos')
        S, R = (A, B) if A.evaluate('__fc.myTurn') else (B, A)
        sfw = 4 if S.evaluate('__fc.me') == 0 else 9
        flick(S, sfw)
        R.wait_for_function("__fc.st.shots === 1 && __fc.phase === 'aim'", timeout=15000)
        S.wait_for_function("__fc.st.shots === 1 && __fc.phase === 'aim'", timeout=15000)
        pos = lambda P: P.evaluate("JSON.stringify(__fc.st.b.map(p => [Math.round(p.x), Math.round(p.y)]))")
        check(pos(S) == pos(R), 'online: el tiro llega al rival y los dos acaban con la misma posición')
        check(R.evaluate('__fc.myTurn'), 'online: después juega el rival')
        rfw = 4 if R.evaluate('__fc.me') == 0 else 9
        flick(R, rfw)
        S.wait_for_function("__fc.st.shots === 2 && __fc.phase === 'aim'", timeout=15000)
        R.wait_for_function("__fc.st.shots === 2 && __fc.phase === 'aim'", timeout=15000)
        check(pos(S) == pos(R), 'online: la respuesta también se sincroniza')
        S.screenshot(path=str(SHOTS / 'fc_online.png'))
        R.click('#fc-resign'); R.click('.modal-buttons .btn-danger')
        S.wait_for_selector('.modal-overlay.active', timeout=8000); R.wait_for_selector('.modal-overlay.active', timeout=8000)
        check('VICTORIA' in S.inner_text('.modal-overlay.active') and 'DERROTA' in R.inner_text('.modal-overlay.active'), 'online: rendirse termina el partido para los dos')

        # ── Móvil ──
        M = player(b, 'Mia', errs, mobile=True)
        open_game(M)
        M.click('[data-do=local]'); M.wait_for_timeout(500)
        check(M.evaluate('__fc.vertical') is True, 'móvil: el campo se pone en vertical')
        check(M.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'móvil: sin desbordamiento horizontal')
        bw = M.evaluate("document.getElementById('fc-canvas').getBoundingClientRect().width")
        check(300 <= bw <= 390, f'móvil: el campo cabe a lo ancho ({bw:.0f}px)')
        flick(M, 4, touch=True)
        M.wait_for_function('__fc.st.shots === 1', timeout=10000)
        check(M.evaluate('__fc.lastShot.i') == 4, 'móvil: lanzar arrastrando con el dedo')
        M.wait_for_timeout(1500)
        M.screenshot(path=str(SHOTS / 'fc_mobile.png'))

        real = [e for e in errs if 'WebSocket' not in e and 'RTC' not in e]
        check(not real, 'sin errores de JavaScript' + ('' if not real else ': ' + ' | '.join(real[:5])))
        b.close()
finally:
    for br in brokers: br.terminate()

print('\nTODO OK' if not bad else f'\n{len(bad)} FALLOS')
sys.exit(1 if bad else 0)
