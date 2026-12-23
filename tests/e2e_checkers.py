"""Damas: menú, partida contra la máquina, captura obligatoria, coronación, victoria registrada,
rendición, 2 jugadores en el mismo dispositivo, móvil y online entre dos navegadores
(brokers MQTT locales, sin Internet).
python3 tests/e2e_checkers.py"""
import pathlib, subprocess, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, local_mode
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path('/tmp/shots'); SHOTS.mkdir(exist_ok=True)
PORTS = (18871, 18872)
BROKERS = [f'ws://localhost:{p}' for p in PORTS]
URL = f'file://{ROOT}/index.html'
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); (not c) and bad.append(m)

HOOK = """() => { const g = Nexus.games.registry.get('checkers'); const m = g.mount; g.mount = (r) => (window.__dm = m(r)); }"""
# Coloca una posición a medida: {casilla 1-32: pieza (1 WM, 2 WK, 3 BM, 4 BK)}. La IA parte de la lista de jugadas,
# así que las posiciones inventadas se juegan en modo «2 jugadores» salvo cuando la partida acaba al instante.
SETUP = """([pieces, turn, kind]) => { const C = Nexus.games.CheckersCore(), g = __dm, b = new Int8Array(64);
  for (const [n, p] of Object.entries(pieces)) b[C.sqOf(+n)] = p;
  g.kind = kind; g.pos = new C.Position(b, turn); g.moves = []; g.lastMove = null; g.sel = null; g._legalKey = null;
  g.renderBoard(); g.syncPieces(); g.updateSide(); }"""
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
    page.goto(URL + '#/game/checkers'); page.wait_for_timeout(500)

def setup(page, pieces, turn, kind='local'): page.evaluate(SETUP, [{str(k): v for k, v in pieces.items()}, turn, kind])

def sq(n): return f'.dm-sq[data-sq="{(n - 1) // 4 * 8 + ((n - 1) % 4) * 2 + (1 if ((n - 1) // 4) % 2 == 0 else 0)}"]'

def tap(page, *nums):
    for n in nums: page.click(sq(n)); page.wait_for_timeout(60)

def wait_idle(page, t=15000):
    page.wait_for_function("__dm.state !== 'playing' || (!__dm.animating && !__dm.thinking)", timeout=t)

try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--disable-features=WebRtcHideLocalIpsWithMdns'])
        errs = []
        A = player(b, 'Ana', errs)
        A.goto(URL + '#/library'); A.wait_for_timeout(300)
        check(A.locator('[data-game="checkers"]').count() >= 1, 'Damas aparece en la biblioteca')

        # ── Menú ──
        open_game(A)
        check(A.locator('.dm-choice').count() == 3 and A.locator('.dm-rules').count() == 1, 'menú: CPU, online, 2 jugadores y reglas')
        A.screenshot(path=str(SHOTS / 'dm_menu.png'))

        # ── Contra la máquina ──
        A.click('[data-do=go-cpu]'); A.click('[data-mode=easy]'); A.click('[data-color=white]'); A.click('[data-do=start]')
        A.wait_for_timeout(300)
        check(A.locator('.dm-piece:not(.gone)').count() == 24, 'tablero inicial con 24 fichas')
        tap(A, 22)
        check(A.locator('.dm-sq.dm-dest').count() == 2, 'al seleccionar 22 se marcan sus 2 destinos')
        tap(A, 18); wait_idle(A)
        A.wait_for_function('__dm.moves.length >= 2', timeout=15000)
        check(A.evaluate('__dm.moves[0]') == '22-18', 'jugada 22-18 por toques')
        check(A.evaluate('__dm.pos.turn') == 0, 'la CPU responde y vuelve el turno')
        A.click('#dm-undo'); wait_idle(A)
        check(A.evaluate('__dm.moves.length') == 0, 'deshacer devuelve la posición inicial')

        # Captura obligatoria
        setup(A, {22: 1, 18: 3, 30: 1, 1: 3}, 0)
        check(A.locator('.dm-sq.dm-must').count() == 1 and A.locator('.dm-status.must').count() == 1, 'captura obligatoria resaltada')
        tap(A, 30)
        check(A.locator('.dm-sq.dm-dest').count() == 0, 'no se puede mover otra pieza si hay captura')
        tap(A, 22)
        check(A.locator('.dm-sq.dm-victim').count() == 0 and A.locator('.dm-sq.dm-dest').count() == 1, 'la pieza que captura muestra su destino')
        tap(A, 15); wait_idle(A)
        check(A.evaluate('__dm.moves[0]') == '22x15', 'captura 22x15 anotada')

        # Coronación
        setup(A, {6: 1, 12: 3}, 0)
        tap(A, 6, 1); wait_idle(A)
        check(A.locator('.dm-piece.w.king').count() == 1, 'una ficha que llega al fondo se corona')
        A.screenshot(path=str(SHOTS / 'dm_crown.png'))

        # Victoria contra la CPU (sin piezas rivales)
        setup(A, {22: 1, 18: 3}, 0, 'cpu')
        tap(A, 22, 15)
        A.wait_for_selector('.modal-overlay.active', timeout=6000)
        check('VICTORIA' in A.inner_text('.modal-overlay.active'), 'capturar la última pieza gana la partida')
        st = A.evaluate("Nexus.services.progress.stats('checkers')")
        check(st.get('wins') == 1, 'victoria registrada en estadísticas')
        ach = A.evaluate("Object.keys(Nexus.services.users.data().achievements)")
        check('dm_first' in ach, 'logro «primera victoria» desbloqueado')
        A.evaluate('Nexus.ui.modal.closeAll()'); A.wait_for_timeout(200)

        # Rendición
        open_game(A)
        A.click('[data-do=go-cpu]'); A.click('[data-do=start]'); A.wait_for_timeout(300); wait_idle(A)
        A.click('#dm-resign'); A.click('.modal-buttons .btn-danger')
        A.wait_for_selector('.modal-overlay.active', timeout=5000)
        check('DERROTA' in A.inner_text('.modal-overlay.active'), 'rendirse cuenta como derrota')
        A.evaluate('Nexus.ui.modal.closeAll()'); A.wait_for_timeout(200)

        # ── 2 jugadores en el mismo dispositivo ──
        open_game(A)
        A.click('[data-do=go-local]'); A.wait_for_timeout(300)
        tap(A, 22, 18); wait_idle(A)
        check(A.evaluate('__dm.pos.turn') == 1, '2 jugadores: turno de las negras tras mover')
        tap(A, 11, 15); wait_idle(A)
        check(A.evaluate('__dm.moves.join(" ")') == '22-18 11-15', '2 jugadores: ambos bandos mueven en el mismo dispositivo')
        check(A.locator('.dm-sq.dm-must').count() == 1, '2 jugadores: captura obligatoria para las blancas')
        A.screenshot(path=str(SHOTS / 'dm_local.png'))

        # ── Online ──
        B = player(b, 'Beto', errs)
        open_game(A); open_game(B)
        check(A.evaluate("__dm.kind === 'local' && __dm.moves.length === 2") and A.locator('#dm-overlay').is_hidden(), '2 jugadores: la partida se reanuda al volver')
        A.click('#dm-menu'); A.wait_for_selector('[data-do=go-online]')
        A.click('[data-do=go-online]'); B.click('[data-do=go-online]')
        A.wait_for_selector('.ol-status[data-state=online]', timeout=8000)
        A.click('[data-ol-do=create]'); A.wait_for_selector('.ol-code-big', timeout=8000)
        code = A.evaluate('__dm.lobby.code')
        B.wait_for_selector(f'[data-ol-do=join][data-code="{code}"]', timeout=8000)
        B.click(f'[data-ol-do=join][data-code="{code}"]')
        A.wait_for_selector('.ol-seats', timeout=15000); B.wait_for_selector('.ol-seats', timeout=15000)
        B.click('[data-ol-do=ready]'); A.wait_for_function('__dm.lobby.net.ready[1]', timeout=6000); A.click('[data-ol-do=ready]')
        A.wait_for_function("__dm.state === 'playing'", timeout=10000); B.wait_for_function("__dm.state === 'playing'", timeout=10000)
        W, K = (A, B) if A.evaluate('__dm.myColor') == 0 else (B, A)
        check(K.evaluate('__dm.flipped') is True, 'online: las negras ven el tablero girado')
        tap(W, 22, 18)
        K.wait_for_function("__dm.moves[0] === '22-18'", timeout=8000)
        check(True, 'online: la jugada llega al rival')
        tap(K, 11, 15)
        W.wait_for_function("__dm.moves.length === 2", timeout=8000)
        check(W.evaluate('__dm.moves[1]') == '11-15', 'online: la respuesta vuelve')
        K.click('#dm-resign'); K.click('.modal-buttons .btn-danger')
        W.wait_for_selector('.modal-overlay.active', timeout=8000); K.wait_for_selector('.modal-overlay.active', timeout=8000)
        check('VICTORIA' in W.inner_text('.modal-overlay.active') and 'DERROTA' in K.inner_text('.modal-overlay.active'), 'online: rendición termina la partida para los dos')
        W.screenshot(path=str(SHOTS / 'dm_online.png'))

        # ── Móvil ──
        M = player(b, 'Mia', errs, mobile=True)
        open_game(M)
        M.click('[data-do=go-local]'); M.wait_for_timeout(300)
        bw = M.evaluate("document.getElementById('dm-board').getBoundingClientRect().width")
        check(300 <= bw <= 390, f'móvil: el tablero cabe en pantalla ({bw:.0f}px)')
        check(M.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'móvil: sin desbordamiento horizontal')
        M.tap(sq(23)); M.tap(sq(19)); wait_idle(M)
        check(M.evaluate('__dm.moves[0]') == '23-19', 'móvil: mover con toques')
        M.screenshot(path=str(SHOTS / 'dm_mobile.png'), full_page=True)

        real = [e for e in errs if 'WebSocket' not in e and 'RTC' not in e]
        check(not real, 'sin errores de JavaScript' + ('' if not real else ': ' + ' | '.join(real[:5])))
        b.close()
finally:
    for br in brokers: br.terminate()

print('\nTODO OK' if not bad else f'\n{len(bad)} FALLOS')
sys.exit(1 if bad else 0)
