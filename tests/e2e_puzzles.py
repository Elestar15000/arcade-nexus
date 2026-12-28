"""Sudoku, 2048, Sopa de letras, Acróstico y Conexiones: partidas jugadas con la interfaz, retos diarios, continuar y móvil.
python3 tests/e2e_puzzles.py"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, until
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path('/tmp/shots'); SHOTS.mkdir(exist_ok=True)
URL = f'file://{ROOT}/index.html'
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m, flush=True); (not c) and bad.append(m)
HOOK = """() => { for (const id of ['sudoku','g2048','wordsearch','crossword','connections']) { const g = Nexus.games.registry.get(id); if (g.__h) continue; const m = g.mount; g.__h = 1; g.mount = (r) => (window.__g = m(r)); } }"""

def open_game(page, gid, mode):
    page.goto(URL + '#/home'); page.wait_for_timeout(100)
    page.goto(URL + f'#/game/{gid}'); page.wait_for_timeout(350)
    page.click(f'.pz-overlay [data-mode="{mode}"]'); page.click('.pz-overlay [data-do=new]'); page.wait_for_timeout(250)

def win_modal(page, m):
    page.wait_for_selector('.modal-result', timeout=6000)
    check(True, m)
    page.evaluate("Nexus.ui.modal.closeAll && Nexus.ui.modal.closeAll()"); page.wait_for_timeout(150)

def press_letter(page, ch):
    """Una letra del teclado. Playwright no tiene la tecla «ñ» (teclado de EE. UU.): se manda el evento keydown tal cual."""
    if ch in ('Ñ', 'ñ'): page.evaluate("document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ñ', bubbles: true, cancelable: true }))")
    else: page.keyboard.press(ch)

# Casillas del sudoku: mismo ancho y alto todas; tamaño de los números; ¿cabe todo en la pantalla sin desplazar?
CELLS = """() => { const c = [...document.querySelectorAll('.sd-cell')].map(e => e.getBoundingClientRect()), s = c[0].width, b = document.querySelector('.pz-body');
    const inside = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; };
    return { ok: c.every(r => Math.abs(r.width - s) < .1 && Math.abs(r.height - s) < .1), side: s * 9, font: parseFloat(getComputedStyle(document.querySelector('.sd-cell b')).fontSize),
        fits: b.scrollHeight <= b.clientHeight + 1 && ['.sd-top', '.sd-wrap', '.sd-pad', '.sd-tools'].every(inside) && !!document.elementFromPoint(20, 20).closest('.pz-sudoku') }; }"""

with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []
    ctx = b.new_context(viewport={'width': 1366, 'height': 900})
    page = ctx.new_page()
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text and errs.append(m.text))
    page.goto(URL); register(page, 'Puzlero', 'secreta1'); page.evaluate(HOOK)
    page.goto(URL + '#/library'); page.wait_for_timeout(300)
    for g in ('sudoku', 'g2048', 'wordsearch', 'crossword', 'connections'):
        check(page.locator(f'a.game-card[href="#/game/{g}"]').count() == 1, f'{g} en la biblioteca')

    # ═════ SUDOKU ═════
    open_game(page, 'sudoku', 'medio')
    check(page.locator('.sd-cell').count() == 81, 'sudoku: 81 casillas')
    givens = page.evaluate('__g.puzzle.filter(Boolean).length')
    check(31 <= givens <= 33, f'sudoku medio: {givens} números de partida')
    empty = page.evaluate('__g.puzzle.findIndex(v => !v)')
    sol = page.evaluate(f'__g.solution[{empty}]')
    wrong = 1 if sol != 1 else 2
    page.click(f'.sd-cell[data-i="{empty}"]'); page.click(f'#sd-pad [data-n="{wrong}"]'); page.wait_for_timeout(80)
    check(page.evaluate('__g.errors') == 1 and page.locator('.sd-cell.bad').count() == 1, 'sudoku: número incorrecto cuenta como error')
    page.click('[data-t="undo"]')
    page.click('[data-t="notes"]'); page.click('#sd-pad [data-n="5"]'); page.click('#sd-pad [data-n="7"]'); page.wait_for_timeout(60)
    check(page.locator(f'.sd-cell[data-i="{empty}"] .sd-notes').count() == 1, 'sudoku: notas')
    page.click('[data-t="notes"]')
    page.keyboard.press(str(sol)); page.wait_for_timeout(60)
    check(page.evaluate(f'__g.board[{empty}]') == sol, 'sudoku: número correcto con el teclado')
    page.screenshot(path=str(SHOTS / 'sudoku.png'))
    pad = page.evaluate("(() => { const r = document.querySelector('.sd-pad button').getBoundingClientRect(); return [r.width, r.height]; })()"); check(page.inner_text('#sd-pad').split() == list('123456789'), 'sudoku: las teclas sólo llevan su número'); check(44 <= min(pad) and max(pad) <= 72, f'sudoku: teclado compacto ({pad[0]:.0f}×{pad[1]:.0f})')
    r = page.evaluate(CELLS); check(r['ok'] and r['font'] >= 42, f"sudoku: las 81 casillas son iguales y cuadradas (con número, notas o vacías), con números grandes ({r['font']:.0f}px)")
    page.click('[data-t="hint"]'); page.wait_for_timeout(60)
    check(page.evaluate('__g.hints') == 1, 'sudoku: pista')
    page.evaluate("(() => { const g = __g; const last = g.board.findIndex((v, i) => v !== g.solution[i]); for (let i = 0; i < 81; i++) if (i !== last) g.board[i] = g.solution[i]; g.sel = last; g.render(); window.__last = last; })()")
    last = page.evaluate('__last'); page.click(f'.sd-cell[data-i="{last}"]'); page.click(f'#sd-pad [data-n="{page.evaluate(f"__g.solution[{last}]")}"]')
    win_modal(page, 'sudoku: resolver muestra la victoria')
    # Continuar tras recargar
    open_game(page, 'sudoku', 'facil')
    page.evaluate("(() => { const i = __g.puzzle.findIndex(v => !v); __g.sel = i; __g.input(__g.solution[i]); window.__i = i; })()")
    i = page.evaluate('__i'); page.wait_for_timeout(100)
    page.goto(URL + '#/home'); page.reload(); page.evaluate(HOOK); page.goto(URL + '#/game/sudoku'); page.wait_for_timeout(400)
    check(page.locator('.pz-overlay [data-do=resume]').count() == 1, 'sudoku: se ofrece continuar la partida')
    page.click('.pz-overlay [data-do=resume]'); page.wait_for_timeout(150)
    check(page.evaluate(f'__g.board[{i}] === __g.solution[{i}]'), 'sudoku: continuar conserva lo jugado')

    # ═════ 2048 ═════
    open_game(page, 'g2048', 'clasico')
    check(page.locator('.g2-tile').count() == 2, '2048: empieza con 2 fichas')
    for k in ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'] * 3: page.keyboard.press(k); page.wait_for_timeout(40)
    check(page.evaluate('__g.moves') >= 4 and page.locator('.g2-tile').count() >= 3, '2048: las flechas mueven y salen fichas nuevas')
    page.evaluate("(() => { const g = __g; g.tiles = [{id: 900, v: 1024, r: 0, c: 0}, {id: 901, v: 1024, r: 0, c: 1}]; g.buildBg(); g.render(); })()")
    page.keyboard.press('ArrowLeft'); page.wait_for_timeout(250)
    check(page.evaluate('__g.reached') and page.evaluate('__g.score') >= 2048, '2048: fusionar 1024 + 1024 llega a 2048')
    page.screenshot(path=str(SHOTS / 'g2048.png'))
    u = page.evaluate('__g.undos'); page.click('#g2-undo'); page.wait_for_timeout(80)
    check(page.evaluate('__g.undos') == u - 1, '2048: deshacer')
    page.evaluate("(() => { const g = __g; g.tiles = []; let id = 1000; const v = [[2,4,2,4],[4,2,4,2],[2,4,2,4],[4,2,4,8]]; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) g.tiles.push({id: id++, v: v[r][c], r, c}); g.tiles[15].v = 4; g.tiles[14].v = 8; g.buildBg(); g.render(); })()")
    page.keyboard.press('ArrowRight'); page.wait_for_timeout(200)
    page.keyboard.press('ArrowLeft'); page.wait_for_timeout(200)
    st = page.evaluate('__g.state')
    check(st in ('over', 'playing'), '2048: tablero casi lleno no rompe nada')
    page.evaluate("Nexus.ui.modal.closeAll && Nexus.ui.modal.closeAll()")
    # Diario: misma secuencia para todos
    open_game(page, 'g2048', 'diario')
    d1 = page.evaluate('JSON.stringify(__g.tiles.map(t => [t.v, t.r, t.c]))')
    page2 = ctx.new_page(); page2.goto(URL); page2.evaluate(HOOK); open_game(page2, 'g2048', 'diario')
    check(page2.evaluate('JSON.stringify(__g.tiles.map(t => [t.v, t.r, t.c]))') == d1, '2048 diario: mismas fichas iniciales')
    page2.close()

    # ═════ SOPA DE LETRAS ═════
    open_game(page, 'wordsearch', 'facil')
    n = page.evaluate('__g.words.length')
    check(n == 8 and page.locator('.ws-cell').count() == 100, 'sopa fácil: 10×10 con 8 palabras')
    def cell_center(r, c):
        bb = page.locator(f'.ws-cell[data-r="{r}"][data-c="{c}"]').bounding_box(); return bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2
    w0 = page.evaluate('__g.words[0]')
    x1, y1 = cell_center(w0['r'], w0['c']); x2, y2 = cell_center(w0['r'] + w0['dr'] * (len(w0['w']) - 1), w0['c'] + w0['dc'] * (len(w0['w']) - 1))
    page.mouse.move(x1, y1); page.mouse.down()
    for k in range(1, 9): page.mouse.move(x1 + (x2 - x1) * k / 8, y1 + (y2 - y1) * k / 8)
    page.mouse.up(); page.wait_for_timeout(100)
    check(page.evaluate('__g.found.length') == 1 and page.locator('.ws-found').count() == 1, 'sopa: arrastrar marca la palabra')
    w1 = page.evaluate('__g.words[1]')
    page.click(f'.ws-cell[data-r="{w1["r"]}"][data-c="{w1["c"]}"]'); page.wait_for_timeout(60)
    page.click(f'.ws-cell[data-r="{w1["r"] + w1["dr"] * (len(w1["w"]) - 1)}"][data-c="{w1["c"] + w1["dc"] * (len(w1["w"]) - 1)}"]'); page.wait_for_timeout(100)
    check(page.evaluate('__g.found.length') == 2, 'sopa: tocar la primera y la última letra también vale')
    page.screenshot(path=str(SHOTS / 'wordsearch.png'))
    page.evaluate("(() => { const g = __g; g.words.slice(0, -1).forEach(w => { if (!g.found.includes(w.w)) g.found.push(w.w); }); g.render(); })()")
    wl = page.evaluate('__g.words[__g.words.length - 1]')
    x1, y1 = cell_center(wl['r'], wl['c']); x2, y2 = cell_center(wl['r'] + wl['dr'] * (len(wl['w']) - 1), wl['c'] + wl['dc'] * (len(wl['w']) - 1))
    page.mouse.move(x2, y2); page.mouse.down()
    for k in range(1, 9): page.mouse.move(x2 + (x1 - x2) * k / 8, y2 + (y1 - y2) * k / 8)
    page.mouse.up()
    win_modal(page, 'sopa: seleccionar al revés también vale y se completa la sopa')

    # ═════ ACRÓSTICO ═════
    open_game(page, 'crossword', 'medio')
    check(page.locator('.acr-row').count() == 20 and page.evaluate("(() => { const x = [...document.querySelectorAll('.acr-c.g')].map(e => Math.round(e.getBoundingClientRect().left)); return x.length === 20 && new Set(x).size === 1; })()"), 'acróstico: 20 líneas cruzadas por una sola columna recta')
    check(page.evaluate("[...document.querySelectorAll('.acr-rclue span')].every(e => e.textContent.length > 3 && e.offsetHeight)"), 'acróstico: en ordenador, cada línea con su definición al lado')
    write = lambda w: [press_letter(page, ch) for ch in w]
    row = lambda i: page.evaluate(f"[...__g.p.rows[{i}].w].filter((_, k) => !__g.locked('{i},' + (__g.p.rows[{i}].o + k))).join('')")     # lo que falta por escribir
    write(row(0)); page.wait_for_timeout(60)
    check(page.evaluate('[__g.done(0), __g.line]') == [True, 1] and page.locator('.acr-row.ok').count() == 1, 'acróstico: al acabar una línea bien se marca sola y pasa a la siguiente')
    gifts = page.evaluate('__g.gifts'); check(2 <= len(gifts) <= 3 and page.evaluate('__g.gifts.every(k => __g.fill[k] === Nexus.games.crosswordLogic.answer(__g.p, k) && !k.startsWith("0,"))') and page.locator('.acr-fly').count() == len(gifts), 'acróstico: la palabra acertada reparte letras correctas, que vuelan a otras líneas')
    page.wait_for_timeout(1500); check(page.locator('.acr-fly, .acr-c.wait').count() == 0 and page.locator('.acr-c.fix').count() == len(gifts), 'acróstico: las letras regaladas aterrizan y quedan fijas')
    gr = int(gifts[0].split(',')[0]); page.click(f'.acr-c[data-k="{gifts[0]}"]'); first = page.evaluate('__g.fill[__g.gifts[0]]'); check(page.evaluate('__g.cur !== __g.gifts[0]'), 'acróstico: una letra regalada no se puede elegir')
    write('Q'); [page.keyboard.press('Backspace') for _ in range(3)]; check(page.evaluate('__g.fill[__g.gifts[0]]') == first, 'acróstico: ni escribir ni borrar cambia una letra regalada')
    page.click('.acr-c[data-k="0,4"]'); page.keyboard.press('q'); page.keyboard.press('Backspace')
    check(page.evaluate('__g.done(0)'), 'acróstico: una línea correcta ya no se puede editar')
    page.click('.acr-row[data-i="1"] .acr-rclue'); n1 = len(row(1)); write('Q' * n1); page.wait_for_timeout(60)
    check(page.evaluate('[__g.bad, __g.misses, __g.line]') == [[1], 1, 1] and page.locator('.acr-c.bad').count() == n1, 'acróstico: una respuesta mala se marca en rojo y cuenta un fallo')
    write(row(1)); page.wait_for_timeout(60); check(page.evaluate('[__g.done(1), __g.misses, __g.bad.length]') == [True, 1, 0], 'acróstico: se corrige escribiendo encima')
    left = len(row(2)); page.click('.acr-tools [data-t="letter"]'); page.wait_for_timeout(40); check(page.evaluate('__g.reveals') == 1, 'acróstico: ayuda de una letra')
    page.click('.acr-tools [data-t="word"]'); page.wait_for_timeout(40); check(page.evaluate('__g.done(2)') and page.evaluate('__g.reveals') == left, 'acróstico: ayuda de la línea entera')
    page.screenshot(path=str(SHOTS / 'crossword.png'))
    before = page.evaluate('JSON.stringify([__g.p, __g.fill, __g.gifts, __g.misses, __g.reveals])'); page.goto(URL + '#/home'); page.goto(URL + '#/game/crossword'); page.wait_for_timeout(400); page.click('.pz-overlay [data-do=resume]'); page.wait_for_timeout(200)
    check(page.evaluate('JSON.stringify([__g.p, __g.fill, __g.gifts, __g.misses, __g.reveals])') == before, 'acróstico: la partida a medias continúa igual')
    page.click('.acr-tools [data-t="phrase"]'); write(page.evaluate("[...__g.p.phrase.key].filter((_, i) => !__g.fill[i + ',4']).join('')")); page.wait_for_timeout(60)
    check(page.evaluate("__g.done('V') && __g.early") == 17 and page.locator('.acr-banner').is_visible(), 'acróstico: la frase se puede adivinar en vertical antes de tiempo')
    for i in range(3, 20):
        page.evaluate(f'__g.select({i})'); write(page.evaluate(f"[...__g.p.rows[{i}].w].filter((_, k) => !__g.fill['{i},' + (__g.p.rows[{i}].o + k)]).join('')"))
    win_modal(page, 'acróstico: con las 20 líneas resueltas se gana')
    open_game(page, 'crossword', 'facil'); check(page.evaluate('__g.p.given.length') == 20 and page.locator('.acr-c.fix').count() == 20, 'acróstico fácil: una letra puesta por línea')
    open_game(page, 'crossword', 'dificil'); check('faltan 10' in page.inner_text('.acr-side-phrase .acr-theme'), 'acróstico difícil: el tema no se ve hasta la mitad')

    # ═════ CONEXIONES ═════
    open_game(page, 'connections', 'medio'); page.wait_for_timeout(700)
    check(page.locator('.cx-card').count() == 49 and page.locator('.cx-slot:not(.shut)').count() == 3 and page.evaluate("__g.st.cols.length") == 4, 'conexiones: 49 cartas, 4 montones y 3 huecos')
    at = lambda q, dy=.5: (lambda r: (r['x'] + r['width'] / 2, r['y'] + r['height'] * dy))(page.locator(q).bounding_box())
    top = lambda i: f".cx-card[data-id=\"{page.evaluate(f'__g.st.cols[{i}].up.slice(-1)[0]')}\"]"
    # Arrastrar a un hueco vacío abre la colección y destapa la carta de debajo
    c0 = top(0); x, y = at(c0); sx, sy = at('.cx-slot[data-i="0"]'); page.mouse.move(x, y); page.mouse.down(); page.mouse.move((x + sx) / 2, (y + sy) / 2, steps=4); page.mouse.move(sx, sy, steps=4); page.mouse.up(); page.wait_for_timeout(450)
    check(page.evaluate("__g.st.slots[0] && __g.st.slots[0].ids.length") == 1 and page.evaluate("__g.st.cols[0].up.length") == 1, 'conexiones: arrastrar una carta a un hueco abre la colección y destapa la siguiente')
    # Tocar carta y destino equivocado: fallo; repetir la misma unión no vuelve a penalizar
    bad_col = page.evaluate("(() => { const s = __g.st, g = s.slots[0].g; return s.cols.findIndex(c => c.up.length && s.cards[c.up[0]].g !== g); })()")
    for k in range(2):
        page.mouse.click(*at(top(bad_col))); page.wait_for_timeout(80); page.mouse.click(*at('.cx-slot[data-i="0"]')); page.wait_for_timeout(600)
        check(page.evaluate('__g.misses') == 1, 'conexiones: una carta donde no es cuesta un fallo' if not k else 'conexiones: repetir la misma unión no penaliza')
    n = page.evaluate('__g.st.deck.length'); page.mouse.click(*at('.cx-deck')); page.wait_for_timeout(350)
    check(page.evaluate('[__g.st.deck.length, __g.st.waste.length]') == [n - 1, 1], 'conexiones: tocar el mazo roba una carta')
    page.click('[data-c=undo]'); page.wait_for_timeout(200)
    check(page.evaluate('__g.st.slots[0]') is None and page.evaluate('__g.misses') == 1, 'conexiones: deshacer devuelve la carta, pero no el fallo')
    page.click('[data-c=hint]'); page.wait_for_timeout(100); check(page.locator('.tip').count() >= 1 and page.evaluate('__g.hinted') == 1, 'conexiones: la pista señala una jugada')
    # Continuar tras salir
    before = page.evaluate('JSON.stringify([__g.st.cols, __g.misses])'); page.goto(URL + '#/home'); page.goto(URL + '#/game/connections'); page.wait_for_timeout(400); page.click('.pz-overlay [data-do=resume]'); page.wait_for_timeout(300)
    check(page.evaluate('JSON.stringify([__g.st.cols, __g.misses])') == before, 'conexiones: la partida a medias continúa igual')
    page.screenshot(path=str(SHOTS / 'connections.png'))
    PLAY = "() => { const X = Nexus.games.connectionsLogic, g = __g; let n = 0; while (!X.won(g.st) && n++ < 1500) { const h = X.hint(g.st); if (!h) return false; if (h.deck !== undefined) X.draw(g.st); else g.attempt(h.from, h.to); } return g.state; }"
    check(page.evaluate(PLAY) == 'over', 'conexiones: con las 7 colecciones descartadas se gana'); win_modal(page, 'conexiones: ventana de victoria')
    open_game(page, 'connections', 'dificil'); page.wait_for_timeout(200)
    page.evaluate("""() => { const g = __g, X = Nexus.games.connectionsLogic, T = [{ t: 'waste' }, 0, 1, 2, 3].map((x) => (x.t ? x : { t: 'col', i: x })); let n = 0;
        while (g.state === 'playing' && n++ < 200) { for (const a of T) for (const b of T) if (g.state === 'playing' && b.t === 'col' && X.check(g.st, a, b) === 'miss') g.attempt(a, b); X.draw(g.st); } }""")
    page.wait_for_selector('.modal-result', timeout=6000)
    check('SIN FALLOS' in page.inner_text('.modal-result').upper() and page.evaluate('__g.misses') == 4 and page.locator('.cx-sum span').count() == 7, 'conexiones difícil: 4 fallos, se acaba y se descubren los temas')
    page.evaluate("Nexus.ui.modal.closeAll && Nexus.ui.modal.closeAll()")
    # Sin espacio: con los huecos llenos y nada que encaje se ofrece deshacer
    open_game(page, 'connections', 'medio'); page.wait_for_timeout(200)
    page.evaluate("""() => { const g = __g, s = g.st, of = (k) => s.cards.map((c, i) => i).filter(i => s.cards[i].g === k), G = [0, 1, 2, 3, 4, 5, 6].map(of);
        s.deck = []; s.waste = []; s.slots = [0, 1, 2].map(k => ({ g: k, ids: [G[k][0]] })); g.color = { 0: 0, 1: 1, 2: 2 }; s.cols = [3, 4, 5, 6].map((k, i) => ({ up: k === 6 ? G[6].slice() : G[k].slice(0, 1), down: i < 3 ? G[i].slice(1).concat(G[k].slice(1)) : [] }));
        g.past = [JSON.stringify({ cols: s.cols, deck: [], waste: [], slots: s.slots, done: [], color: g.color })]; g.render(); g.checkStuck(); }""")
    check(page.locator('.cx-stuck').is_visible() and page.locator('[data-do=back]').is_visible(), 'conexiones: sin espacio, avisa y ofrece deshacer')
    page.click('[data-do=end]'); page.wait_for_selector('.modal-result', timeout=6000); check('SIN ESPACIO' in page.inner_text('.modal-result').upper(), 'conexiones: terminar sin espacio pierde la partida')
    page.evaluate("Nexus.ui.modal.closeAll && Nexus.ui.modal.closeAll()")

    # ═════ Diarios iguales ═════
    for gid, expr in [('sudoku', '__g.puzzle.join("")'), ('wordsearch', '__g.grid.flat().join("")'), ('crossword', 'JSON.stringify(__g.p)'), ('connections', 'JSON.stringify([__g.st.cards, __g.st.cols])')]:
        open_game(page, gid, 'diario'); a = page.evaluate(expr)
        p2 = ctx.new_page(); p2.goto(URL); p2.evaluate(HOOK); open_game(p2, gid, 'diario')
        check(p2.evaluate(expr) == a, f'{gid}: el reto diario es el mismo en otra pestaña'); p2.close()

    # ═════ Móvil ═════
    m = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    mp = m.new_page(); mp.on('pageerror', lambda e: errs.append('móvil: ' + str(e)))
    mp.goto(URL); register(mp, 'Movil', 'secreta1'); mp.evaluate(HOOK)
    for gid, mode in [('sudoku', 'facil'), ('g2048', 'clasico'), ('wordsearch', 'medio'), ('crossword', 'medio'), ('connections', 'facil')]:
        mp.goto(URL + '#/home'); mp.goto(URL + f'#/game/{gid}'); mp.wait_for_timeout(350)
        mp.tap(f'.pz-overlay [data-mode="{mode}"]'); mp.tap('.pz-overlay [data-do=new]'); mp.wait_for_timeout(300)
        mp.screenshot(path=str(SHOTS / f'{gid}_mobile.png'))
        check(mp.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'{gid} móvil: sin scroll horizontal')
        if gid != 'sudoku': continue
        for w, h, side, font in ((1024, 768, 640, 48), (1024, 1366, 960, 70), (390, 844, 360, 27), (360, 640, 330, 25), (412, 915, 380, 28), (320, 568, 265, 20), (768, 1024, 700, 50), (844, 390, 350, 26)):
            mp.set_viewport_size({'width': w, 'height': h}); mp.wait_for_timeout(200); r = mp.evaluate(CELLS)
            check(r['ok'] and r['fits'] and r['side'] >= side and r['font'] >= font, f"sudoku {w}×{h}: a pantalla completa sin desplazar, casillas iguales (tablero {r['side']:.0f}px, números {r['font']:.0f}px)")
            mp.screenshot(path=str(SHOTS / f'sudoku_{w}.png'))
        mp.set_viewport_size({'width': 390, 'height': 844}); mp.wait_for_timeout(200)
        NB = "(() => { const s = getComputedStyle(document.querySelector('[data-t=notes]')); return s.backgroundImage + s.color + getComputedStyle(document.querySelector('[data-t=notes]'), '::after').content; })()"
        off = mp.evaluate(NB); mp.tap('[data-t=notes]'); mp.wait_for_timeout(350); on = mp.evaluate(NB); mp.screenshot(path=str(SHOTS / 'sudoku_notes.png')); mp.tap('[data-t=notes]')
        # Vuelve al color de apagado con una transición: en máquinas lentas tarda más de lo que dura
        for _ in range(30):
            if mp.evaluate(NB) == off: break
            mp.wait_for_timeout(100)
        check('NO' in off and 'SÍ' in on and off.split('rgb')[0] != on.split('rgb')[0] and mp.evaluate(NB) == off, 'sudoku: el botón de notas se ve distinto encendido y apagado')
        mp.tap('[data-top=pause]'); check(mp.evaluate("__g.state") == 'paused', 'sudoku móvil: pausa desde la barra'); mp.tap('[data-do=unpause]')
        mp.tap('[data-top=settings]'); mp.wait_for_timeout(250); check(mp.locator('.modal-overlay.active').count() == 1, 'sudoku móvil: ajustes desde la barra'); mp.evaluate('Nexus.ui.modal.closeAll()'); mp.wait_for_timeout(250)
        for w, h in ((390, 844), (844, 390), (1024, 768)):
            mp.set_viewport_size({'width': w, 'height': h}); mp.wait_for_timeout(250); mp.tap('[data-top=nav]')
            check(until(mp, "(() => { const s = document.querySelector('#sidebar'), r = s.getBoundingClientRect(), l = document.querySelector('#sidebar .nav-item .nav-label').getBoundingClientRect(); return r.left === 0 && r.width > 240 && l.width > 30 && s.contains(document.elementFromPoint(l.left + 5, l.top + 5)); })()") and mp.evaluate('__g.state') == 'paused', f'sudoku {w}×{h}: ☰ abre la navegación de la web encima del juego, que queda en pausa')
            if w == 390: mp.screenshot(path=str(SHOTS / 'sudoku_nav.png'))
            mp.mouse.click(w - 8, h // 2); mp.wait_for_timeout(300)
            check(not mp.locator('#sidebar').is_visible() and mp.evaluate("document.querySelector('.pz-overlay').contains(document.elementFromPoint(innerWidth / 2, innerHeight / 2))"), f'sudoku {w}×{h}: al cerrarla se vuelve al juego')
            mp.tap('[data-do=unpause]')
        mp.set_viewport_size({'width': 390, 'height': 844}); mp.tap('[data-top=pause]'); mp.tap('[data-do=menu]')
        for w, h in ((390, 844), (360, 640), (844, 390)):
            mp.set_viewport_size({'width': w, 'height': h}); mp.wait_for_timeout(200); mp.screenshot(path=str(SHOTS / f'sudoku_menu_{w}.png'))
            check(mp.evaluate("(() => { const p = document.querySelector('.pz-menu'), r = p.getBoundingClientRect(); return p.scrollHeight <= p.clientHeight + 1 && r.top >= 0 && r.bottom <= innerHeight; })()") and mp.locator('.sd-exit').is_visible(), f'sudoku {w}×{h}: el menú (con partida a medias) cabe entero')
        mp.set_viewport_size({'width': 390, 'height': 844})
    mp.goto(URL + '#/home'); mp.goto(URL + '#/game/g2048'); mp.wait_for_timeout(300)
    mp.tap('.pz-overlay [data-do=new]'); mp.wait_for_timeout(200)
    bb = mp.locator('#g2-board').bounding_box()
    mv0 = mp.evaluate('__g.moves')
    for dx in (-120, 120, -120, 120):
        cx, cy = bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2
        mp.evaluate(f"""(() => {{ const el = document.querySelector('#g2-board'); const t = (x, y) => new Touch({{identifier: 1, target: el, clientX: x, clientY: y}});
            el.dispatchEvent(new TouchEvent('touchstart', {{touches: [t({cx}, {cy})], bubbles: true}}));
            el.dispatchEvent(new TouchEvent('touchmove', {{touches: [t({cx + dx}, {cy})], bubbles: true, cancelable: true}}));
            el.dispatchEvent(new TouchEvent('touchend', {{touches: [], bubbles: true}})); }})()""")
        mp.wait_for_timeout(120)
    check(mp.evaluate('__g.moves') > mv0, '2048 móvil: deslizar mueve las fichas')
    check(not errs, 'sin errores de JavaScript' + (': ' + ' | '.join(errs[:5]) if errs else ''))
    b.close()

print('\nRESULT:', 'OK' if not bad else f'{len(bad)} FAIL(S)')
sys.exit(1 if bad else 0)
