"""Tetris Fusion, Pac-Man Nexus y Snake Neón: biblioteca, partida por teclado, fin de partida,
guardado de récord/logros, ajustes y vista móvil.
python3 tests/e2e_arcade.py"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path('/tmp/shots'); SHOTS.mkdir(exist_ok=True)
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); (not c) and bad.append(m)

with sync_playwright() as p:
    b = p.chromium.launch(); page = b.new_page(viewport={'width': 1366, 'height': 800}); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text and errs.append(m.text))
    page.goto(f'file://{ROOT}/index.html'); register(page, 'Tester', 'secreta1')
    page.evaluate("""() => { for (const id of ['snake','tetris','pacman']) { const g = Nexus.games.registry.get(id); const m = g.mount; g.mount = (r) => (window['__'+id] = m(r)); } }""")

    # Biblioteca
    page.goto(f'file://{ROOT}/index.html#/library'); page.wait_for_timeout(400)
    for gid in ('snake', 'tetris', 'pacman'):
        check(page.locator(f'a.game-card[href="#/game/{gid}"]').count() == 1, f'{gid} disponible en la biblioteca')
    check(page.locator('[data-soon]').count() == 0, 'no quedan juegos "próximamente" (Pong ya está disponible)')

    # Snake: partida real por teclado
    page.goto(f'file://{ROOT}/index.html#/game/snake'); page.wait_for_timeout(500)
    check(page.locator('.ax-mode').count() == 4, 'Snake: 4 modos')
    page.click('.ax-mode[data-mode=rival]'); page.click('[data-do=start]'); page.wait_for_timeout(200)
    check(page.evaluate('__snake.rivals.length') == 1, 'Snake/Rival: aparece un rival con IA')
    page.keyboard.press('ArrowUp'); page.wait_for_timeout(600)
    check(page.evaluate('__snake.waiting') is False, 'Snake: la partida arranca al pulsar una flecha')
    page.screenshot(path=str(SHOTS / 'snake_rival.png'))
    page.evaluate("__snake.score = 2100; __snake.stats.maxLen = 16; __snake.die('Prueba')"); page.wait_for_timeout(1000)
    check(page.locator('.modal-overlay.active').count() == 1, 'Snake: modal de fin de partida')
    check(page.locator('.unlock-row').count() >= 2, 'Snake: logros desbloqueados al terminar')
    page.screenshot(path=str(SHOTS / 'snake_result.png'))
    page.evaluate("document.querySelector('.modal-overlay.active') && Nexus.ui.modal.closeAll()")
    check(page.evaluate("Nexus.services.progress.stats('snake').byMode.rival.bestScore") == 2100, 'Snake: récord guardado por modo')

    # Zona
    page.evaluate("__snake.newGame('zone'); __snake.waiting=false; __snake.zone.next=0.01; __snake.update(0.05); __snake.zone.next=2")
    page.wait_for_timeout(500); page.screenshot(path=str(SHOTS / 'snake_zone.png'))
    check(page.evaluate('__snake.zone.l') == 1, 'Snake/Zona: la lava avanza')

    # Tetris
    page.goto(f'file://{ROOT}/index.html#/game/tetris'); page.wait_for_timeout(500)
    check(page.locator('.ax-mode').count() == 6, 'Tetris: 6 modos (con Normal y Sprint puro)')
    check(page.evaluate('__tetris.mode.id') == 'normal', 'Tetris: abre en modo Normal')
    page.click('[data-do=start]'); page.wait_for_timeout(300)
    gap = page.evaluate("document.querySelector('.tt-next-card').getBoundingClientRect().left - document.querySelector('#tt-wrap').getBoundingClientRect().right")
    check(abs(gap) <= 1, f'Tetris: las siguientes van pegadas al tablero ({gap})')
    check(page.locator('#tt-energy-card').is_hidden() and all(it is None or it.get('pw') is None for it in page.evaluate('__tetris.queue')), 'Tetris Normal: sin energía ni bloques de poder')
    speeds = page.evaluate("[1, 5, 10].map(l => { const o = __tetris.level; __tetris.level = l; const g = __tetris.gravityInterval(); __tetris.level = o; return g; })")
    check(abs(speeds[0] - 1) < 0.01 and 0.3 < speeds[1] < 0.4 and 0.05 < speeds[2] < 0.08, f'Tetris: curva de caída de la guía {[round(x, 3) for x in speeds]}')
    for k in ['ArrowLeft', 'ArrowUp', 'Space', 'c']: page.keyboard.press(k); page.wait_for_timeout(80)
    check(page.evaluate('__tetris.piecesLocked') >= 1, 'Tetris: la caída directa fija una pieza')
    page.evaluate("__tetris.score = 25000; __tetris.gameOver(false, 'Prueba')"); page.wait_for_timeout(1000)
    check(page.locator('.modal-overlay.active').count() == 1, 'Tetris: modal de fin de partida')
    page.evaluate("Nexus.ui.modal.closeAll()")
    check(page.evaluate("Nexus.services.progress.stats('tetris').bestScore") == 25000, 'Tetris: récord guardado')

    # Pac-Man
    page.goto(f'file://{ROOT}/index.html#/game/pacman'); page.wait_for_timeout(500)
    check(page.locator('.ax-mode').count() == 3, 'Pac-Man: 3 modos')
    page.click('.ax-mode[data-mode=horde]'); page.click('[data-do=start]'); page.wait_for_timeout(2500)
    check(page.locator('.pm-enemy').count() == 8, 'Pac-Man/Horda: 8 tipos de enemigo en el bestiario')
    page.keyboard.press('ArrowLeft'); page.wait_for_timeout(800)
    page.screenshot(path=str(SHOTS / 'pacman_horde.png'))

    # Ajustes y stats
    page.goto(f'file://{ROOT}/index.html#/settings'); page.wait_for_timeout(400)
    check(page.locator('[data-choice$="defaultMode"]').count() == 0 and page.locator('[data-setting="tetris.ghost"]').count() == 0, 'Ajustes: sin modos iniciales ni ajustes de juegos')
    page.goto(f'file://{ROOT}/index.html#/game/tetris'); page.wait_for_timeout(400)
    page.click('.game-settings-btn'); page.wait_for_timeout(300)
    check(page.locator('.modal-overlay.active [data-setting="tetris.ghost"]').count() == 1, 'Tetris: ajustes dentro del juego (⚙️)')
    page.click('.modal-overlay.active [data-setting="tetris.ghost"]'); page.wait_for_timeout(100)
    check(page.evaluate("Nexus.services.settings.get('tetris.ghost')") is False, 'el ajuste del juego se guarda')
    page.evaluate("Nexus.ui.modal.closeAll()")
    page.goto(f'file://{ROOT}/index.html#/stats'); page.wait_for_timeout(400)
    check('Snake' in page.inner_text('#view'), 'Estadísticas incluyen Snake')

    # Móvil
    m = b.new_page(viewport={'width': 390, 'height': 800}, has_touch=True, is_mobile=True)
    m.on('pageerror', lambda e: errs.append(str(e)))
    m.goto(f'file://{ROOT}/index.html')
    register(m, 'Mov', 'secreta1')
    m.goto(f'file://{ROOT}/index.html#/game/snake'); m.wait_for_timeout(500)
    m.click('[data-do=start]'); m.wait_for_timeout(300)
    check(m.locator('#sn-touch').is_visible(), 'Snake móvil: controles táctiles visibles')
    m.screenshot(path=str(SHOTS / 'snake_mobile.png'))

    check(not errs, 'sin errores de JS: ' + '; '.join(errs))
    b.close()
print('\nRESULT:', 'OK' if not bad else 'FALLOS: ' + ', '.join(bad))
