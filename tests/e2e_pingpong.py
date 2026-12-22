"""Ping Pong: aparece en la colección Deportes, menú con 4 niveles, partido contra la CPU devolviendo con el ratón,
pausa y guardado, victoria con logros, rendirse y móvil en vertical.   python3 tests/e2e_pingpong.py"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, local_mode
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path('/tmp/shots'); SHOTS.mkdir(exist_ok=True)
URL = f'file://{ROOT}/index.html'
HOOK = """() => { const g = Nexus.games.registry.get('pingpong'); const m = g.mount; g.mount = (r) => (window.__pp = m(r)); }"""
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); (not c) and bad.append(m)

# Dónde poner el ratón: el punto de contacto previsto o, si saco yo, abajo en el centro
AIM = """() => { const g = window.__pp; if (!g || g.phase !== 'play') return null; const st = g.st, r = g.canvas.getBoundingClientRect();
    if (st.phase === 'serve' && st.server === 0) return { serve: true, x: r.left + r.width / 2, y: r.top + r.height * 0.8 };
    const c = g.pred; if (!c) return null; const q = g.proj(c.x, c.y, c.z);
    return { x: r.left + q.x / g.cv.lw * r.width, y: r.top + q.y / g.cv.lh * r.height }; }"""

def play(page, steps):
    for _ in range(steps):
        a = page.evaluate(AIM)
        if a and a.get('serve'):
            page.mouse.move(a['x'], a['y']); page.mouse.click(a['x'], a['y'])
            if page.evaluate("__pp.st.phase === 'serve' && __pp.st.server === 0"): page.keyboard.press('Space')
        elif a: page.mouse.move(a['x'], a['y'], steps=2)
        page.wait_for_timeout(50)

def player(browser, name, errs, mobile=False):
    ctx = browser.new_context(**({'viewport': {'width': 390, 'height': 844}, 'has_touch': True, 'is_mobile': True} if mobile else {'viewport': {'width': 1366, 'height': 860}}))
    page = ctx.new_page()
    page.on('pageerror', lambda e: errs.append(f'{name}: {e}'))
    page.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text and errs.append(f'{name}: {m.text}'))
    local_mode(page)
    page.goto(URL); register(page, name, 'secreta1'); page.evaluate(HOOK)
    return page

with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []
    A = player(b, 'Pala', errs)

    # ── Catálogo y categoría ──
    A.goto(URL + '#/library'); A.wait_for_timeout(300)
    check(A.locator('a.game-card[href="#/game/pingpong"]').count() == 1, 'ping pong en la biblioteca')
    check(A.evaluate("['pingpong','foosball','billiards'].every(id => Nexus.games.collections.of(id).id === 'deportes')"), 'ping pong, futbolín y billar en la colección Deportes')

    # ── Menú ──
    A.goto(URL + '#/game/pingpong'); A.wait_for_timeout(600)
    check(A.locator('.ax-mode').count() == 4 and A.locator('.tm-rules').count() == 1, 'menú: 4 niveles y reglas')
    check(A.locator('.game-header .badge, .game-header [class*=badge]').filter(has_text='Deporte').count() >= 1 or 'Deporte' in A.inner_text('.page-game'), 'insignia «Deporte»')
    A.screenshot(path=str(SHOTS / 'pingpong_menu.png'))

    # ── Partido contra la CPU ──
    A.click('.ax-mode[data-mode=easy]'); A.click('[data-do=start]'); A.wait_for_timeout(400)
    check(A.evaluate("__pp.phase === 'play' && __pp.level.id === 'easy' && __pp.st.points === 11 && __pp.st.bestOf === 1"), 'partido en Fácil a 11 puntos')
    play(A, 260)
    st = A.evaluate("({ score: __pp.st.score, rally: Math.max(__pp.st.stats[0].maxRally, __pp.st.rally), pts: __pp.st.score[0] + __pp.st.score[1], dbg: [__pp.phase, __pp.st.phase, __pp.st.server, __pp.st.rally, !!document.querySelector('.modal-overlay.active')] })")
    check(st['pts'] >= 1 or st['rally'] >= 6, f"se juegan puntos ({st['score']}, peloteo {st['rally']})")
    check(st['rally'] >= 3, f"se devuelve la bola con el ratón (peloteo máx. {st['rally']})")
    A.screenshot(path=str(SHOTS / 'pingpong_play.png'))

    # ── Pausa y guardado ──
    A.keyboard.press('p'); A.wait_for_timeout(200)
    check(A.evaluate("__pp.phase") == 'paused', 'pausa con P')
    saved = A.evaluate("Nexus.storage.get('run:' + Nexus.services.users.current().id + ':pingpong')")
    check(bool(saved) and saved['st']['score'] == st['score'], 'el marcador queda guardado')
    A.goto(URL + '#/home'); A.wait_for_timeout(200); A.goto(URL + '#/game/pingpong'); A.wait_for_timeout(700)
    check(A.evaluate("__pp.phase === 'paused' && __pp.st.score.join() === %r" % ','.join(map(str, st['score']))), 'al volver se recupera el partido')
    A.keyboard.press('p'); A.wait_for_timeout(200)
    check(A.evaluate("__pp.phase") == 'play', 'seguir tras la pausa')

    # ── Victoria (forzada: 10-0 y punto) ──
    A.evaluate("""() => { const st = __pp.st, L = Nexus.games.pingpongLogic; st.score = [10, 0]; st.stats[1].points = 0; st.rally = 0; L.point(st, 0, 'winner'); }""")
    A.wait_for_selector('.modal-overlay.active', timeout=6000); A.wait_for_timeout(300)
    t = A.inner_text('.modal-overlay.active')
    check('VICTORIA' in t, 'victoria al ganar el juego')
    check(A.evaluate("Nexus.services.progress.stats('pingpong').byMode.easy.wins") == 1, 'victoria registrada en Fácil')
    um = A.evaluate("Nexus.services.achievements.unlockedMap()")
    check(bool(um.get('pp_first')) and bool(um.get('pp_ace')), 'logros: primera victoria y ace')
    check(A.evaluate("Nexus.storage.get('run:' + Nexus.services.users.current().id + ':pingpong')") is None, 'al acabar se borra el guardado')
    A.screenshot(path=str(SHOTS / 'pingpong_win.png'))

    # ── Rendirse ──
    A.locator('.modal-overlay.active button', has_text='Otro partido').click(); A.wait_for_timeout(500)
    check(A.evaluate("__pp.phase") == 'play', 'otro partido')
    A.click('#tm-resign'); A.wait_for_timeout(250)
    A.locator('.modal-overlay.active button', has_text='Rendirme').click()
    A.wait_for_timeout(1500)
    check('DERROTA' in A.inner_text('.modal-overlay.active'), 'rendirse cuenta como derrota')
    check(A.evaluate("Nexus.services.progress.stats('pingpong').played") == 2, 'dos partidos registrados')

    # ── Móvil en vertical ──
    M = player(b, 'Movil', errs, mobile=True)
    M.goto(URL + '#/game/pingpong'); M.wait_for_timeout(600)
    M.locator('[data-do=start]').first.click(); M.wait_for_timeout(400)
    check(M.evaluate("__pp.cv.lh > __pp.cv.lw"), 'en móvil la mesa va en vertical')
    play(M, 200)
    check(M.evaluate("__pp.st.score[0] + __pp.st.score[1] >= 1 || __pp.st.rally >= 1"), 'en móvil se juega')
    M.screenshot(path=str(SHOTS / 'pingpong_mobile.png'))

    check(not errs, 'sin errores en consola: ' + '; '.join(errs[:3]))
    b.close()

print('TODO OK' if not bad else f'{len(bad)} FALLO(S)'); sys.exit(1 if bad else 0)
