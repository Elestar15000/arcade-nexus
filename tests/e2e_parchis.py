"""Parchís: menú, contra la máquina (tablero de 6, color elegido, rivales y nivel), tirar y mover, guardado, victoria y
logros; online con tres navegadores: tablero de 6, cada uno elige color (se lo queda el primero), bots activados y
desactivados, colores al azar para bots y para quien no eligió, turnos del invitado, sustitución por bot y móvil.
Arranca dos brokers MQTT locales.   python3 tests/e2e_parchis.py"""
import pathlib, subprocess, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, local_mode
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path('/tmp/shots'); SHOTS.mkdir(exist_ok=True)
PORTS = (18893, 18894)
BROKERS = [f'ws://localhost:{p}' for p in PORTS]
URL = f'file://{ROOT}/index.html'
HOOK = """() => { Nexus.games.cards.TableSession.speed = 0.08;
    const g = Nexus.games.registry.get('parchis'); const m = g.mount; g.mount = (r) => (window.__pa = m(r)); }"""
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m, flush=True); (not c) and bad.append(m)
brokers = [subprocess.Popen(['node', str(ROOT / 'tests/mqtt_test_broker.mjs'), str(p)], stdout=subprocess.DEVNULL) for p in PORTS]
time.sleep(0.6)

def player(browser, name, errs, mobile=False):
    ctx = browser.new_context(**({'viewport': {'width': 390, 'height': 840}, 'has_touch': True, 'is_mobile': True} if mobile else {'viewport': {'width': 1366, 'height': 900}}))
    page = ctx.new_page()
    page.on('pageerror', lambda e: errs.append(f'{name}: {e}'))
    page.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text and errs.append(f'{name}: {m.text}'))
    local_mode(page, BROKERS)
    page.goto(URL); register(page, name, 'secreta1'); page.evaluate(HOOK)
    return page

def open_game(page):
    if page.evaluate('location.hash').startswith('#/game/'): page.goto(URL + '#/home'); page.wait_for_timeout(150)
    page.goto(URL + '#/game/parchis'); page.wait_for_timeout(500)

def my_turn(page, timeout=20000):
    try: page.wait_for_function("__pa.v && __pa.v.myTurn && __pa.v.phase === 'roll' && !__pa.anim", timeout=timeout)
    except Exception:
        print('ESTADO', page.evaluate("JSON.stringify({ v: __pa.v && { turn: __pa.v.turn, me: __pa.v.me, phase: __pa.v.phase, my: __pa.v.myTurn }, anim: !!__pa.anim, st: __pa.session && __pa.session.state.phase, pause: __pa.session && __pa.session.state.pause, log: __pa.v && __pa.v.log.slice(-3) })"))
        raise

try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--disable-features=WebRtcHideLocalIpsWithMdns'])
        errs = []
        A = player(b, 'Ana', errs)
        A.goto(URL + '#/library'); A.wait_for_timeout(300)
        check(A.locator('a.game-card[href="#/game/parchis"]').count() == 1, 'parchís en la biblioteca')
        open_game(A)
        check(A.locator('.pa-choice').count() == 2 and A.locator('.pa-rules').count() == 1, 'menú: contra la máquina, online y reglas')

        # ── Contra la máquina: tablero de 6, morado, 2 rivales, Fácil ──
        A.click('[data-do=go-cpu]'); A.wait_for_timeout(150)
        A.click('[data-size="6"]'); A.wait_for_timeout(100)
        check(A.locator('.pa-colors-cpu .pa-color').count() == 6, 'tablero de 6: seis colores para elegir')
        A.click('[data-color="4"]'); A.click('[data-rivals="2"]'); A.click('.ax-mode[data-mode=easy]'); A.wait_for_timeout(100)
        A.screenshot(path=str(SHOTS / 'parchis_setup.png'))
        A.click('[data-do=start]'); A.wait_for_timeout(500)
        v = A.evaluate("({ size: __pa.v.size, n: __pa.v.n, me: __pa.v.colors[__pa.v.me], colors: __pa.v.colors })")
        check(v['size'] == 6 and v['n'] == 3 and v['me'] == 4 and len(set(v['colors'])) == 3, f'partida de 3 en tablero de 6 y juegas con morado ({v})')
        check(v['colors'] == sorted(v['colors']), 'el turno sigue el orden de los colores en el tablero')
        check(A.locator('#pa-static .pa-cell').count() == 102 + 6 * 7, 'tablero de 6 dibujado: 102 casillas y 6 pasillos')
        check(sorted(v['colors']) == [0, 2, 4], f'con pocos jugadores los colores se reparten alrededor del tablero ({v["colors"]})')
        check(A.evaluate("!!__pa.session.state.opening && __pa.session.state.opening.length >= 1") and A.locator('#pa-opening .pa-open-p').count() >= 3, 'tirada inicial: se ve el dado de cada jugador')
        check(A.evaluate("getComputedStyle(document.querySelector('[data-pill=ping]').closest('.pill')).display") == 'none', 'contra la máquina no se muestra la latencia')
        check(A.locator('.parchis.nx-skin .gh-hero').count() == 1 and A.locator('.pa-player-tok').count() == 3, 'piel de marca: cabecera grande y fichas de color en los jugadores')
        check(A.locator('#pa-static .pa-safe-mark').count() == 18, 'los seguros se marcan con estrella (18 en el tablero de 6)')
        check(A.locator('#pa-tokens .pa-tok-n.g').count() == 8, 'las fichas rivales llevan la inicial de su color')
        fast0 = A.evaluate("!!Nexus.services.settings.get('parchis.fast')")
        A.click('#pa-speed'); A.wait_for_timeout(100)
        check(A.evaluate("!!Nexus.services.settings.get('parchis.fast')") != fast0 and A.evaluate("__pa.session.pauseScale") == (0.6 if not fast0 else 1), 'el botón ⏩ ×2 acelera la partida')
        A.click('#pa-speed'); A.wait_for_timeout(100)
        # Tirar y mover: se le da el turno a la persona con el dado trucado
        GIVE = """(toks) => { const s = __pa.session, st = s.state, me = __pa.mySeat; st.allowForce = true;
            if (toks) st.tokens[me] = toks; st.turn = me; st.phase = 'roll'; st.pause = 0; st.pending = null; st.sixes = 0; st.die = null; st.bonus = [];
            clearTimeout(s.timer); s.schedule(); s.broadcast(); }"""
        A.evaluate(GIVE, [-1, -1, -1, -1])
        my_turn(A)
        A.click('#pa-roll')                                   # tirada real (sin trucar) desde el botón
        A.wait_for_function("__pa.session.state.stats[__pa.mySeat].rolls >= 1", timeout=4000)
        check(True, 'el botón «Tirar» tira el dado')
        check(A.locator('#pa-bigdie:not([hidden]) .pa-die.big').count() == 1, 'al tirar se ve rodar un dado grande sobre el tablero')
        A.wait_for_timeout(400)
        A.evaluate(GIVE, [-1, -1, -1, -1]); my_turn(A)
        A.evaluate("__pa.act({ type: 'roll', forceDie: 5 })")
        A.wait_for_function("__pa.v.tokens[__pa.v.me].filter(p => p === 0).length === 1", timeout=5000)
        check(True, 'con un 5 sale una ficha (movimiento único: se hace solo)')
        A.wait_for_timeout(500)
        A.evaluate(GIVE, [0, 10, -1, -1]); my_turn(A)
        A.evaluate("__pa.act({ type: 'roll', forceDie: 3 })")
        A.wait_for_function("__pa.v.myTurn && __pa.v.phase === 'move' && __pa.v.legal.length === 2", timeout=5000)
        A.wait_for_timeout(700)
        check(A.evaluate("__pa.v.tokens[__pa.v.me].join()") == '0,10,-1,-1' and A.locator('.pa-tok.can').count() == 2, 'con dos opciones espera a que elijas: dos fichas resaltadas')
        A.locator('.pa-tok.can[data-tok$=":1"]').hover(force=True); A.wait_for_timeout(100)
        check(A.locator('.pa-dest').count() == 2, 'los destinos posibles se ven siempre (también en táctil)')
        check(A.locator('.pa-dest.hot').count() == 1 and A.locator('.pa-dest.dim').count() == 1, 'al pasar por encima de una ficha se resalta su destino')
        A.locator('.pa-dest[data-target="1"] circle').click(force=True)
        A.wait_for_function("__pa.v.tokens[__pa.v.me][1] === 13", timeout=5000)
        check(True, 'tocar el destino mueve la ficha')
        A.wait_for_timeout(500)
        A.evaluate(GIVE, [0, 10, -1, -1]); my_turn(A)
        A.evaluate("__pa.act({ type: 'roll', forceDie: 3 })")
        A.wait_for_function("__pa.v.myTurn && __pa.v.phase === 'move' && __pa.v.legal.length === 2 && !__pa.anim", timeout=5000)
        A.locator('.pa-tok.can[data-tok$=":0"]').focus(); A.keyboard.press('Enter')
        A.wait_for_function("__pa.v.tokens[__pa.v.me][0] === 3", timeout=5000)
        check(True, 'teclado: Intro sobre una ficha enfocada la mueve')
        A.wait_for_timeout(500)
        A.evaluate(GIVE, [0, 10, -1, -1]); my_turn(A)
        A.evaluate("__pa.act({ type: 'roll', forceDie: 3 })")
        A.wait_for_function("__pa.v.myTurn && __pa.v.phase === 'move' && __pa.v.legal.length === 2 && !__pa.anim", timeout=5000)
        A.evaluate("""(() => { const t = __pa.layout(__pa.v).find(x => x.s === __pa.v.me && x.k === 1); const m = __pa.svg.getScreenCTM();
            const p = new DOMPoint(t.xy[0] + 20, t.xy[1] + 6).matrixTransform(m); __pa.tapNearest({ clientX: p.x, clientY: p.y }); })()""")
        A.wait_for_function("__pa.v.tokens[__pa.v.me][1] === 13", timeout=5000)
        check(True, 'un toque cerca de una ficha movible (fuera del círculo) la mueve')
        A.wait_for_timeout(600)
        A.screenshot(path=str(SHOTS / 'parchis_cpu6.png'))
        # Guardado
        # Se compara con lo que queda guardado al salir (la CPU puede mover entre el guardado manual y la salida)
        key = A.evaluate("__pa.saveKey()")
        A.goto(URL + '#/home'); A.wait_for_timeout(200)
        # Turno del jugador en lo guardado: así la CPU no mueve antes de poder comparar
        toks = A.evaluate("""(k) => { const r = Nexus.storage.get(k); r.st.turn = r.me; r.st.phase = 'roll'; r.st.pause = 0; r.st.pending = null;
            Nexus.storage.set(k, r); return JSON.stringify(r.st.tokens); }""", key)
        open_game(A)
        # Se mira en cuanto vuelve a estar en juego (si no, la CPU puede mover antes de comprobarlo)
        A.wait_for_function("window.__pa && __pa.state === 'playing' && __pa.session && __pa.v", timeout=4000)
        restored = A.evaluate("JSON.stringify(__pa.session.state.tokens)")
        check(A.evaluate("__pa.kind === 'cpu' && __pa.v.size === 6") and restored == toks, 'partida recuperada al volver')
        # Victoria
        A.evaluate("""(() => { const st = __pa.session.state, me = __pa.mySeat;
            st.stats[me].captured = 0; for (let s = 0; s < st.n; s++) if (s !== me) st.tokens[s] = st.tokens[s].map(p => Math.min(p, 40)); })()""")
        A.evaluate(GIVE, [105, 105, 105, 103]); my_turn(A)
        A.evaluate("__pa.act({ type: 'roll', forceDie: 2 })")
        A.wait_for_selector('.modal-overlay.active .modal-stats-grid', timeout=10000)
        t = A.inner_text('.modal-overlay.active')
        check('VICTORIA' in t, 'meter la cuarta ficha (movimiento único, se hace solo): victoria')
        check(A.evaluate("Nexus.services.progress.stats('parchis').byMode.easy.wins") == 1, 'victoria registrada en Fácil')
        um = A.evaluate("Nexus.services.achievements.unlockedMap()")
        check(bool(um.get('pa_first')) and bool(um.get('pa_perfect')) and bool(um.get('pa_untouched')), 'logros: primera victoria, paseo triunfal e intocable')
        A.screenshot(path=str(SHOTS / 'parchis_win.png'))
        A.evaluate('Nexus.ui.modal.closeAll()'); A.wait_for_timeout(200)
        check(A.evaluate("Nexus.storage.get('run:' + Nexus.services.users.current().id + ':parchis')") is None, 'al acabar se borra el guardado')
        A.click('.game-settings-btn'); A.wait_for_timeout(250)
        check(A.locator('.modal-overlay.active [data-key="parchis.autoMove"], .modal-overlay.active [data-setting="parchis.autoMove"]').count() + A.locator('.modal-overlay.active').filter(has_text='Partida rápida').count() >= 1, 'ajustes del juego: mover solo y partida rápida')
        A.keyboard.press('Escape'); A.wait_for_timeout(200)

        # ── Contra la máquina con dos dados ──
        A.evaluate("__pa.showHome()"); A.click('[data-do=go-cpu]'); A.wait_for_timeout(200)
        A.click('[data-size="4"]'); A.click('[data-rivals="1"]'); A.click('[data-dice="2"]'); A.click('[data-full="0"]')
        A.click('[data-do=start]')
        A.wait_for_function("__pa.v && __pa.v.two && __pa.v.phase !== 'wait'", timeout=10000)
        check(A.evaluate("__pa.session.state.two") and A.locator('#pa-roll .pa-die').count() == 2, 'dos dados: la partida contra la máquina usa dos dados (botón con dos dados)')
        A.evaluate("""() => { const s = __pa.session, st = s.state; clearTimeout(s.timer); st.allowForce = true; st.turn = __pa.mySeat; st.phase = 'roll'; st.pause = 0; st.pending = null;
            st.tokens[__pa.mySeat] = [10, 20, -1, -1]; st.dbl = 0; st.left = []; st.dice = null; s.broadcast(); }""")
        A.wait_for_function("__pa.v.myTurn && __pa.v.phase === 'roll'", timeout=4000)
        A.evaluate("__pa.session.act(__pa.mySeat, { type: 'roll', forceDice: [3, 4] })")
        A.wait_for_function("__pa.v.myTurn && __pa.v.phase === 'move'", timeout=4000); A.wait_for_timeout(300)
        check(A.locator('.pa-dchip[data-usedie]').count() == 2 and A.locator('.pa-dest[data-d="3"]').count() >= 1 and A.locator('.pa-dest[data-d="4"]').count() >= 1, 'dos dados: los dos dados en la barra y destinos con +3 y +4')
        check('Mueve con el' in A.inner_text('#pa-turn'), 'la barra dice con qué dados mueves')
        A.locator('.pa-dest[data-d="4"]').first.click(force=True)
        A.wait_for_function("__pa.v.myTurn && __pa.v.phase === 'move' && __pa.v.left.length === 1", timeout=4000)
        check(A.evaluate("__pa.v.left") == [3] and A.locator('.pa-dchip.used').count() == 1, 'tocar el destino +4 usa el 4; queda el 3 (el usado se apaga)')
        # O se mueve solo (una sola ficha puede usar el 3) o aparecen los destinos para elegir ficha
        # (si el tablero se repinta justo al tocar, el toque se pierde: se repite)
        READY3 = "!__pa.v.myTurn || !__pa.v.left.length || !!document.querySelector('.pa-dest[data-d=\"3\"]')"
        for _ in range(3):
            A.wait_for_selector('.pa-dchip[data-usedie="3"]', timeout=4000); A.click('.pa-dchip[data-usedie="3"]')
            try: A.wait_for_function(READY3, timeout=1500); break
            except Exception: pass
        moved = A.evaluate("__pa.v.myTurn ? __pa.v.left.length : 0") == 0
        if not moved:   # el 3 lo pueden usar dos fichas: se elige ficha
            A.locator('.pa-dest[data-d="3"]').first.click(force=True)
        A.wait_for_function("!__pa.v.myTurn || __pa.v.phase === 'roll'", timeout=6000)
        check(A.evaluate("__pa.session.state.tokens[__pa.mySeat].slice(0, 2).reduce((a, b) => a + b, 0)") == 37, 'con los dos dados se avanzan 7 casillas en total y pasa el turno')
        A.evaluate("__pa.session.state.allowForce = true; __pa.session.state.turn = __pa.mySeat; __pa.session.state.phase = 'roll'; __pa.session.state.pause = 0; __pa.session.state.pending = null; __pa.session.state.tokens[__pa.mySeat] = [10, 20, -1, -1]; __pa.session.broadcast()")
        A.wait_for_function("__pa.v.myTurn && __pa.v.phase === 'roll'", timeout=4000)
        A.evaluate("__pa.session.act(__pa.mySeat, { type: 'roll', forceDice: [1, 4] })")
        A.wait_for_function("__pa.v.myTurn && __pa.v.phase === 'move'", timeout=4000)
        check(A.evaluate("__pa.v.legal.every(m => m.d === 'sum' && m.exit)") and '= 5' in A.inner_text('#pa-turn'), 'dos dados que suman 5: sacar ficha (obligatorio)')
        A.wait_for_function("!__pa.v.myTurn || __pa.v.phase !== 'move'", timeout=4000)
        check(A.evaluate("__pa.session.state.tokens[__pa.mySeat].filter(p => p === 0).length") == 1, 'con un solo movimiento posible, la salida se hace sola')
        A.screenshot(path=str(SHOTS / 'parchis_two_dice.png'))
        A.evaluate("__pa.session.state.over = true; __pa.state = 'over'; __pa.save()")

        # ── Online: 3 navegadores ──
        B = player(b, 'Bruno', errs); C = player(b, 'Clara', errs)
        for P in (A, B, C): open_game(P)
        A.evaluate("__pa.showHome()")
        for P in (A, B, C): P.click('[data-do=go-online]')
        A.wait_for_selector('.ol-status[data-state=online]', timeout=8000)
        A.click('[data-ol-do=create]'); A.wait_for_selector('.ol-code-big', timeout=8000)
        code = A.evaluate('__pa.lobby.net.code')
        A.click('[data-ol-do=seats][data-n="6"]'); A.wait_for_timeout(200)
        for P in (B, C):
            P.wait_for_selector(f'[data-ol-do=join][data-code="{code}"]', timeout=10000); P.click(f'[data-ol-do=join][data-code="{code}"]')
            P.wait_for_selector('.pa-room', timeout=15000)
        A.wait_for_function("__pa.lobby.seatList().filter(s => s.kind === 'guest').length === 2", timeout=8000)
        check(B.locator('.pa-colors .pa-color').count() == 6, 'sala: tablero de 6 elegido por el anfitrión (6 colores)')
        check(A.evaluate("__pa.lobby.seatList().length") == 6, 'con bots activados, los huecos hasta 6 son bots')
        # Bruno elige rojo antes que nadie
        B.click('.pa-color[data-c="2"]')
        A.wait_for_function("__pa.lobby.colorOf('g:' + __pa.lobby.net.conn.guestList()[0].id) === 2 || __pa.lobby.seatList().some(s => s.color === 2)", timeout=5000)
        C.wait_for_function("document.querySelector('.pa-color[data-c=\"2\"]').disabled", timeout=5000)
        check(C.evaluate("document.querySelector('.pa-color[data-c=\"2\"]').innerText").find('Bruno') >= 0, 'el rojo aparece ocupado por Bruno para los demás')
        # Clara intenta el rojo a la vez (mensaje directo): el anfitrión lo rechaza
        C.evaluate("__pa.lobby.net.conn.send({ t: 'tb', k: 'pick', c: 2 }, true)")
        C.wait_for_timeout(600)
        owner = A.evaluate("__pa.lobby.seatList().find(s => s.color === 2).name")
        check(owner == 'Bruno', 'el color se lo queda el primero que lo elige')
        C.click('.pa-color[data-c="3"]')
        A.wait_for_function("__pa.lobby.seatList().some(s => s.name === 'Clara' && s.color === 3)", timeout=5000)
        # El anfitrión no puede coger el rojo; elige azul
        check(A.locator('.pa-color[data-c="2"]').is_disabled(), 'el anfitrión no puede elegir un color ya cogido')
        A.click('.pa-color[data-c="1"]'); A.wait_for_timeout(200)
        check(A.evaluate("__pa.lobby.colorOf('host')") == 1, 'el anfitrión elige azul')
        # Soltar y volver a coger
        A.click('.pa-color[data-c="1"]'); A.wait_for_timeout(150)
        check(A.evaluate("__pa.lobby.colorOf('host')") is None, 'tocar tu color lo suelta')
        A.click('.pa-color[data-c="1"]'); A.wait_for_timeout(150)
        # Bots: desactivar y activar
        A.click('[data-ol-do=pbots]'); A.wait_for_timeout(300)
        check(A.evaluate("__pa.lobby.seatList().length") == 3 and B.evaluate("__pa.lobby.tableOpts().bots") is False, 'bots desactivados: sólo los 3 jugadores (el invitado lo ve)')
        A.click('[data-ol-do=pbots]'); A.wait_for_timeout(300)
        check(A.evaluate("__pa.lobby.seatList().filter(s => s.kind === 'bot').length") == 3, 'bots activados de nuevo: 3 bots en los huecos')
        A.click('[data-ol-do=pdice]'); A.wait_for_timeout(300)
        check(B.evaluate("__pa.lobby.tableOpts().dice") == 2 and 'Dos dados' in B.inner_text('.pa-dice-chip'), 'el anfitrión elige dos dados y los invitados lo ven')
        B.screenshot(path=str(SHOTS / 'parchis_room.png'))
        A.click('[data-ol-do=start]')
        for P in (A, B, C): P.wait_for_function("__pa.state === 'playing' && __pa.v && __pa.v.n === 6", timeout=10000)
        info = A.evaluate("__pa.pub.map(p => [p.name, p.color, p.bot])")
        cols = [x[1] for x in info]
        check(sorted(cols) == [0, 1, 2, 3, 4, 5], f'6 jugadores, un color cada uno ({info})')
        byname = {x[0]: x[1] for x in info}
        check(byname.get('Ana') == 1 and byname.get('Bruno') == 2 and byname.get('Clara') == 3, 'cada persona juega con el color que eligió')
        check(set(x[1] for x in info if x[2]) == {0, 4, 5}, 'los bots se reparten al azar los colores que quedaban')
        check(B.evaluate("__pa.v.colors[__pa.v.me]") == 2 and C.evaluate("__pa.v.colors[__pa.v.me]") == 3, 'cada invitado ve su color')
        # Turno de Bruno: tira desde su navegador
        bs = B.evaluate("__pa.v.me")
        check(A.evaluate("__pa.session.state.two") and B.evaluate("__pa.v.two") and A.evaluate("__pa.session.rules.turnTime") == 35, 'online: partida con dos dados (35 s por turno)')
        A.evaluate(f"(() => {{ const s = __pa.session; const st = s.state; st.turn = {bs}; st.phase = 'roll'; st.pause = 0; st.pending = null; st.sixes = 0; st.die = null; st.dbl = 0; st.left = []; st.dice = null; st.tokens[{bs}] = [10, 30, 50, -1]; s.schedule(); s.broadcast(); }})()")
        B.wait_for_function("__pa.v.myTurn && __pa.v.phase === 'roll'", timeout=5000)
        B.click('#pa-roll')
        A.wait_for_function(f"__pa.session.state.stats[{bs}].rolls >= 1", timeout=5000)
        check(True, 'el invitado tira los dados en su turno y lo recibe el anfitrión')
        B.wait_for_function("__pa.v.dice !== null || !__pa.v.myTurn", timeout=5000)
        if B.evaluate("__pa.v.myTurn && __pa.v.phase === 'move'"):
            B.wait_for_timeout(300)
            n0 = B.evaluate("__pa.v.left.length")
            if n0 == 2 and B.locator('.pa-dest[data-d]').count():
                B.locator('.pa-dest[data-d]').first.click(force=True)
                A.wait_for_function(f"__pa.session.state.turn !== {bs} || __pa.session.state.left.length < 2", timeout=5000)
                check(True, 'online: el invitado mueve con uno de sus dos dados')
            check(B.locator('#pa-roll .pa-die').count() == 2, 'online: el invitado ve dos dados')
        A.screenshot(path=str(SHOTS / 'parchis_online6.png'))
        # Clara se va: la sustituye un bot
        cs = A.evaluate("__pa.pub.findIndex(p => p.name === 'Clara')")
        C.evaluate("__pa.quit()")
        A.wait_for_function(f"__pa.session.seats[{cs}].kind === 'bot'", timeout=10000)
        check(True, 'si un jugador se va, un bot ocupa su sitio')
        # Fin: gana Bruno
        A.evaluate(f"""(() => {{ const s = __pa.session, st = s.state; st.over = true; st.winner = {bs}; st.phase = 'over'; st.pause = 0; s.broadcast(); }})()""")
        B.wait_for_selector('.modal-overlay.active .modal-stats-grid', timeout=8000)
        check('VICTORIA' in B.inner_text('.modal-overlay.active'), 'online: Bruno gana')
        check(bool(B.evaluate("Nexus.services.achievements.unlockedMap().pa_online_win")) and bool(A.evaluate("Nexus.services.achievements.unlockedMap().pa_online")), 'logros online')

        # ── Móvil ──
        M = player(b, 'Mia', errs, mobile=True)
        open_game(M); M.click('[data-do=go-cpu]'); M.wait_for_timeout(800)   # con servidor, la sesión se sincroniza y puede repintar
        # Se desplaza hasta abajo (repitiendo si el menú se repinta mientras tanto) y se mira si «Jugar» queda a la vista
        SCROLL = ("(() => { const v = document.querySelector('.view-container'); v.scrollTop = 99999; "
                  "const r = document.querySelector('[data-do=start]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()")
        try: M.wait_for_function(SCROLL, timeout=3000)
        except Exception: pass
        st_r = M.evaluate("(() => { const r = document.querySelector('[data-do=start]').getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; })()")
        check(st_r[0] >= 0 and st_r[1] <= st_r[2], f'móvil: desplazando el menú se llega a «Jugar» {st_r}')
        M.click('[data-do=start]'); M.wait_for_timeout(700)
        check(M.locator('#pa-board').is_visible() and M.locator('#pa-roll').is_visible(), 'móvil: tablero y botón de tirar visibles')
        check(M.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), 'móvil: sin scroll horizontal')
        check(M.evaluate("getComputedStyle(document.querySelector('.view-container')).overflowY") == 'auto', 'móvil: la mesa se puede desplazar en vertical (jugadores e historial)')
        bb = M.locator('#pa-board').bounding_box()
        check(bb['width'] >= 340, f'móvil: el tablero ocupa el ancho ({bb["width"]:.0f}px)')
        M.screenshot(path=str(SHOTS / 'parchis_mobile.png'))

        real = [e for e in errs if 'fonts.g' not in e]
        check(not real, 'sin errores de JavaScript' + ('' if not real else ': ' + ' | '.join(real[:5])))
        b.close()
finally:
    for pr in brokers: pr.terminate()

print('\n' + ('TODO OK' if not bad else f'{len(bad)} FALLOS'))
sys.exit(1 if bad else 0)
