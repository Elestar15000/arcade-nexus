"""Bolos: colección Deportes, menú, tirar con «Lanzar» (mantener y soltar), deslizando la bola y con el teclado,
hoja de puntuación, fin de partida con récord y logros, contra la CPU (rendirse), 3 jugadores en un dispositivo,
online entre dos navegadores (brokers MQTT locales) y móvil.
python3 tests/e2e_bowling.py"""
import pathlib, subprocess, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, local_mode, until
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path('/tmp/shots'); SHOTS.mkdir(exist_ok=True)
PORTS = (18891, 18892)
BROKERS = [f'ws://localhost:{p}' for p in PORTS]
URL = f'file://{ROOT}/index.html'
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); (not c) and bad.append(m)
HOOK = """() => { const g = Nexus.games.registry.get('bowling'); const m = g.mount; g.mount = (r) => (window.__bw = m(r)); }"""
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
    page.goto(URL + '#/game/bowling'); page.wait_for_timeout(500)

def hold_throw(page, ms=500):
    page.locator('#bw-throw').scroll_into_view_if_needed()
    b = page.locator('#bw-throw').bounding_box()
    page.mouse.move(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2); page.mouse.down(); page.wait_for_timeout(ms); page.mouse.up()

def wait_rolls(page, n, t=40000):
    page.evaluate('__bw.ff = true')
    page.wait_for_function(f"__bw.st.rolls >= {n} && (__bw.phase === 'aim' || __bw.phase === 'over')", timeout=t)
    # (la cámara vuelve a la línea de falta: hasta entonces la bola no está en su sitio en la pantalla)
    page.wait_for_function("__bw.phase !== 'aim' || Math.abs(__bw.cam.y + 2.6) < 0.05", timeout=6000)

try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--disable-features=WebRtcHideLocalIpsWithMdns'])
        errs = []
        A = player(b, 'Ana', errs)
        A.goto(URL + '#/library'); A.wait_for_timeout(300)
        check(A.locator('[data-game="bowling"]').count() >= 1 and A.evaluate("Nexus.games.collections.of('bowling').id") == 'deportes', 'Bolos en la biblioteca, colección Deportes')

        # ── Solo ──
        open_game(A)
        check(A.locator('.bw-choice').count() == 4 and A.locator('.bw-rules').count() == 1, 'menú: solo, CPU, online, varios jugadores y reglas')
        A.click('[data-do=solo]'); A.wait_for_timeout(400)
        check(A.locator('.bw-table tbody tr').count() == 1 and A.locator('#bw-pins i.up').count() == 10, 'hoja de un jugador y 10 bolos en pie')
        A.screenshot(path=str(SHOTS / 'bw_aim.png'))
        hold_throw(A, 500)
        A.wait_for_function("__bw.phase === 'roll'", timeout=3000)
        check(abs(A.evaluate('__bw.lastThrow.v') - (5.5 + 5 * 0.625)) < 0.6, '«Lanzar»: mantener y soltar da la fuerza de la barra')
        A.wait_for_timeout(1500); A.screenshot(path=str(SHOTS / 'bw_roll.png'))
        wait_rolls(A, 1)
        knocked = A.evaluate('__bw.st.frames[0][0][0]')
        check(isinstance(knocked, int) and 0 <= knocked <= 10 and A.inner_text('.bw-table tbody tr td .bw-rolls').strip() != '', f'la tirada se apunta en la hoja ({knocked})')
        # Deslizar la bola hacia arriba
        if A.evaluate('__bw.phase') == 'aim':
            r0 = A.evaluate('__bw.st.rolls')
            bp = A.evaluate("(() => { const g = __bw, s = g.ballScreen(), rc = g.canvas.getBoundingClientRect(); return [rc.left + s.x / g.cv.lw * rc.width, rc.top + s.y / g.cv.lh * rc.height, rc.height]; })()")
            for _ in range(3):      # el lanzamiento depende de la velocidad del gesto: si la máquina va lenta, se repite
                A.mouse.move(bp[0], bp[1]); A.mouse.down()
                for k in range(1, 7): A.mouse.move(bp[0], bp[1] - k * bp[2] * 0.07); A.wait_for_timeout(12)
                A.mouse.up(); launched = until(A, f"__bw.phase === 'roll' || __bw.st.rolls > {r0}", 1500)
                if launched: break
            check(launched, 'deslizar la bola hacia arriba la lanza')
            wait_rolls(A, r0 + 1)
        # Teclado: ← mueve la bola, espacio mantener/soltar lanza
        x0 = A.evaluate('__bw.aim.x')
        A.focus('#bw-canvas'); A.keyboard.press('ArrowLeft'); A.keyboard.press('q')
        check(A.evaluate('__bw.aim.x') < x0, 'teclado: ← mueve la bola')
        r0 = A.evaluate('__bw.st.rolls')
        A.keyboard.down(' '); A.wait_for_timeout(450); A.keyboard.up(' ')
        A.wait_for_timeout(150)
        check(A.evaluate('__bw.phase') == 'roll' or A.evaluate('__bw.st.rolls') > r0, 'teclado: espacio (mantener y soltar) lanza')
        wait_rolls(A, r0 + 1)
        # Final de la partida: se salta al décimo cuadro
        A.evaluate("(() => { const st = __bw.st; st.frames[0] = Array.from({ length: 9 }, () => [10]); st.frame = 9; st.roll = 0; st.pins = Nexus.games.bowlingLogic.fullRack(); __bw.updateSide(); })()")
        for k in range(3):
            if A.evaluate('__bw.phase') != 'aim': break
            r0 = A.evaluate('__bw.st.rolls'); hold_throw(A, 520); wait_rolls(A, r0 + 1)
        A.wait_for_selector('.modal-overlay.active', timeout=10000)
        tot = A.evaluate("Nexus.games.bowlingLogic.score(__bw.st.frames[0]).total")
        check(tot >= 240 and str(tot) in A.inner_text('.modal-overlay.active'), f'fin de la partida con su puntuación ({tot})')
        st = A.evaluate("Nexus.services.progress.stats('bowling')")
        check(st.get('played') == 1 and (st.get('bestScore') or 0) == tot, 'partida y mejor puntuación registradas')
        ach = A.evaluate("Object.keys(Nexus.services.users.data().achievements)")
        check('bo_strike' in ach and 'bo_200' in ach, 'logros: pleno y club de los 200')
        A.screenshot(path=str(SHOTS / 'bw_fin.png'))
        A.evaluate('Nexus.ui.modal.closeAll()'); A.wait_for_timeout(200)

        # ── Contra la CPU ──
        open_game(A)
        A.click('[data-do=go-cpu]'); A.click('[data-mode=easy]'); A.click('[data-do=start]'); A.wait_for_timeout(300)
        # Tira tu cuadro entero y espera a que la CPU tire el suyo
        t_end = time.time() + 90
        while time.time() < t_end and not A.evaluate("__bw.st.frame === 1 && __bw.st.cur === 0 && __bw.phase === 'aim'"):
            A.evaluate('__bw.ff = true')
            if A.evaluate("__bw.myTurn && Math.abs(__bw.cam.y + 2.6) < 0.05"): hold_throw(A, 400)
            A.wait_for_timeout(300)
        check(len(A.evaluate('__bw.st.frames[1][0]')) >= 1, 'la CPU tira su cuadro y vuelve el turno')
        A.click('#bw-resign'); A.click('.modal-buttons .btn-danger')
        A.wait_for_selector('.modal-overlay.active', timeout=6000)
        check('RENDIDO' in A.inner_text('.modal-overlay.active') or 'DERROTA' in A.inner_text('.modal-overlay.active'), 'rendirse contra la CPU cuenta como derrota')
        A.evaluate('Nexus.ui.modal.closeAll()'); A.wait_for_timeout(200)

        # ── 3 jugadores en el mismo dispositivo ──
        open_game(A)
        A.click('[data-do=go-local]'); A.click('[data-n="3"]'); A.click('[data-do=local]'); A.wait_for_timeout(300)
        check(A.locator('.bw-table tbody tr').count() == 3, 'hoja con 3 jugadores')
        A.evaluate("(() => { const st = __bw.st; st.pins = st.pins.map(p => ({ ...p, up: false })); st.pins[9].up = true; __bw.updateSide(); })()")
        hold_throw(A, 300); wait_rolls(A, 1)
        if A.evaluate('__bw.st.cur') == 0: hold_throw(A, 300); wait_rolls(A, 2)
        check(A.evaluate('__bw.st.cur') == 1 and A.locator('.bw-table tbody tr.turn th').inner_text().strip().endswith('Jugador 2'), 'tras su cuadro pasa al jugador 2')
        A.screenshot(path=str(SHOTS / 'bw_local.png'))

        # ── Online ──
        B = player(b, 'Beto', errs)
        open_game(A); open_game(B)
        if A.locator('#bw-overlay').is_hidden(): A.click('#bw-menu'); A.wait_for_selector('[data-do=go-online]')
        A.click('[data-do=go-online]'); B.click('[data-do=go-online]')
        A.wait_for_selector('.ol-status[data-state=online]', timeout=8000)
        A.click('[data-ol-do=create]'); A.wait_for_selector('.ol-code-big', timeout=8000)
        code = A.evaluate('__bw.lobby.code')
        B.wait_for_selector(f'[data-ol-do=join][data-code="{code}"]', timeout=8000)
        B.click(f'[data-ol-do=join][data-code="{code}"]')
        A.wait_for_selector('.ol-seats', timeout=15000); B.wait_for_selector('.ol-seats', timeout=15000)
        B.click('[data-ol-do=ready]'); A.wait_for_function('__bw.lobby.net.ready[1]', timeout=6000); A.click('[data-ol-do=ready]')
        A.wait_for_function("__bw.kind === 'online' && __bw.phase === 'aim'", timeout=10000); B.wait_for_function("__bw.kind === 'online' && __bw.phase === 'aim'", timeout=10000)
        S, R = (A, B) if A.evaluate('__bw.myTurn') else (B, A)
        check(not R.evaluate('__bw.myTurn'), 'online: sólo tira uno')
        S.evaluate('__bw.ff = true'); R.evaluate('__bw.ff = true')
        hold_throw(S, 450)
        R.wait_for_function("__bw.st.rolls >= 1 && __bw.phase === 'aim'", timeout=40000)
        S.wait_for_function("__bw.st.rolls >= 1 && __bw.phase === 'aim'", timeout=40000)
        same = lambda P: P.evaluate("JSON.stringify([__bw.st.frames, __bw.st.pins.map(p => p.up)])")
        check(same(S) == same(R), 'online: la tirada se ve igual en los dos (hoja y bolos)')
        S.screenshot(path=str(SHOTS / 'bw_online.png'))
        R.click('#bw-resign'); R.click('.modal-buttons .btn-danger')
        S.wait_for_selector('.modal-overlay.active', timeout=8000); R.wait_for_selector('.modal-overlay.active', timeout=8000)
        check('VICTORIA' in S.inner_text('.modal-overlay.active'), 'online: si el rival se rinde, ganas')

        # ── Móvil ──
        M = player(b, 'Mia', errs, mobile=True)
        open_game(M); M.click('[data-do=solo]'); M.wait_for_timeout(500)
        check(M.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'móvil: sin desbordamiento horizontal (la hoja se desliza dentro)')
        cb = M.locator('#bw-canvas').bounding_box()
        check(cb['width'] >= 300 and cb['height'] >= 340, f'móvil: pista grande ({cb["width"]:.0f}×{cb["height"]:.0f})')
        bp = M.evaluate("(() => { const g = __bw, s = g.ballScreen(), rc = g.canvas.getBoundingClientRect(); return [rc.left + s.x / g.cv.lw * rc.width, rc.top + s.y / g.cv.lh * rc.height, rc.height]; })()")
        M.evaluate("""([x, y, h]) => { const cv = __bw.canvas, ev = (t, yy) => cv.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: yy, pointerId: 3, pointerType: 'touch', bubbles: true }));
            ev('pointerdown', y); for (let k = 1; k <= 6; k++) ev('pointermove', y - k * h * 0.07);
            window.dispatchEvent(new PointerEvent('pointerup', { clientX: x, clientY: y - 6 * h * 0.07, pointerId: 3, pointerType: 'touch' })); }""", bp)
        M.wait_for_timeout(200)
        check(M.evaluate("__bw.phase === 'roll' || __bw.st.rolls > 0"), 'móvil: lanzar deslizando el dedo')
        M.wait_for_timeout(1500); M.screenshot(path=str(SHOTS / 'bw_mobile.png'))

        real = [e for e in errs if 'WebSocket' not in e and 'RTC' not in e]
        check(not real, 'sin errores de JavaScript' + ('' if not real else ': ' + ' | '.join(real[:5])))
        b.close()
finally:
    for br in brokers: br.terminate()
print('\nTODO OK' if not bad else f'\n{len(bad)} FALLOS')
sys.exit(1 if bad else 0)
