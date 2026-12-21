"""Multijugador por el retransmisor propio (/rt del Worker, puerto 443) cuando la red bloquea los brokers públicos y el
P2P (wifi de universidades, eduroam…): los brokers MQTT apuntan a un puerto cerrado y se fuerza la retransmisión.
Comprueba: conexión, lista de salas (mensajes retenidos), unirse, partida por turnos (parchís con bots) y en tiempo
real (futbolín), retenidos tras «hibernar» el objeto y que la sala desaparece si el anfitrión se va.
Arranca el retransmisor de pruebas (tests/relay_test_server.mjs, la clase real del Worker).   python3 tests/e2e_relay.py"""
import json, pathlib, subprocess, sys, time, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 18841
URL = f'file://{ROOT}/index.html'
NET = {'BROKERS': ['ws://localhost:9/mqtt'], 'RELAY_URL': f'ws://localhost:{PORT}/rt', 'FORCE_RELAY': True}
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m, flush=True); (not c) and bad.append(m)
srv = subprocess.Popen(['node', str(ROOT / 'tests/relay_test_server.mjs'), str(PORT)], stdout=subprocess.DEVNULL)
time.sleep(0.6)
stats = lambda: json.loads(urllib.request.urlopen(f'http://localhost:{PORT}/stats').read())

def player(browser, name, errs, game):
    ctx = browser.new_context(viewport={'width': 1280, 'height': 860})
    page = ctx.new_page()
    page.on('pageerror', lambda e: errs.append(f'{name}: {e}'))
    page.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text and 'WebSocket' not in m.text and errs.append(f'{name}: {m.text}'))
    page.add_init_script("window.NEXUS_P2P_OVERRIDE = %s;" % json.dumps(NET))
    page.goto(URL); register(page, name, 'secreta1')
    page.evaluate("""(id) => { Nexus.games.cards && (Nexus.games.cards.TableSession.speed = 0.1);
        const g = Nexus.games.registry.get(id); const m = g.mount; g.mount = (r) => (window.__g = m(r)); }""", game)
    page.goto(URL + '#/game/' + game); page.wait_for_timeout(500)
    return page

try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        errs = []
        # ── Parchís por turnos ──
        A = player(b, 'Ana', errs, 'parchis'); B = player(b, 'Bruno', errs, 'parchis')
        A.click('[data-do=go-online]'); B.click('[data-do=go-online]')
        A.wait_for_selector('.ol-status[data-state=online]', timeout=10000)
        check(A.evaluate("Nexus.net.config().RELAY_URL").endswith('/rt'), 'el cliente usa el retransmisor propio')
        A.click('[data-ol-do=create]'); A.wait_for_selector('.ol-code-big', timeout=10000)
        code = A.evaluate('__g.lobby.net.code')
        B.wait_for_selector(f'[data-ol-do=join][data-code="{code}"]', timeout=10000)
        check(True, 'la sala aparece en la lista del otro jugador (mensaje retenido del retransmisor)')
        check(any(code in t for t in stats()['retained']), 'el retransmisor guarda la sala retenida')
        # «Hibernación»: un objeto nuevo recupera los retenidos de su almacenamiento
        urllib.request.urlopen(f'http://localhost:{PORT}/hibernate').read()
        C = player(b, 'Clara', errs, 'parchis'); C.click('[data-do=go-online]')
        C.wait_for_selector(f'[data-ol-do=join][data-code="{code}"]', timeout=10000)
        check(True, 'tras dormirse el retransmisor, la sala sigue en la lista')
        C.close()
        B.click(f'[data-ol-do=join][data-code="{code}"]')
        A.wait_for_function("__g.lobby.seatList().some(s => s.kind === 'guest')", timeout=15000)
        check(True, 'el invitado entra en la mesa sin brokers públicos')
        B.click('.pa-color[data-c="2"]')
        A.wait_for_function("__g.lobby.seatList().some(s => s.kind === 'guest' && s.color === 2)", timeout=6000)
        check(True, 'la elección de color llega al anfitrión por el retransmisor')
        A.click('[data-ol-do=start]')
        for P in (A, B): P.wait_for_function("__g.state === 'playing' && __g.v && __g.v.n === 4", timeout=10000)
        check(B.evaluate("__g.lobby.net.conn.mode") == 'relay', 'la conexión entre jugadores va por retransmisión (sin P2P)')
        bs = B.evaluate("__g.v.me")
        A.evaluate(f"(() => {{ const s = __g.session, st = s.state; st.turn = {bs}; st.phase = 'roll'; st.pause = 0; st.pending = null; st.sixes = 0; clearTimeout(s.timer); s.schedule(); s.broadcast(); }})()")
        B.wait_for_function("__g.v.myTurn && __g.v.phase === 'roll'", timeout=6000)
        B.click('#pa-roll')
        A.wait_for_function(f"__g.session.state.stats[{bs}].rolls >= 1", timeout=6000)
        check(True, 'el invitado tira el dado y el anfitrión lo recibe (todo por el retransmisor)')
        # El anfitrión se va: la sala se borra (último deseo)
        A.evaluate("__g.quit()"); A.close()
        time.sleep(1.0)
        check(not any(code in t for t in stats()['retained']), 'si el anfitrión se va, su sala desaparece (último deseo)')
        B.close()

        # ── Futbolín en tiempo real ──
        F1 = player(b, 'Fede', errs, 'foosball'); F2 = player(b, 'Gema', errs, 'foosball')
        F1.click('[data-do=go-online]'); F2.click('[data-do=go-online]')
        F1.wait_for_selector('.ol-status[data-state=online]', timeout=10000)
        F1.click('[data-ol-do=create]'); F1.wait_for_selector('.ol-code-big', timeout=10000)
        code = F1.evaluate('__g.lobby.code')
        F2.wait_for_selector(f'[data-ol-do=join][data-code="{code}"]', timeout=10000); F2.click(f'[data-ol-do=join][data-code="{code}"]')
        F1.wait_for_selector('.ol-seats', timeout=15000); F2.wait_for_selector('.ol-seats', timeout=15000)
        F2.click('[data-ol-do=ready]'); F1.wait_for_function('__g.lobby.net.ready[1]', timeout=8000); F1.click('[data-ol-do=ready]')
        for P in (F1, F2): P.wait_for_function("__g.kind === 'online' && __g.phase === 'play'", timeout=10000)
        check(F2.evaluate("__g.lobby.net.conn.mode") == 'relay', 'futbolín: conexión por retransmisión')
        F2.evaluate("__g.pads[0].dy = -40")
        F1.wait_for_function("__g.remote.off !== null && Math.abs(__g.remote.off) > 5", timeout=5000)
        check(True, 'futbolín: el mando del invitado llega al anfitrión en tiempo real')
        F1.wait_for_function("__g.st.phase === 'live'", timeout=8000); F2.wait_for_timeout(600)
        ax, ay = F1.evaluate("[__g.st.ball.x, __g.st.ball.y]"); bx, by = F2.evaluate("[__g.st.ball.x, __g.st.ball.y]")
        check(abs(ax - bx) < 150 and abs(ay - by) < 150, f'futbolín: la bola va igual en los dos ({ax:.0f},{ay:.0f} / {bx:.0f},{by:.0f})')

        real = [e for e in errs if 'fonts.g' not in e]
        check(not real, 'sin errores de JavaScript' + ('' if not real else ': ' + ' | '.join(real[:5])))
        b.close()
finally:
    srv.terminate()

print('\n' + ('TODO OK' if not bad else f'{len(bad)} FALLOS'))
sys.exit(1 if bad else 0)
