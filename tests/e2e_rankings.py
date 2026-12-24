"""Rankings: podio con los tres primeros (avatar grande con marco, título, rango, su marca y el puesto en el peldaño),
tabla con el resto (avatar mediano, título y rango en pastilla), top de cada juego con su podio, barra de categorías que
se desplaza (sin flechas: rueda del ratón, barra propia y la pestaña activa siempre a la vista), ficha de un jugador
(perfil con su fondo, marcas por juego en carrusel, Nexito en su cúpula y vitrina; cabe en la pantalla) y móvil.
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
  const ach = Nexus.services.achievements.all().filter(a => !a.hidden).slice(0, 40).map(a => a.id);
  const banners = R.CATALOG.filter(c => c.kind === 'banner').map(c => c.id), domes = R.CATALOG.filter(c => c.kind === 'pet-dome').map(c => c.id), hats = R.CATALOG.filter(c => c.kind === 'pet-hat').map(c => c.id);
  const names = ['Mr. Black', 'Lucía', 'KaiserX', 'Patri', 'NeoGamer', 'Sofía_22', 'Draco', 'Ana'];
  const players = names.map((n, i) => Object.assign({}, base, { id: 'u' + i, name: n, frame: frames[i % frames.length], title: titles[(i * 3) % titles.length], banner: banners[i % banners.length] || '',
     level: 40 - i * 4, totalXP: 90000 - i * 9000, wins: 300 - i * 30, played: 500 - i * 40, achievements: 80 - i * 7, points: 4000 - i * 400, showcase: ach.slice(i * 3, i * 3 + 3), ach: ach.slice(0, 10 - i),
     pet: { name: 'Nexito', best: 60 - i * 6, count: 30 - i * 3, days: 90 - i * 8, hat: hats[i] || '', glasses: '', wear: '', dome: domes[i % domes.length] || '' },
     stats: Object.fromEntries(Nexus.games.registry.available().slice(0, 12).map((g, k) => [g.id, { played: 50 - i * 4 + k, wins: 30 - i * 3, bestScore: g.id === 'tetris' ? 120000 - i * 11000 : 900 * (k + 1), bestTime: 60 + k * 7, bestStreak: 5, byMode: {} }])) }));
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
    check(p1.locator('.rk-pod-step .rk-pod-num').inner_text().startswith('1') and page.locator('.rk-pod.p3 .rk-pod-num').inner_text().startswith('3'), 'podio: el puesto, en grande en el peldaño')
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
    check(page.locator('.rk-tabs-arrow').count() == 0 and 'can-next' in wrap.get_attribute('class'), 'categorías: sin flechas a los lados (sólo la barra)')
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
    page.locator('.rk-pod.p2').click(); page.wait_for_selector('.modal-overlay.active .pv'); page.wait_for_timeout(500)
    pv = page.locator('.pv-modal')
    check(page.locator('.pv-hero[class*=" b-"]').count() == 1 and pv.locator('.pv-hero .avatar.has-frame').count() == 1 and pv.locator('.pv-hero .nx-title').count() == 1 and 'Lucía' in pv.locator('.pv-name').inner_text(), 'ficha: perfil con su fondo, marco, título y nombre')
    check(pv.locator('.pv-game').count() == 12 and pv.locator('#pv-car').evaluate('e => e.scrollWidth > e.clientWidth'), 'ficha: marcas de cada juego en un carrusel')
    check(pv.locator('.pv-pet-art .nx-scene').count() == 1, 'ficha: su Nexito en su cúpula')
    check(pv.locator('.pv-ach li').count() == 3 and all(len(pv.locator('.pv-ach li small').nth(i).inner_text()) > 5 for i in range(3)), 'ficha: los tres logros de la vitrina con su descripción')
    bx = pv.bounding_box(); body = pv.locator('.modal-body')
    check(bx['y'] >= 0 and bx['y'] + bx['height'] <= 900 and body.evaluate('e => e.scrollHeight <= e.clientHeight + 2') and pv.evaluate('e => e.scrollHeight <= e.clientHeight + 2'), 'ficha: cabe en la pantalla sin desplazarse')
    page.screenshot(path=str(OUT / 'rk_ficha.png'))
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
    m.locator('.rk-pod.p1').tap(); m.wait_for_selector('.modal-overlay.active .pv'); m.wait_for_timeout(500)
    mv = m.locator('.pv-modal'); mb = mv.bounding_box()
    check(mb['y'] >= -1 and mb['y'] + mb['height'] <= 845 and mv.evaluate('e => e.scrollHeight <= e.clientHeight + 2') and mv.locator('.pv-ach li').count() == 3, 'móvil: la ficha ocupa la pantalla sin desplazarse')
    m.screenshot(path=str(OUT / 'rk_ficha_movil.png'))
    check(not errs, 'sin errores de JavaScript' + ('' if not errs else ': ' + ' | '.join(errs[:3])))
    b.close()
print('\nTODO OK' if not bad else f'\n{len(bad)} FALLOS')
sys.exit(1 if bad else 0)
