"""Auditoría F4: interfaz en móvil (390×844, táctil).
Buscaminas girado y con lupa, Tetris con giro antihorario, gestos y columna de reserva, Pac-Man/Snake solo deslizar,
Pasapalabra compacto, mini-mapa de Hundir la flota, Sudoku, 2048, Solitario y Conexiones.
python3 tests/e2e_mobile.py"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = f'file://{ROOT}/index.html'
SHOTS = pathlib.Path('/tmp/shots'); SHOTS.mkdir(exist_ok=True)
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m, flush=True); (not c) and bad.append(m)

def open_game(page, gid):
    page.evaluate("(id) => { const g = Nexus.games.registry.get(id); if (!g.__hooked) { const m = g.mount; g.mount = (r) => (window.__g = m(r)); g.__hooked = true; } }", gid)
    page.goto(URL + '#/home'); page.wait_for_timeout(100)
    page.goto(URL + f'#/game/{gid}'); page.wait_for_timeout(500)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    page = ctx.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(URL); register(page, 'Movil')

    # ── Buscaminas ──
    open_game(page, 'minesweeper')
    page.evaluate("__g.newGame('hard')"); page.wait_for_timeout(200)
    check(page.evaluate('__g.rotated') is True, 'buscaminas: 16×30 se gira en vertical')
    first = page.evaluate("[...document.querySelectorAll('#board .cell')].slice(0, 2).map(c => c.dataset.row + ',' + c.dataset.col)")
    check(first == ['0,0', '1,0'], f'buscaminas: girado, la primera fila visual es la columna 0 ({first})')
    FIT = '''() => { const W = innerWidth, H = innerHeight, bad = []; for (const e of document.querySelectorAll('.minesweeper :is(.ms-top > *, .power-btn, #btn-new-small, .board-wrapper, #board, .ms-mini, .diff-btn)')) { const r = e.getBoundingClientRect(); if (r.width && (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1)) bad.push(e.className || e.id); }
        const w = document.querySelector('#board-wrapper'); if (w.scrollWidth > w.clientWidth + 1 || w.scrollHeight > w.clientHeight + 1) bad.push('tablero desplazable'); if (document.documentElement.scrollHeight > H + 1) bad.push('página desplazable'); return bad; }'''
    for vw, vh in ((390, 844), (360, 640), (320, 568), (768, 1024), (844, 390), (667, 375)):
        page.set_viewport_size({'width': vw, 'height': vh}); bad = []
        for d in ('easy', 'medium', 'hard', 'nightmare'):
            page.evaluate('d => __g.newGame(d)', d); page.wait_for_timeout(120); bad += [d + ': ' + x for x in page.evaluate(FIT)]
        check(not bad, f'buscaminas {vw}×{vh}: los 4 tableros enteros y sin desplazar {bad}')
        page.screenshot(path=str(SHOTS / f'mobile_minesweeper_{vw}.png'))
    page.set_viewport_size({'width': 390, 'height': 844}); page.wait_for_timeout(150); page.evaluate("__g.newGame('hard')"); page.wait_for_timeout(150)

    # Tocar una casilla tapada pregunta: descubrir, marcar o cancelar
    cell = lambda r, c: f'.cell[data-row="{r}"][data-col="{c}"]'
    has = lambda r, c, k: page.evaluate('([s, k]) => document.querySelector(s).classList.contains(k)', [cell(r, c), k])
    page.tap(cell(8, 15)); page.wait_for_timeout(250)
    check(page.locator('#ms-pick').is_visible() and page.evaluate('__g.firstClick') is True, 'buscaminas: tocar abre el menú y no destapa')
    page.tap('[data-pick=close]'); check(page.locator('#ms-pick').is_hidden() and page.evaluate('__g.cellsRevealed') == 0, 'buscaminas: ✕ cancela')
    page.tap(cell(8, 15)); page.tap('[data-pick=flag]'); check(has(8, 15, 'flagged'), 'buscaminas: la bandera del menú marca')
    page.tap(cell(8, 15)); check(page.locator('[data-pick=dig]').is_hidden(), 'buscaminas: con bandera no se ofrece descubrir')
    page.tap('[data-pick=flag]'); check(not has(8, 15, 'flagged'), 'buscaminas: y se quita desde el menú')
    page.tap(cell(8, 15)); page.tap('[data-pick=dig]'); page.wait_for_timeout(150)
    check(has(8, 15, 'revealed') and page.evaluate('__g.cellsRevealed') > 0, 'buscaminas: la pala destapa')
    for d, R, C in (('easy', 9, 9), ('nightmare', 20, 30)):
        page.evaluate('d => __g.newGame(d)', d); page.wait_for_timeout(120); out = []
        for r, c in ((0, 0), (0, C - 1), (R - 1, 0), (R - 1, C - 1)):
            page.evaluate('([r, c]) => __g.openPick(r, c)', [r, c]); page.wait_for_timeout(230)
            out += page.evaluate("[...document.querySelectorAll('.ms-pk')].map(e => e.getBoundingClientRect()).filter(r => r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight).length ? [1] : []")
        page.evaluate('__g.closePick()'); check(not out, f'buscaminas: el menú cabe en las esquinas ({d})')
    # Pulsación larga: bandera directa, sin menú
    page.evaluate("__g.newGame('easy')"); page.wait_for_timeout(120)
    page.evaluate("document.querySelector('#board').children[0].dispatchEvent(new Event('touchstart', { bubbles: true }))"); page.wait_for_timeout(520)
    check(has(0, 0, 'flagged') and page.locator('#ms-pick').is_hidden(), 'buscaminas: pulsación larga = bandera')
    # Navegación y menú propios
    page.click('.ms-top [data-nav-open]'); page.wait_for_timeout(500)
    check(page.evaluate("(() => { const e = document.elementFromPoint(60, 200); return !!(e && e.closest('.sidebar')); })()"), 'buscaminas: ☰ abre la navegación')
    page.mouse.click(380, 500); page.wait_for_timeout(500)
    page.click('.ms-diff'); page.click('#ms-menu [data-diff=hard]'); page.wait_for_timeout(200)
    if page.evaluate("__g.currentDifficulty") != 'hard': page.click('.modal-buttons .btn-primary'); page.wait_for_timeout(300)
    check(page.evaluate("__g.currentDifficulty") == 'hard' and page.locator('#ms-menu').is_hidden(), 'buscaminas: el menú cambia la dificultad')
    page.click('.ms-top .stat-mines'); check(page.evaluate('__g.flagMode') is True, 'buscaminas: el contador 🚩 activa el modo bandera')
    page.click('.ms-top .stat-mines')
    page.evaluate("__g.handleCellClick(5, 5)"); page.wait_for_timeout(100)
    box = page.locator('#powers-container').bounding_box(); bb = page.locator('#board-wrapper').bounding_box()
    check(box['y'] > bb['y'] + bb['height'] - 2, 'buscaminas: los poderes quedan en una barra bajo el tablero')
    page.click('.power-btn[data-power=shield]'); page.wait_for_timeout(80)
    check(page.evaluate("document.querySelector('#board').classList.contains('pw-shield')"), 'buscaminas: el escudo armado se ve en el tablero')
    page.screenshot(path=str(SHOTS / 'mobile_minesweeper.png'))

    # ── Tetris ──
    open_game(page, 'tetris')
    page.click('[data-do=start]'); page.wait_for_timeout(300)
    check(page.locator('#tt-touch [data-act=ccw]').is_visible(), 'tetris: botón de giro antihorario')
    near = "(() => { const b = document.querySelector('#tt-wrap').getBoundingClientRect(); return ['.tt-hold-card', '.tt-next-card'].every(q => { const r = document.querySelector(q).getBoundingClientRect(); return r.width > 40 && r.left - b.right >= 0 && r.left - b.right < 12; }); })()"
    check(page.evaluate(near), 'tetris: reserva y siguientes junto al tablero')
    TFIT = '''() => { const W = innerWidth, H = innerHeight, bad = []; for (const e of document.querySelectorAll('.tetris :is(.tt-top > *, .tt-touch button, .ax-card, #tt-stage)')) { const r = e.getBoundingClientRect(); if (r.width && (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1)) bad.push(e.className || e.dataset.act); if (r.width && e.matches('.tt-game-card') && e.scrollHeight > e.clientHeight + 1) bad.push('datos cortados'); }
        if (document.documentElement.scrollHeight > H + 1) bad.push('página desplazable'); const s = document.querySelector('#tt-stage').getBoundingClientRect(); if (Math.abs(s.height / s.width - 2) > .03) bad.push('tablero deformado'); return bad; }'''
    for vw, vh in ((390, 844), (412, 915), (360, 640), (320, 568), (768, 1024), (844, 390), (667, 375)):
        page.set_viewport_size({'width': vw, 'height': vh}); bad = []
        for m in ('normal', 'fusion'):
            page.evaluate('m => __g.newGame(m)', m); page.wait_for_timeout(200); bad += [m + ': ' + x for x in page.evaluate(TFIT)]
        page.evaluate("__g.state = 'menu'; __g.showMenu()"); page.wait_for_timeout(80)
        if page.evaluate("(() => { const e = document.querySelector('.tetris .ax-panel'); return e.scrollHeight > e.clientHeight + 1; })()"): bad.append('menú desplazable')
        check(not bad, f'tetris {vw}×{vh}: todo a la vista y sin desplazar {bad}')
    # Tamaños intermedios (ventanas casi cuadradas, estrechas, enormes…): nada se aplasta, se corta ni se pisa
    TSWEEP = '''()=>{const W=innerWidth,H=innerHeight,bad=[],R=e=>e.getBoundingClientRect(),V=e=>{const r=R(e);return r.width>0&&r.height>0};const q=[...document.querySelectorAll('.tt-top>*,.tt-touch button,.ax-card,.tt-pause,.tt-left .pill,.game-settings-btn,.gh-tile,#tt-stage')].filter(V);
for(const e of q){const r=R(e),n=(e.className||e.id).split(' ').slice(0,3).join('.');if(r.left<-1||r.top<-1||r.right>W+1||r.bottom>H+1)bad.push('fuera '+n);if(!e.id.includes('stage')&&(e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2))bad.push('corta '+n+(e.scrollWidth-e.clientWidth)+','+(e.scrollHeight-e.clientHeight))}
for(let i=0;i<q.length;i++)for(let j=i+1;j<q.length;j++){const a=R(q[i]),b=R(q[j]);if(q[i].contains(q[j])||q[j].contains(q[i]))continue;if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)bad.push('pisa '+q[i].className+'|'+q[j].className)}
for(const e of document.querySelectorAll('.tt-count>div'))if(V(e)&&R(e).height<15)bad.push('piezas apretadas');const t=document.querySelector('.tt-left .game-title');if(V(t)&&t.scrollWidth>t.clientWidth+1)bad.push('título');for(const b of document.querySelectorAll('.tt-left .pill-value,.ax-row b')){if(!V(b))continue;const c=R(b.closest('.pill,.ax-card'));if(R(b).right>c.right)bad.push('valor')}
const s=R(document.querySelector('#tt-stage'));if(Math.abs(s.height/s.width-2)>.03)bad.push('ratio');return [...new Set(bad)]}'''
    bad = []
    for vw, vh in ((1360, 1330), (1190, 812), (1190, 1160), (1200, 700), (1280, 1024), (1440, 1200), (1920, 1080), (1200, 1500), (1180, 1100), (1100, 700), (1024, 600), (900, 880), (800, 600), (700, 700), (620, 900), (600, 600), (480, 800)):
        page.set_viewport_size({'width': vw, 'height': vh}); page.wait_for_timeout(250)
        for m in ('normal', 'fusion'):
            page.evaluate("m => { __g.newGame(m); __g.score = 1234567; __g.updatePills(); document.querySelector('#tt-best').textContent = '1.234.567'; }", m); page.wait_for_timeout(100)
            bad += [f'{vw}×{vh} {m}: {x}' for x in page.evaluate(TSWEEP)]
    check(not bad, f'tetris: 17 tamaños intermedios sin nada aplastado, cortado ni pisado {bad[:6]}')
    page.set_viewport_size({'width': 390, 'height': 844}); page.evaluate("__g.newGame('normal')"); page.wait_for_timeout(200)
    page.click('.tt-top [data-tt=nav]'); page.wait_for_timeout(500)
    check(page.evaluate("__g.state") == 'paused' and page.evaluate("(() => { const e = document.elementFromPoint(60, 200); return !!(e && e.closest('.sidebar')); })()"), 'tetris: ☰ pausa y abre la navegación')
    page.mouse.click(380, 500); page.wait_for_timeout(500); page.click('[data-do=resume]')
    page.tap('.tt-hold-card'); check(page.evaluate('!!__g.hold'), 'tetris: tocar la reserva guarda la pieza')
    r0 = page.evaluate('__g.piece.rot'); page.locator('#tt-touch [data-act=ccw]').tap(); page.wait_for_timeout(60)
    check(page.evaluate('__g.piece.rot') == (r0 + 3) % 4 or page.evaluate("__g.piece.type") == 'O', 'tetris: ⟲ gira al revés')
    st = page.locator('#tt-stage').bounding_box()
    x0 = page.evaluate('__g.piece.x')
    page.evaluate("""([x, y, w]) => { const el = document.querySelector('#tt-stage'); const ev = (t, cx) => el.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', clientX: cx, clientY: y, bubbles: true }));
        ev('pointerdown', x); ev('pointermove', x + w / 10 * 2.2); ev('pointerup', x + w / 10 * 2.2); }""", [st['x'] + st['width'] / 2, st['y'] + 100, st['width']])
    check(page.evaluate('__g.piece.x') == x0 + 2, 'tetris: arrastrar mueve la pieza una columna por casilla')
    r1 = page.evaluate('__g.piece.rot')
    page.touchscreen.tap(st['x'] + st['width'] * 0.8, st['y'] + 200); page.wait_for_timeout(60)
    check(page.evaluate('__g.piece.rot') != r1 or page.evaluate("__g.piece.type") == 'O', 'tetris: un toque gira la pieza')

    # ── Pac-Man / Snake ──
    open_game(page, 'pacman')
    page.click('[data-mode=classic]')
    check(page.locator('#pm-powers-card').is_hidden(), 'pac-man clásico: sin ranuras de poder')
    page.click('[data-do=start]'); page.wait_for_timeout(200)
    check(not page.locator('#pm-touch .ax-pad').is_visible(), 'pac-man: por defecto solo deslizar (sin cruceta)')
    page.evaluate("Nexus.services.settings.set('pacman.dpad', true)"); page.wait_for_timeout(60)
    check(page.locator('#pm-touch .ax-pad').is_visible(), 'pac-man: el ajuste muestra la cruceta sobre el tablero')
    page.evaluate("Nexus.services.settings.set('pacman.dpad', false)")

    # ── Pasapalabra ──
    open_game(page, 'pasapalabra')
    check(page.locator('[data-mode=daily] .pp-cal').inner_text() == str(page.evaluate('new Date().getDate()')), 'pasapalabra: icono del diario con el día de hoy')
    page.click('button:has-text("Empezar")'); page.wait_for_timeout(200)
    ring = page.locator('.pp-ring').bounding_box()
    check(ring['height'] < 360, f'pasapalabra: rosco más pequeño en móvil ({ring["height"]:.0f}px)')
    play = page.locator('.pp-play').bounding_box()
    check(play['y'] < 844, 'pasapalabra: la definición queda a la vista')
    page.screenshot(path=str(SHOTS / 'mobile_pasapalabra.png'))

    # ── Hundir la flota ──
    open_game(page, 'battleship')
    page.click('[data-do=go-cpu]'); page.click('[data-do=start]'); page.click('[data-dock=random]'); page.click('[data-dock=ready]'); page.wait_for_timeout(300)
    check(page.locator('#bs-minimap').is_visible() and page.locator('#bs-minimap i.s').count() == 17, 'flota: mini-mapa con tu flota junto al tablero enemigo')
    page.evaluate('__g.playerFire(0)'); page.wait_for_timeout(2600)
    check(page.locator('#bs-minimap i.last').count() == 1, 'flota: el mini-mapa marca el último disparo rival')

    # ── 2048, Sudoku, Conexiones ──
    open_game(page, 'g2048'); page.click('[data-do=new]'); page.wait_for_timeout(200)
    ub = page.locator('#g2-undo').bounding_box(); gb = page.locator('#g2-board').bounding_box()
    check(ub['y'] > gb['y'] + gb['height'], '2048: Deshacer bajo el tablero')
    open_game(page, 'sudoku'); page.click('[data-do=new]'); page.wait_for_timeout(300)
    ys = page.evaluate("[...document.querySelectorAll('.sd-tools .btn')].map(b => Math.round(b.getBoundingClientRect().top))")
    check(len(set(ys)) == 1, 'sudoku: herramientas en una sola fila')
    open_game(page, 'connections'); page.click('[data-do=new]'); page.wait_for_timeout(300)
    check(page.evaluate("[...document.querySelectorAll('.cx-tile')].every(t => t.scrollWidth <= t.clientWidth + 1)"), 'conexiones: ninguna palabra se sale de su casilla')
    page.screenshot(path=str(SHOTS / 'mobile_connections.png'))

    b.close()
check(not errs, 'sin errores de JS: ' + '; '.join(errs[:3]))
print('\nRESULT:', 'OK' if not bad else f'{len(bad)} FAIL(S)')
sys.exit(1 if bad else 0)
