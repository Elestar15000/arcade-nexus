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
        page.set_viewport_size({'width': vw, 'height': vh}); malos = []
        for d in ('easy', 'medium', 'hard', 'nightmare'):
            page.evaluate('d => __g.newGame(d)', d); page.wait_for_timeout(120); malos += [d + ': ' + x for x in page.evaluate(FIT)]
        check(not malos, f'buscaminas {vw}×{vh}: los 4 tableros enteros y sin desplazar {malos}')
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
        page.set_viewport_size({'width': vw, 'height': vh}); malos = []
        for m in ('normal', 'fusion'):
            page.evaluate('m => __g.newGame(m)', m); page.wait_for_timeout(200); malos += [m + ': ' + x for x in page.evaluate(TFIT)]
        page.evaluate("__g.state = 'menu'; __g.showMenu()"); page.wait_for_timeout(80)
        if page.evaluate("(() => { const e = document.querySelector('.tetris .ax-panel'); return e.scrollHeight > e.clientHeight + 1; })()"): malos.append('menú desplazable')
        check(not malos, f'tetris {vw}×{vh}: todo a la vista y sin desplazar {malos}')
    # Tamaños intermedios (ventanas casi cuadradas, estrechas, enormes…): nada se aplasta, se corta ni se pisa
    TSWEEP = '''()=>{const W=innerWidth,H=innerHeight,bad=[],R=e=>e.getBoundingClientRect(),V=e=>{const r=R(e);return r.width>0&&r.height>0};const q=[...document.querySelectorAll('.tt-top>*,.tt-touch button,.ax-card,.tt-pause,.tt-left .pill,#tt-stage')].filter(V);
for(const e of q){const r=R(e),n=(e.className||e.id).split(' ').slice(0,3).join('.');if(r.left<-1||r.top<-1||r.right>W+1||r.bottom>H+1)bad.push('fuera '+n);if(!e.id.includes('stage')&&(e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2))bad.push('corta '+n+(e.scrollWidth-e.clientWidth)+','+(e.scrollHeight-e.clientHeight))}
for(let i=0;i<q.length;i++)for(let j=i+1;j<q.length;j++){const a=R(q[i]),b=R(q[j]);if(q[i].contains(q[j])||q[j].contains(q[i]))continue;if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)bad.push('pisa '+q[i].className+'|'+q[j].className)}
for(const e of document.querySelectorAll('.tt-count>div'))if(V(e)&&R(e).height<15)bad.push('piezas apretadas');for(const b of document.querySelectorAll('.tt-left .pill-value,.ax-row b')){if(!V(b))continue;const c=R(b.closest('.pill,.ax-card'));if(R(b).right>c.right)bad.push('valor')}
const s=R(document.querySelector('#tt-stage'));if(Math.abs(s.height/s.width-2)>.03)bad.push('ratio');return [...new Set(bad)]}'''
    malos = []
    for vw, vh in ((1360, 1330), (1190, 812), (1190, 1160), (1200, 700), (1280, 1024), (1440, 1200), (1920, 1080), (1200, 1500), (1180, 1100), (1100, 700), (1024, 600), (900, 880), (800, 600), (700, 700), (620, 900), (600, 600), (480, 800)):
        page.set_viewport_size({'width': vw, 'height': vh}); page.wait_for_timeout(250)
        for m in ('normal', 'fusion'):
            page.evaluate("m => { __g.newGame(m); __g.score = 1234567; __g.updatePills(); document.querySelector('#tt-best').textContent = '1.234.567'; }", m); page.wait_for_timeout(100)
            malos += [f'{vw}×{vh} {m}: {x}' for x in page.evaluate(TSWEEP)]
    check(not malos, f'tetris: 17 tamaños intermedios sin nada aplastado, cortado ni pisado {malos[:6]}')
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

    # ── Chinchón ──
    CHSC = '''([n,scene])=>{const g=__g,R=Nexus.games.cardRules.chinchon;if(g.resultModal){g.resultModal.close();g.resultModal=null}g.nPlayers=n;g.startCpu();const S=g.session;clearTimeout(S.timer);S.schedule=()=>{};const st=S.state;
Object.assign(g.pub[0],{title:'Leyenda del bar',frame:'fr-gold',banner:'bn-arcade'});
st.dealer=n-1;st.turnSeat=0;const H=[['b7','b10','b11','j1','j2','e5','e6'],['o2','c3','e4','b5','o6','c7','e12'],['o1','c1','e1','b2','o3','c4','e7'],['o4','c5','e2','b1','o7','c12','e10']];
for(let i=0;i<n;i++)st.hands[i]=H[i].slice();
const kinds=['normal','minus10','normal','minus25','normal','normal'];const cl=[1,0,2%n,0,1,n-1];
for(let r=0;r<(scene==='start'?0:scene==='long'?12:4);r++){const pts=[];for(let i=0;i<n;i++)pts.push([3,-10,18,-25,24,7,2,9,-10,5,3,6][(r+i*2)%12]*1);st.history.push({round:r+1,pts,closer:cl[r%6],kind:kinds[r%6]});pts.forEach((p,i)=>st.scores[i]+=p)}
st.scores=st.scores.map(x=>Math.min(x,97));if(n===4&&scene==='long'){st.active[3]=false;st.hands[3]=[]}
st.round=st.history.length+1;st.discard=['o10','c2','e11'];st.phase='draw';st.lastDraw={seat:1,from:'discard',card:'c2'};
if(scene==='discard'||scene==='close'){st.hands[0]=scene==='close'?['b7','b10','b11','o5','c5','e5','e2','c12']:H[0].concat('c12');st.drawn='c12';st.phase='discard';st.lastDraw={seat:0,from:'deck',card:null}}
if(scene==='round'||scene==='ligar'){st.hands[0]=['b7','b10','b11','o5','c5','e5','e2','c12'];st.hands[1]=['o2','o3','o4','c7','e7','b7','e3'];st.phase='discard';st.drawn='c12';if(scene==='ligar'){st.hands[1]=['e4','e5','e6','c7','e7','b7','e3','c12'];st.hands[0]=['b7','b10','b11','o5','c5','e2','e3'];st.turnSeat=1;R.apply(st,1,{type:'discard',card:'c12',close:true})}else R.apply(st,0,{type:'discard',card:'c12',close:true})}
S.broadcast()}'''
    CHFIT = '''()=>{const W=innerWidth,H=innerHeight,bad=[],R=e=>e.getBoundingClientRect(),V=e=>{const r=R(e);return r.width>0&&r.height>0};const q=[...document.querySelectorAll('.cg-chinchon :is(.cg-top>*,.cg-seat,.cg-center,.cg-pile,.cg-handtools .btn,.cg-actions .btn,.cg-tip,.cg-score-card,.cg-log-card,.cg-side-btns,.cg-hand,.ch-lastdraw,.cg-summary)')].filter(V);const open=document.querySelector('.cg-chinchon.side-open,.cg-chinchon:has(.cg-summary)');
const nm=e=>(typeof e.className==='string'?e.className:'').split(' ').slice(0,2).join('.')+(e.dataset&&e.dataset.pos||'');
for(const e of q){const r=R(e);if(r.left<-1||r.top<-1||r.right>W+1||r.bottom>H+1)bad.push('fuera '+nm(e)+Math.round(r.right-W)+','+Math.round(r.bottom-H));if(!e.matches('.cg-hand,.cg-pile,.cg-seat')&&(e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2))bad.push('corta '+nm(e)+(e.scrollWidth-e.clientWidth)+','+(e.scrollHeight-e.clientHeight))}
for(const c of document.querySelectorAll('.cg-chinchon .cg-hand .pc')){const r=R(c);if(r.left<-2||r.right>W+2||r.bottom>H+5)bad.push('carta fuera '+Math.round(r.left)+','+Math.round(r.right-W)+','+Math.round(r.bottom-H))}
if(!open)for(let i=0;i<q.length;i++)for(let j=i+1;j<q.length;j++){const a=R(q[i]),b=R(q[j]);if(q[i].contains(q[j])||q[j].contains(q[i]))continue;if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>3)bad.push('pisa '+nm(q[i])+'|'+nm(q[j])+Math.round(Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)))}
for(const s of document.querySelectorAll('.cg-chinchon .cg-seat')){if(!V(s))continue;const S=R(s);for(const c of s.querySelectorAll('.cg-name b,.ch-pts,.cg-av')){const r=R(c);if(r.width&&(r.right>S.right+1||r.bottom>S.bottom+1))bad.push('sale de la tarjeta '+c.className)}const a=s.querySelector('.cg-name b'),b=s.querySelector('.ch-pts');if(a&&b&&a.clientWidth<34&&a.scrollWidth>a.clientWidth+1)bad.push('nombre '+a.clientWidth)}
return [...new Set(bad)]}'''
    page.set_viewport_size({'width': 390, 'height': 844}); open_game(page, 'chinchon'); page.evaluate(CHSC, [2, 'discard']); page.wait_for_timeout(200)
    plate = page.evaluate("(() => { const e = document.querySelector('.cg-me'); return [!!e.querySelector('.avatar.frame-fr-gold'), !!e.querySelector('.nxp-bg.b-bn-arcade'), e.querySelector('.nxp-title') && e.querySelector('.nxp-title').textContent, !!e.querySelector('.ch-pts b')]; })()")
    check(plate == [True, True, 'Leyenda del bar', True], f'chinchón: la tarjeta lleva icono con marco, fondo, título y puntos {plate}')
    check(page.evaluate("document.querySelectorAll('#cg-hand .pc.rich .pc-art').length") == 8, 'chinchón: mano con la baraja ilustrada')
    tops = page.evaluate("[...document.querySelectorAll('#cg-hand .pc')].map(c => Math.round(c.getBoundingClientRect().top))")
    check(max(tops[:4]) < min(tops[4:]), 'chinchón: en vertical, la mano va en dos filas de cuatro')
    page.tap('.ch-close'); check(page.evaluate('__g.ui.close') is True and page.locator('#cg-hand .pc.close').count() > 0, 'chinchón: el hueco «Cerrar» resalta las cartas con las que se cierra')
    page.tap('.ch-close')
    # arrastrar entre filas: la primera carta pasa a la segunda fila sin tirarse
    first = page.evaluate("document.querySelector('#cg-hand .pc').dataset.card")
    page.evaluate('''() => { const c = [...document.querySelectorAll('#cg-hand .pc')], a = c[0].getBoundingClientRect(), b = c[6].getBoundingClientRect(), ev = (t, x, y, el) => el.dispatchEvent(new PointerEvent(t, { pointerId: 5, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }));
        const ax = a.left + 30, ay = a.top + 30, bx = b.left + b.width * .7, by = b.top + b.height * .6; ev('pointerdown', ax, ay, c[0]); for (let i = 1; i <= 12; i++) ev('pointermove', ax + (bx - ax) * i / 12, ay + (by - ay) * i / 12, c[0]); ev('pointerup', bx, by, c[0]); }''')
    order = page.evaluate("[...document.querySelectorAll('#cg-hand .pc')].map(c => c.dataset.card)")
    check(order.index(first) >= 4 and page.evaluate('__g.v.hand.length') == 8, f'chinchón: arrastrar una carta a la otra fila la recoloca ({order.index(first)})')
    page.click('.cg-top [data-top=side]'); page.wait_for_timeout(150)
    tot = page.evaluate("[...document.querySelectorAll('#cg-score .ch-sum tbody tr')].reduce((s, r) => s + Number(r.children[1].textContent.replace('−', '-')), 0) === Number(document.querySelector('#cg-score .ch-sum tfoot td b').textContent.replace('−', '-'))")
    check(page.locator('#cg-score .ch-sum').is_visible() and tot, 'chinchón: el marcador se abre y la suma de las rondas da el total')
    page.click('.cg-side-x'); page.click('.cg-top [data-nav-open]'); page.wait_for_timeout(500)
    check(page.evaluate("(() => { const e = document.elementFromPoint(60, 200); return !!(e && e.closest('.sidebar')); })()"), 'chinchón: ☰ abre la navegación')
    page.mouse.click(380, 500); page.wait_for_timeout(500); malos = []
    for vw, vh in ((390, 844), (412, 915), (360, 640), (320, 568), (768, 1024), (844, 390), (667, 375), (600, 600), (900, 880), (1024, 768), (1100, 700), (1200, 700), (1366, 600), (1366, 768), (1360, 1330), (1920, 1080), (1200, 1500)):
        page.set_viewport_size({'width': vw, 'height': vh})
        for n, sc in ((2, 'discard'), (3, 'close'), (4, 'long'), (4, 'round')):
            page.evaluate(CHSC, [n, sc]); page.wait_for_timeout(330 if sc == 'round' else 110); malos += [f'{vw}×{vh} {n} {sc}: {x}' for x in page.evaluate(CHFIT)]
    check(not malos, f'chinchón: 17 tamaños con 2, 3 y 4 jugadores sin nada cortado, pisado ni fuera {malos[:5]}')
    page.set_viewport_size({'width': 390, 'height': 844})

    # ── Brisca, Guiñote y Mentiroso: misma mesa a pantalla completa ──
    CKSC = '''([id,n,scene])=>{const g=__g,R=Nexus.games.cardRules[id];if(g.resultModal){g.resultModal.close();g.resultModal=null}g.nPlayers=n;g.startCpu();const S=g.session;clearTimeout(S.timer);S.schedule=()=>{};const st=S.state;
Object.assign(g.pub[0],{title:'Leyenda del bar',frame:'fr-gold',banner:window.__BN||''});
if(id!=='mentiroso'){const H=id==='brisca'?[['o1','c12','e3'],['b2','c4','e7'],['o5','b11','c7'],['e4','c2','b6']]:[['o12','o10','c12','c10','e1','b7'],['b2','c4','e7','o4','b5','e6'],['o5','b11','c7','e2','c5','b6'],['e4','c2','b4','o6','c6','e5']];
 for(let i=0;i<n;i++)st.hands[i]=H[i].slice();st.trump='o';st.muestra='o3';st.turnSeat=0;st.phase='play';const T=['e12','c11','b1'];
 st.trick=scene==='start'?[]:T.slice(0,n-1).map((c,k)=>({s:k+1,c}));if(st.tricks)st.tricks[0]=4,st.tricks[1]=3;st.games[0]=1;if(id==='guinote'){st.handPts&&0;st.totals&&(st.totals[0]=63,st.totals[1]=41)}
 if(scene==='win'){st.trick.push({s:0,c:'o1'});st.trickWinner=0;st.phase='trickEnd';st.turnSeat=null}
 if(scene==='arr'){st.deck=[];st.muestra=null}
 if(scene==='cante'){st.trick=[];st.lastWinner=0;st.canCante=0;st.muestra='o1'}
 if(scene==='hand'){st.trick=[];st.phase='handEnd';st.turnSeat=null;st.lastHand=id==='brisca'?{win:0,pts:[72,48],games:[1,0]}:{before:[20,31],pts:[43,10],cantes:[20,0],cards:[43,31]}}}
else{const D=[];for(const s of 'oceb')for(const r of [1,2,3,4,5,6,7,10,11,12])D.push(s+r);const big=scene==='big';st.hands=Array.from({length:n},()=>[]);let k=0;const mine=big?26:10;
 st.hands[0]=big?D.filter((c,i)=>i%10<7&&i%3!==2).concat(['o10','c10','e10','o11','c12','b12','b11']).slice(0,mine):['o1','c1','e3','b3','o5','c6','e6','b10','o11','c12'];const rest=D.filter(c=>!st.hands[0].includes(c));for(let i=1;i<n;i++)st.hands[i]=rest.slice((i-1)*3,(i-1)*3+(i===1?2:3));
 st.turnSeat=0;st.phase='turn';st.dead=['2'].map(Number);const pile=[{seat:1,count:2,rank:6,cards:rest.slice(-4,-2)},{seat:n-1,count:2,rank:6,cards:rest.slice(-2)}];
 if(scene==='open'){st.rank=null;st.last=null;st.pile=[]}else{st.rank=6;st.pile=pile;st.last=pile[1]}
 if(scene==='win1'){st.pendingWin=n-1;st.hands[n-1]=[]}
 if(scene==='reveal'){st.phase='reveal';st.turnSeat=null;st.reveal={lie:true,seat:n-1,caller:0,cards:['o6','c4','b11'],rank:6,taker:n-1,count:9,dropped:[]}}}
S.broadcast();if(id==='mentiroso'&&(scene==='sel'||scene==='open')){g.ui.sel=[st.hands[0][0],st.hands[0][2]];g.render()}}'''
    CKFIT = CHFIT.replace('return r.width>0&&r.height>0', 'return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=="hidden"').replace(".cg-hand,.cg-pile,.cg-seat')", ".cg-hand,.cg-pile,.cg-seat,.cg-trick,.cg-stock,.mt-pile,.cg-center')").replace('.cg-chinchon', '.cg-full').replace('.ch-lastdraw,', '.ch-lastdraw,.cg-stock,.cg-trick,.cg-trump-chip,.mt-pile,.mt-info,')
    CKSCN = {'brisca': [(2, 'play'), (4, 'play'), (2, 'arr'), (4, 'hand')], 'guinote': [(4, 'play'), (4, 'cante'), (4, 'arr'), (4, 'hand')], 'mentiroso': [(4, 'sel'), (4, 'open'), (3, 'big'), (2, 'win1'), (4, 'reveal')]}
    for gid, scenes in CKSCN.items():
        page.set_viewport_size({'width': 390, 'height': 844}); open_game(page, gid); page.evaluate(CKSC, [gid, 4, scenes[0][1]]); page.wait_for_timeout(200)
        plate = page.evaluate("(() => { const e = document.querySelector('.cg-me'); return [!!e.querySelector('.avatar.frame-fr-gold'), !!e.querySelector('.nxp-bg'), e.querySelector('.nxp-title') && e.querySelector('.nxp-title').textContent, !!e.querySelector('.ch-pts b')]; })()")
        check(plate == [True, True, 'Leyenda del bar', True], f'{gid}: la tarjeta lleva icono con marco, fondo, título y puntos {plate}')
        check(page.evaluate("document.querySelectorAll('#cg-hand .pc.rich .pc-art').length") == {'brisca': 3, 'guinote': 6, 'mentiroso': 10}[gid], f'{gid}: mano con la baraja ilustrada')
        page.click('.cg-top [data-top=side]'); page.wait_for_timeout(150); check(page.locator('.cg-score-card').is_visible(), f'{gid}: 🏆 abre el marcador')
        page.click('.cg-side-x'); page.click('.cg-top [data-nav-open]'); page.wait_for_timeout(500)
        check(page.evaluate("(() => { const e = document.elementFromPoint(60, 200); return !!(e && e.closest('.sidebar')); })()"), f'{gid}: ☰ abre la navegación')
        page.mouse.click(380, 500); page.wait_for_timeout(500); malos = []
        for vw, vh in ((390, 844), (360, 640), (320, 568), (768, 1024), (844, 390), (667, 375), (568, 320), (600, 600), (900, 880), (1100, 700), (1200, 700), (1366, 600), (1366, 768), (1920, 1080), (1200, 1500)):
            page.set_viewport_size({'width': vw, 'height': vh}); page.wait_for_timeout(60)
            for n, sc in scenes:
                page.evaluate(CKSC, [gid, n, sc]); page.evaluate("document.querySelector('#cg-bubble').hidden = true"); page.wait_for_timeout(330 if sc in ('hand', 'reveal') else 110)
                malos += [f'{vw}×{vh} {n} {sc}: {x}' for x in page.evaluate(CKFIT) if 'log-card' not in x]
        check(not malos, f'{gid}: 15 tamaños sin nada cortado, pisado ni fuera {malos[:5]}')
    page.set_viewport_size({'width': 390, 'height': 844})

    # ── Pac-Man / Snake: pantalla completa, sin desplazar ──
    AFIT = '''()=>{const W=innerWidth,H=innerHeight,bad=[],R=e=>e.getBoundingClientRect(),V=e=>{const r=R(e);return r.width>0&&r.height>0};
const q=[...document.querySelectorAll('.af :is(.af-top>*,.ax-card,.ax-pad button,.ax-stage,.pill,.gh-tile,.game-title,.game-settings-btn,.pm-slot,.sn-act,.af-tile,.af-tile>*,.af-stat>b,.pm-enemy,.sn-leg,.nx-mascot,.pm-g)')].filter(V);
const nm=e=>(e.className||e.tagName)+'';
for(const e of q){const r=R(e);if(r.left<-1||r.top<-1||r.right>W+1||r.bottom>H+1)bad.push('fuera '+nm(e)+Math.round(r.right-W)+','+Math.round(r.bottom-H));if(!e.matches('.ax-stage,.nx-mascot')&&(e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+3)&&!e.matches('b,small,.game-title'))bad.push('corta '+nm(e)+(e.scrollWidth-e.clientWidth)+','+(e.scrollHeight-e.clientHeight));if(e.matches('b,small,.game-title')&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline')bad.push('texto '+nm(e)+e.textContent)}
const t=q.filter(e=>e.matches('.af-top>*,.ax-card,.ax-pad button,.ax-stage,.pill,.nx-mascot'));
for(let i=0;i<t.length;i++)for(let j=i+1;j<t.length;j++){if(t[i].contains(t[j])||t[j].contains(t[i]))continue;const a=R(t[i]),b=R(t[j]);if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)bad.push('pisa '+nm(t[i])+'|'+nm(t[j]))}
if(document.documentElement.scrollHeight>H+1)bad.push('desplaza');return [...new Set(bad)]}'''
    AF = {'pacman': ('nexus', 'classic', 'horde'), 'snake': ('rival', 'classic', 'zone')}
    for gid, modes in AF.items():
        page.set_viewport_size({'width': 390, 'height': 844}); open_game(page, gid); malos = []
        for vw, vh in ((390, 844), (412, 915), (360, 640), (320, 568), (768, 1024), (844, 390), (667, 375), (568, 320), (600, 600), (900, 880), (1024, 768), (1100, 700), (1200, 700), (1366, 600), (1366, 768), (1920, 1080), (1200, 1500)):
            page.set_viewport_size({'width': vw, 'height': vh})
            for dp in (False, True):
                page.evaluate('([k, v]) => Nexus.services.settings.set(k, v)', [gid + '.dpad', dp])
                for m in modes:
                    page.evaluate("m => { __g.newGame(m); __g.score = 1234567; __g.updatePills(); }", m); page.wait_for_timeout(110)
                    malos += [f'{vw}×{vh} {m}{" cruceta" if dp else ""}: {x}' for x in page.evaluate(AFIT)]
            page.evaluate("__g.state = 'menu'; __g.showMenu()"); page.wait_for_timeout(50)
            if page.evaluate("(() => { const e = document.querySelector('.af .ax-panel'); return e.scrollHeight > e.clientHeight + 1; })()"): malos.append(f'{vw}×{vh} menú desplazable')
        page.evaluate('k => Nexus.services.settings.set(k, false)', gid + '.dpad')
        check(not malos, f'{gid}: 17 tamaños, con y sin cruceta, sin nada cortado, pisado ni fuera {malos[:5]}')
        page.set_viewport_size({'width': 390, 'height': 844}); page.evaluate('m => __g.newGame(m)', modes[0]); page.wait_for_timeout(200)
        w = page.locator('.ax-stage').bounding_box()['width']; check(w > 370, f'{gid}: en vertical el tablero ocupa todo el ancho ({w:.0f} px)')
        page.click('.af-top [data-af=nav]'); page.wait_for_timeout(500)
        check(page.evaluate("(() => { const e = document.elementFromPoint(60, 200); return !!(e && e.closest('.sidebar')); })()"), f'{gid}: ☰ abre la navegación')
        page.mouse.click(380, 500); page.wait_for_timeout(500)
    # Snake: en vertical el tablero se ve girado y los controles van con lo que se ve
    page.evaluate("__g.newGame('classic')")
    check(page.evaluate('__g._rot') is True and page.evaluate('[__g.fit.lw, __g.fit.lh]') == [19 * 28, 25 * 28], 'snake: tablero girado (19 × 25) en vertical')
    page.evaluate("__g.act('right', true)"); head = page.evaluate('__g.view(__g.snake[0])'); page.wait_for_timeout(420); now = page.evaluate('__g.view(__g.snake[0])')
    check(now['x'] > head['x'] and now['y'] == head['y'], f'snake: pulsar → avanza hacia la derecha de la pantalla ({head} → {now})')
    page.set_viewport_size({'width': 844, 'height': 390}); page.wait_for_timeout(250)
    check(page.evaluate('__g._rot') is False and page.evaluate('__g.state') == 'paused', 'snake: al girar el móvil el tablero se recoloca y la partida queda en pausa')
    page.set_viewport_size({'width': 390, 'height': 844})
    open_game(page, 'pacman')
    page.click('[data-mode=classic]')
    check(page.locator('#pm-powers-card').is_hidden(), 'pac-man clásico: sin ranuras de poder')
    page.click('[data-do=start]'); page.wait_for_timeout(200)
    check(not page.locator('#pm-touch .ax-pad').is_visible(), 'pac-man: por defecto solo deslizar (sin cruceta)')
    page.evaluate("Nexus.services.settings.set('pacman.dpad', true)"); page.wait_for_timeout(100)
    pb = page.locator('#pm-touch .ax-pad').bounding_box(); sb = page.locator('.ax-stage').bounding_box()
    check(pb and pb['y'] >= sb['y'] + sb['height'] and pb['width'] > 250, 'pac-man: el ajuste muestra la cruceta debajo del tablero')
    page.evaluate("Nexus.services.settings.set('pacman.dpad', false)"); page.evaluate("__g.newGame('nexus'); __g.state = 'playing'; __g.slots = ['shield', null]; __g.updateSlots()")
    page.tap('.pm-slot.on'); check(page.evaluate('__g.pac.shield') > 0, 'pac-man: tocar la ranura usa el poder')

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
    open_game(page, 'connections'); malos = []
    CXFIT = '''()=>{const W=innerWidth,H=innerHeight,bad=[],R=e=>e.getBoundingClientRect(),V=e=>{const r=R(e);return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'},T=R(document.querySelector('.cx-table'));
for(const e of document.querySelectorAll('.cx-table,.cx-top>*,.cx-tool,.cx-lives,.cx-slot,.cx-col,.cx-deck,.pz-connections .ax-card')){if(!V(e))continue;const r=R(e);if(r.left<-1||r.top<-1||r.right>W+1||r.bottom>H+1)bad.push('fuera '+e.className);if(!e.matches('.cx-table,.cx-slot,.cx-col,.cx-deck')&&(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+2))bad.push('corta '+e.className+(e.scrollWidth-e.clientWidth)+','+(e.scrollHeight-e.clientHeight))}
for(const c of document.querySelectorAll('.cx-card')){if(c.matches('.gone,.sel'))continue;const r=R(c);if(r.left<T.left-1||r.right>T.right+1||r.top<T.top-6||r.bottom>T.bottom+2)bad.push('carta fuera '+c.textContent+Math.round(r.bottom-T.bottom));if(!c.matches('.down,.peek')){const w=R(c.querySelector('.cx-word'));if(w.left<r.left+1||w.right>r.right-1||w.bottom>r.bottom)bad.push('palabra '+c.textContent)}}
for(const t of document.querySelectorAll('.cx-tag'))if(t.scrollHeight>t.clientHeight+2||t.scrollWidth>t.clientWidth+1)bad.push('rótulo '+t.textContent);
const s=[...document.querySelectorAll('.cx-slot,.cx-col,.cx-deck')].map(R);for(let i=0;i<s.length;i++)for(let j=i+1;j<s.length;j++)if(Math.min(s[i].right,s[j].right)-Math.max(s[i].left,s[j].left)>1&&Math.min(s[i].bottom,s[j].bottom)-Math.max(s[i].top,s[j].top)>1)bad.push('pisa '+i+'-'+j);
if(document.documentElement.scrollHeight>H+1)bad.push('desplaza');return [...new Set(bad)]}'''
    for vw, vh in ((390, 844), (412, 915), (360, 640), (320, 568), (768, 1024), (844, 390), (667, 375), (568, 320), (600, 600), (900, 880), (1024, 768), (1200, 700), (1366, 600), (1366, 768), (1920, 1080), (1200, 1500)):
        page.set_viewport_size({'width': vw, 'height': vh}); page.wait_for_timeout(120)
        for lv in ('facil', 'dificil'):
            page.evaluate('m => __g.start(m)', lv); page.wait_for_timeout(420); malos += [f'{vw}×{vh} {lv}: {x}' for x in page.evaluate(CXFIT)]
            page.evaluate("() => { const X = Nexus.games.connectionsLogic; for (let i = 0; i < 40; i++) { const h = X.hint(__g.st); if (!h) break; if (h.deck !== undefined) X.draw(__g.st); else __g.attempt(h.from, h.to); } }"); page.wait_for_timeout(420)
            malos += [f'{vw}×{vh} {lv} a medias: {x}' for x in page.evaluate(CXFIT)]
    check(not malos, f'conexiones: 16 tamaños sin nada cortado, pisado ni fuera {malos[:6]}')
    # ── Acróstico: todo a la vista en cualquier tamaño; sólo se desplazan las 20 líneas ──
    ACFIT = '''()=>{const W=innerWidth,H=innerHeight,bad=[],R=e=>e.getBoundingClientRect(),V=e=>{const r=R(e);return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'},$=q=>[...document.querySelectorAll('.pz-crossword '+q)].filter(V);
if(document.documentElement.scrollWidth>W+1||document.documentElement.scrollHeight>H+1)bad.push('la página se desplaza');
const S=R($('.acr-scroll')[0]);if(S.height<H*.24||S.height<140)bad.push('líneas bajas '+Math.round(S.height));
for(const e of $('.acr-c')){const r=R(e);if(r.left<S.left||r.right>S.right||Math.abs(r.width-r.height)>1||r.width<24){bad.push('casilla '+Math.round(r.width));break}}
const B=[...$('.acr-scroll'),...$('.acr-strip'),...$('.acr-ic'),...$('.acr-clue'),...$('.acr-nav'),...$('.acr-tools button'),...$('.acr-kbd button'),...$('.acr-side-phrase'),...$('.acr-stats')];
for(const e of B){const r=R(e);if(r.left<-1||r.top<-1||r.right>W+1||r.bottom>H+1)bad.push('fuera '+e.className+e.textContent.slice(0,9))}
for(let i=0;i<B.length;i++)for(let j=i+1;j<B.length;j++){const a=R(B[i]),b=R(B[j]);if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)bad.push('pisa '+B[i].className+'/'+B[j].className)}
for(const e of [...$('.acr-clue'),...$('.acr-tools button'),...$('.acr-info'),...$('.acr-count'),...$('.acr-theme'),...$('.acr-rclue')])if(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1)bad.push('cortado '+e.className+' '+e.textContent.slice(0,30));
for(const e of $('.acr-words i')){const r=R(e);if(r.width<9||r.height<14){bad.push('letra frase '+Math.round(r.width)+'x'+Math.round(r.height));break}}
const cur=$('.acr-c.cur')[0];if(cur){const r=R(cur);if(r.top<S.top||r.bottom>S.bottom)bad.push('la casilla actual no se ve')}
return bad}'''
    page.evaluate("() => { const g = Nexus.games.registry.get('crossword'); if (g.__a) return; g.__a = 1; const m = g.mount; g.mount = (r, a) => (window.__g = m(r, a)); }")
    open_game(page, 'crossword'); malos = []
    for vw, vh in ((320, 568), (360, 640), (390, 844), (412, 915), (568, 320), (740, 360), (844, 390), (600, 600), (700, 500), (768, 1024), (900, 900), (1024, 600), (1180, 820), (1200, 1100), (1280, 720), (1920, 1080)):
        page.set_viewport_size({'width': vw, 'height': vh}); page.wait_for_timeout(180)
        for lv in ('facil', 'dificil'):
            page.evaluate('m => __g.start(m)', lv); page.evaluate("__g.select('V', '18,4')" if lv == 'dificil' else '__g.select(12)'); page.wait_for_timeout(450); malos += [f'{vw}×{vh} {lv}: {x}' for x in page.evaluate(ACFIT)]
    check(not malos and page.evaluate("(() => { const s = document.querySelector('.acr-scroll'); return s.scrollHeight > s.clientHeight; })()"), f'acróstico: 16 tamaños con todo a la vista y las líneas desplazables {malos[:6]}')
    page.set_viewport_size({'width': 390, 'height': 844}); page.evaluate("__g.start('facil')"); page.wait_for_timeout(300)
    page.screenshot(path=str(SHOTS / 'mobile_connections.png'))

    b.close()
check(not errs, 'sin errores de JS: ' + '; '.join(errs[:3]))
print('\nRESULT:', 'OK' if not bad else f'{len(bad)} FAIL(S)')
sys.exit(1 if bad else 0)
