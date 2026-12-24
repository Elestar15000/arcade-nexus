"""Rankings: podio con los tres primeros (avatar grande con marco, título, rango y su marca), tabla con el resto (avatar
mediano, título y rango en pastilla), top de cada juego con su podio, barra de categorías que se desplaza (flechas,
rueda del ratón y la pestaña activa siempre a la vista), comparar logros y móvil.
python3 tests/e2e_rankings.py"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = f'file://{ROOT}/index.html'
OUT = pathlib.Path('/tmp/shots'); OUT.mkdir(exist_ok=True)
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); (not c) and bad.append(m)

# Ocho jugadores de prueba (el servidor se sustituye por esta lista) con marcos, títulos y marcas en Tetris
FAKE = """async () => {
  const me = Nexus.services.users.current(), data = Nexus.services.users.data();
  const base = Nexus.domain.leaderboard.summarize(Object.assign({}, me, { data }));
  const R = Nexus.services.rewards;
  const frames = R.CATALOG.filter(c => c.kind === 'frame').map(c => c.id), titles = R.CATALOG.filter(c => c.kind === 'title').map(c => c.id);
  const ach = Nexus.services.achievements.all().slice(0, 40).map(a => a.id);
  const names = ['Mr. Black', 'Lucía', 'KaiserX', 'Patri', 'NeoGamer', 'Sofía_22', 'Draco', 'Ana'];
  const players = names.map((n, i) => Object.assign({}, base, { id: 'u' + i, name: n, frame: frames[i % frames.length], title: titles[(i * 3) % titles.length],
     level: 40 - i * 4, totalXP: 90000 - i * 9000, wins: 300 - i * 30, played: 500 - i * 40, achievements: 80 - i * 7, points: 4000 - i * 400, showcase: ach.slice(i * 3, i * 3 + 3), ach: ach.slice(0, 10 - i),
     pet: { best: 60 - i * 6, count: 30 - i * 3, days: 90 - i * 8, hat: '', glasses: '', wear: '' },
     stats: { tetris: { played: 50 - i * 4, wins: 30 - i * 3, bestScore: 120000 - i * 11000, bestTime: null, bestStreak: 5 } } }));
  Nexus.backend.leaderboard = async () => ({ players, updatedAt: Date.now() });
}"""

with sync_playwright() as p:
    b = p.chromium.launch(ignore_default_args=['--hide-scrollbars']); errs = []
    page = b.new_page(viewport={'width': 1366, 'height': 900})
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(URL); register(page, 'Rankero'); page.evaluate(FAKE)
    page.goto(URL + '#/rankings'); page.wait_for_selector('.rk-podium'); page.wait_for_timeout(500)
    pods = page.locator('.rk-pod')
    check(pods.count() == 3 and [pods.nth(i).get_attribute('class').split()[1] for i in range(3)] == ['p2', 'p1', 'p3'], 'podio: 2.º · 1.º · 3.º')
    p1 = page.locator('.rk-pod.p1')
    check('Mr. Black' in p1.inner_text() and '90.000' in p1.inner_text() and p1.locator('.rk-crown').count() == 1, 'podio: el 1.º con corona y su XP')
    check(p1.locator('.avatar-xl.has-frame').count() == 1 and p1.locator('.nx-title').count() == 1 and p1.locator('.rk-rank.r-leyenda').count() == 1, 'podio: avatar grande con marco, título y rango')
    av = p1.locator('.avatar').bounding_box()
    check(av['width'] >= 88, f'podio: avatar del 1.º grande ({round(av["width"])} px)')
    rows = page.locator('.rk-list tbody tr')
    check(rows.count() == 6 and rows.first.locator('.rk-pos').inner_text() == '4', 'tabla: el resto, desde el 4.º (con el jugador actual)')
    r4 = rows.first
    check(r4.locator('.avatar-md').count() == 1 and r4.locator('.rk-title .nx-title-md').count() == 1 and r4.locator('.rk-rank').count() == 1, 'tabla: avatar mediano, título y rango en pastilla')
    check(page.locator('.rk-list tr.me .rk-you').count() == 1, 'tabla: tu fila marcada')
    page.screenshot(path=str(OUT / 'rk_general.png'))
    # Barra de categorías
    wrap = page.locator('#rk-tabs-wrap'); strip = page.locator('#rk-tabs')
    check('can-next' in wrap.get_attribute('class') and page.locator('.rk-tabs-arrow.next').is_visible(), 'categorías: hay más a la derecha (flecha)')
    page.click('.rk-tabs-arrow.next'); page.wait_for_timeout(700)
    check(strip.evaluate('e => e.scrollLeft') > 100 and 'can-prev' in wrap.get_attribute('class'), 'categorías: la flecha desplaza la barra')
    page.locator('.rk-tabs-arrow.prev').click(); page.wait_for_timeout(700)
    strip.hover(); page.mouse.wheel(0, 400); page.wait_for_timeout(400)
    check(strip.evaluate('e => e.scrollLeft') > 100, 'categorías: la rueda del ratón desplaza en horizontal')
    sb = strip.evaluate("e => getComputedStyle(e, '::-webkit-scrollbar-thumb').backgroundImage")
    check('gradient' in sb, 'categorías: barra de desplazamiento con los colores de Nexus')
    # Top de un juego
    page.evaluate("document.querySelector('[data-tab=tetris]').click()"); page.wait_for_timeout(900)
    t = page.locator('[data-tab=tetris]').bounding_box(); s = strip.bounding_box()
    check(t['x'] >= s['x'] + 40 and t['x'] + t['width'] <= s['x'] + s['width'] - 40, 'categorías: la pestaña activa queda a la vista')
    check('Top de' in page.inner_text('.rk-game-head') and '120.000' in page.locator('.rk-pod.p1').inner_text(), 'juego: cabecera «Top de…» y podio con la mejor puntuación')
    check(page.locator('.rk-pod.p1 .has-frame').count() == 1 and page.locator('.rk-pod.p1 .nx-title').count() == 1, 'juego: el podio lleva marco y título')
    page.screenshot(path=str(OUT / 'rk_juego.png'))
    page.locator('.rk-pod.p2').click(); page.wait_for_selector('.modal-overlay.active')
    check(page.locator('.rk-cmp-head').count() == 1, 'pulsar uno del podio: comparar logros')
    page.keyboard.press('Escape')
    # Móvil
    m = b.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    m.on('pageerror', lambda e: errs.append(str(e)))
    m.goto(URL); register(m, 'Rankmovil'); m.evaluate(FAKE)
    m.goto(URL + '#/rankings'); m.wait_for_selector('.rk-podium'); m.wait_for_timeout(500)
    check(m.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'móvil: sin desbordamiento horizontal')
    bx = [m.locator('.rk-pod').nth(i).bounding_box() for i in range(3)]
    check(all(x['x'] >= 0 and x['x'] + x['width'] <= 391 for x in bx), 'móvil: el podio cabe entero')
    m.screenshot(path=str(OUT / 'rk_movil.png'), full_page=True)
    check(not errs, 'sin errores de JavaScript' + ('' if not errs else ': ' + ' | '.join(errs[:3])))
    b.close()
print('\nTODO OK' if not bad else f'\n{len(bad)} FALLOS')
sys.exit(1 if bad else 0)
