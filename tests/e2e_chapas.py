"""Fútbol chapas: colección Deportes, menú y equipos, partido contra la máquina arrastrando chapas con el ratón,
gol, victoria registrada con logros, rendición, teclado, 2 jugadores (y reanudar), online entre dos navegadores
(brokers MQTT locales, sin Internet) y móvil con el campo en vertical.
python3 tests/e2e_chapas.py"""
import pathlib, subprocess, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, local_mode, until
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
  g.st.turn = turn; g.st.passes = 0; g.st.hold = -1; g.beginTurn(); }"""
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

        # ── Pases: el balón se pega a otra chapa tuya y vuelves a lanzar ──
        open_game(A); A.click('[data-do=local]'); A.wait_for_timeout(300)
        setup(A, {1: [300, 300], 10: [345, 300], 2: [600, 306]})
        flick(A, 1, 0, 110); A.wait_for_function("__fc.st.shots === 1 && __fc.phase === 'aim'", timeout=10000)
        check(A.evaluate("[__fc.st.turn, __fc.st.passes, __fc.st.hold].join()") == '0,1,2', 'pase: el balón se pega a la otra chapa y vuelves a lanzar')
        check(A.locator('#fc-t0 .fc-pips i.on').count() == 1 and 'pase 1/3' in A.inner_text('#fc-status'), 'el marcador cuenta los pases')
        A.screenshot(path=str(SHOTS / 'fc_pass.png'))
        A.evaluate("(() => { const b = __fc.st.b; b[3].x = b[2].x; b[3].y = b[2].y - 170; b[4].x = b[2].x - 200; b[4].y = b[2].y - 170; })()")
        flick(A, 2, -1.5707963, 100); A.wait_for_function("__fc.st.shots === 2 && __fc.phase === 'aim'", timeout=10000)
        check(A.evaluate("[__fc.st.turn, __fc.st.passes, __fc.st.hold].join()") == '0,2,3', 'la chapa que lo tiene lo lanza hacia donde apunta: pase 2')
        A.goto(URL + '#/home'); A.wait_for_timeout(200); open_game(A)
        check(A.evaluate("[__fc.st.turn, __fc.st.passes, __fc.st.hold].join()") == '0,2,3', 'al recuperar el partido, la jugada sigue con sus pases')
        flick(A, 3, 3.14159265, 100); A.wait_for_function("__fc.st.shots === 3 && __fc.phase === 'aim'", timeout=10000)
        check(A.evaluate("[__fc.st.turn, __fc.st.passes, __fc.st.hold].join()") == '1,0,-1' and A.locator('.fc-pips i.on').count() == 0, 'con el tercer pase le toca al rival y el contador vuelve a cero')
        A.click('#fc-resign'); A.click('.modal-buttons .btn-danger, .modal-buttons .btn-primary'); A.wait_for_timeout(300)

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
        flick(A, 9, 0, 60)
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
        # Pase online: sigue lanzando el mismo en los dos
        sm = S.evaluate('__fc.me'); PASS = {1: [300, 300], 10: [345, 300], 2: [600, 306]} if sm == 0 else {6: [700, 300], 10: [655, 300], 7: [400, 306]}
        setup(S, PASS, sm); setup(R, PASS, sm)
        flick(S, 1 if sm == 0 else 6, 0 if sm == 0 else 3.14159265, 110)
        for X in (S, R): X.wait_for_function("__fc.st.shots === 3 && __fc.phase === 'aim'", timeout=15000)
        check(pos(S) == pos(R) and all(X.evaluate("[__fc.st.turn, __fc.st.passes, __fc.st.hold].join()") == f'{sm},1,{2 if sm == 0 else 7}' for X in (S, R)), 'online: tras un pase vuelve a lanzar el mismo y los dos lo ven igual')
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
        FITS = """() => { const inside = (e) => { const r = e.getBoundingClientRect(); return r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; };
            const top = [[20, 20], [innerWidth / 2, innerHeight - 20]].every(([x, y]) => { const e = document.elementFromPoint(x, y); return e && e.closest('.chapas'); });
            const b = document.querySelector('.fc-body'); return top && b.scrollHeight <= b.clientHeight + 1 && ['#fc-board', '.fc-bar', '.fc-bar [data-bar=menu]'].every(s => inside(document.querySelector(s))); }"""
        SIZE = "(() => { const r = document.getElementById('fc-stage').getBoundingClientRect(); return [r.width, r.height, innerWidth, innerHeight]; })()"
        for vp in ((390, 844), (360, 640), (412, 915), (768, 1024)):
            M.set_viewport_size({'width': vp[0], 'height': vp[1]}); M.wait_for_timeout(350); q = M.evaluate(SIZE)
            check(M.evaluate(FITS) and q[0] >= q[2] - 2 and q[1] >= q[3] - 130, f'móvil {vp[0]}×{vp[1]}: todo cabe sin desplazar y el campo llena la pantalla ({q[0]:.0f}×{q[1]:.0f})')
        M.set_viewport_size({'width': 844, 'height': 390}); M.wait_for_timeout(350)
        check(M.evaluate(FITS) and M.evaluate('__fc.vertical') is False, 'móvil en horizontal: también a pantalla completa')
        M.screenshot(path=str(SHOTS / 'fc_mobile_land.png'))
        M.set_viewport_size({'width': 390, 'height': 840}); M.wait_for_timeout(350)
        # La chapa más cercana al borde de abajo también llega a la fuerza máxima
        M.evaluate("__fc.st.b[0].x = 30; __fc.beginTurn()")
        M.evaluate("""() => { const g = __fc, c = g.st.b[0], p = g.toScreen(c.x, c.y), ev = (t, x, y) => g.canvas.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 9, pointerType: 'touch', bubbles: true })); ev('pointerdown', p.x, p.y); ev('pointermove', p.x, innerHeight - 6); }""")
        check(M.evaluate('__fc.aim.p') > 0.97, 'móvil: junto al borde de la pantalla se puede tirar con toda la fuerza')
        M.evaluate("__fc.drag = null; __fc.aim.p = 0; __fc.st.b[0].x = 58")
        M.click('.fc-bar [data-nav-open]'); M.wait_for_timeout(900)
        check(M.evaluate("(() => { const l = document.querySelector('#sidebar .nav-item').getBoundingClientRect(); return document.querySelector('#sidebar').contains(document.elementFromPoint(l.left + 20, l.top + 10)); })()"), 'móvil: ☰ abre la navegación de la web'); M.mouse.click(382, 420); M.wait_for_timeout(300)
        M.click('[data-bar=menu]'); M.wait_for_timeout(200)
        check(M.locator('[data-do=close]').is_visible() and M.locator('a.fc-only-full').is_visible() and M.evaluate("(() => { const p = document.querySelector('.fc-overlay .ax-panel'); return p.scrollHeight <= p.clientHeight + 1; })()"), 'móvil: el menú cabe entero, con la salida a la biblioteca')
        M.click('[data-do=go-cpu]'); M.wait_for_timeout(200)
        check(M.evaluate("(() => { const p = document.querySelector('.fc-overlay .ax-panel'); return p.scrollHeight <= p.clientHeight + 1; })()"), 'móvil: elegir nivel y equipo cabe sin desplazar')
        M.screenshot(path=str(SHOTS / 'fc_mobile_cpu.png'))
        M.click('[data-do=home]'); M.click('[data-do=close]')
        M.click('[data-bar=settings]'); M.wait_for_timeout(250)
        check(until(M, "!!document.querySelector('.modal-overlay.active [data-choice=\"chapas.goals\"]')"), 'móvil: los ajustes se abren desde la barra')
        M.keyboard.press('Escape'); M.wait_for_timeout(250)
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
