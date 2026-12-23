"""Paquetes de la Tienda: salen tapados hasta revelarlos (+25 Rombos, una vez), tarjeta con el degradado o una foto
de fondo, cosméticos grandes con su tipo (sin nombre; los fondos de perfil a lo ancho), orden del panel, cuenta atrás
hasta que se agota (y desaparece al agotarse), precio con un 5 % menos por cosmético, compra (con confirmación),
quien ya tiene alguno paga sólo lo que le falta, aviso en el menú y móvil.
python3 tests/e2e_packs.py"""
import sys, pathlib, re
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, dev_admin, server_rewards
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = f'file://{ROOT}/index.html'
OUT = pathlib.Path('/tmp/shots'); OUT.mkdir(exist_ok=True)
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); (not c) and bad.append(m)
R = "Nexus.services.rewards"
# Foto de fondo de prueba (WebP pequeño): sin servidor, /packimg se sustituye por esta imagen
PHOTO = 'data:image/webp;base64,UklGRlYAAABXRUJQVlA4IEoAAADQAQCdASoQAAgAAUAmJYwCdAEO/hOMAAD+8ut//5L//b0//vS/+9L//fD/+vb/+h3/+L//4UH/5r//xL//pbAA/vOfAAA='
try: PHOTO = open('/tmp/pack_photo.txt').read().strip() or PHOTO
except OSError: pass

# Tres paquetes (como los manda el servidor en el catálogo): uno con 4 cosméticos de tipos distintos (el fondo de perfil
# en medio: el orden es el del panel), uno de dos que se agota en 3 h y otro con foto de fondo que dura 5 días
SETUP = f"""() => {{ const R = {R}, sale = R.CATALOG.filter(c => c.price > 0 && !c.exclusive && c.shop !== false);
    const pick = (kinds) => kinds.map(k => sale.find(c => c.kind === k && !window.__used.has(c.id))).filter(Boolean).map(c => (window.__used.add(c.id), c.id));
    window.__used = new Set();
    const a = pick(['frame', 'banner', 'title', 'pet-hat']), b = pick(['frame', 'pet-glasses']), c = pick(['avatar', 'pet-dome', 'banner']);
    const now = Nexus.clock.now();
    Nexus.backend.url = (p) => p.startsWith('/packimg/') ? {PHOTO!r} : '';
    const bundle = {{ v: 3, version: 'test', items: R.CATALOG.map(c => Object.assign({{}}, c)), retired: {{}}, svg: {{}},
        roulettes: R.ROULETTES.map(r => Object.assign({{}}, r)),
        packs: [{{ id: 'pack-cuatro', name: 'Pack de cuatro', colors: ['#ff3366', '#3de0f5'], items: a }},
                {{ id: 'pack-dos', name: 'Pack de dos', colors: ['#7b4dff', '#22c55e'], items: b, endsAt: now + 3 * 3600e3 }},
                {{ id: 'pack-foto', name: 'Noche estrellada', bg: 'image', img: 'a'.repeat(40), colors: ['#1d2072', '#7b4dff'], items: c, startsAt: now - 3600e3, endsAt: now + 5 * 864e5 + 7200e3 }},
                {{ id: 'pack-futuro', name: 'Aún no', colors: ['#000000', '#ffffff'], items: b, startsAt: now + 864e5 }},
                {{ id: 'pack-pasado', name: 'Ya no', colors: ['#000000', '#ffffff'], items: b, endsAt: now - 1000 }}] }};
    R.applyBundle(bundle, {{ save: true }});
    R.loadCatalog = () => Promise.resolve(false);      // sin servidor: que la copia de la web no pise el catálogo de prueba
    return {{ a, b, c, pa: a.map(id => R.item(id).price), pb: b.map(id => R.item(id).price) }}; }}"""

def reload_shop(page):
    page.goto(URL + '#/home'); page.goto(URL + '#/cosmetics'); page.wait_for_selector('.rw-packs')

with sync_playwright() as p:
    b = p.chromium.launch(); page = b.new_page(viewport={'width': 1366, 'height': 900}); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text and errs.append(m.text))
    page.goto(URL); register(page, 'Packero')
    info = page.evaluate(SETUP)
    a, pa, pb = info['a'], info['pa'], info['pb']
    check(len(a) == 4 and len(info['b']) == 2 and len(info['c']) == 3, 'paquetes de prueba (4, 2 y 3 cosméticos)')
    packs = page.evaluate(f"{R}.packs()")
    want4 = round(sum(pa) * 0.8)
    check([x['id'] for x in packs] == ['pack-cuatro', 'pack-dos', 'pack-foto'], 'en la tienda sólo los que están en su plazo (ni el programado ni el agotado)')
    check(packs[0]['off'] == 20 and packs[0]['price'] == want4 and packs[1]['off'] == 10, f'precio automático: 4 → 20 % ({sum(pa)} → {want4}); 2 → 10 %')
    check(page.evaluate(f"{R}.packsToReveal()") == 3, 'los 3 están por descubrir')
    page.evaluate(f"{R}.earn(20000, 'prueba'); Nexus.services.users.saveData()")
    page.goto(URL + '#/cosmetics'); page.wait_for_selector('.rw-packs')
    badge = page.locator('[data-nav-badge="cosmetics"]')
    check(badge.is_visible() and badge.inner_text() == '3', 'aviso en el menú: 3 paquetes por descubrir')
    check(page.locator('.rw-tab-new').inner_text() == '3' and '3 por descubrir' in page.inner_text('.rw-packs-sec h3'), 'aviso en la pestaña Tienda y en la sección')
    sec = page.locator('[data-pack-card="pack-cuatro"]')
    check(sec.get_attribute('data-pack-secret') is not None and 'Pack de cuatro' not in sec.inner_text() and sec.locator('.rw-pack-tile').count() == 0, 'sin revelar: tapado, sin nombre ni cosméticos')
    page.locator('.rw-packs-sec').scroll_into_view_if_needed(); page.wait_for_timeout(300)
    page.screenshot(path=str(OUT / 'packs_secret.png'))
    sec.screenshot(path=str(OUT / 'packs_secret_card.png'))
    bal0 = page.evaluate(f"{R}.balance()")
    sec.locator('[data-reveal-pack]').click(); page.wait_for_timeout(250)
    sec.screenshot(path=str(OUT / 'packs_opening.png'))
    page.wait_for_selector('[data-pack-card="pack-cuatro"]:not([data-pack-secret])')
    check(page.evaluate(f"{R}.balance()") == bal0 + 25, 'revelar da 25 Rombos')
    check(page.evaluate(f"{R}.data().packsSeen") == ['pack-cuatro'] and badge.inner_text() == '2', 'queda apuntado (para el servidor) y el aviso baja a 2')
    page.wait_for_timeout(900)
    card = page.locator('[data-pack-card="pack-cuatro"]')
    tiles = card.locator('.rw-pack-tile')
    kinds = [tiles.nth(i).locator('.rw-pack-kind').inner_text().lower() for i in range(tiles.count())]
    check(tiles.count() == 4 and kinds == ['marco', 'fondo de perfil', 'título', 'sombrero'], f'4 cosméticos en el orden del panel, con su tipo: {kinds}')
    names = [page.evaluate(f"{R}.item('{i}').name") for i in a if page.evaluate(f"{R}.item('{i}').kind") != 'title']
    check(not any(n in card.inner_text() for n in names), 'no sale el nombre de cada cosmético (sólo el tipo)')
    txt = re.sub(r'(?<=\d)[.\s\u202f\u00a0](?=\d{3})', '', card.inner_text())
    check('−20' in card.locator('.rw-pack-off').inner_text() and str(want4) in txt and 'Paquete ·' not in card.inner_text(), 'tarjeta: sello del descuento y precio (sin «Paquete · N cosméticos»)')
    check('#ff3366' in (card.get_attribute('style') or ''), 'tarjeta: fondo con los colores del panel')
    bw = card.locator('.rw-pack-tile.wide .rw-prev.banner').bounding_box(); cw = card.bounding_box()
    check(bw and bw['width'] > cw['width'] * 0.85 and abs(bw['width'] / bw['height'] - 4) < 0.15, f'el fondo de perfil se ve entero y a lo ancho (4:1, {bw and round(bw["width"])} px de {round(cw["width"])})')
    small = [card.locator('.rw-pack-tile:not(.wide) .rw-prev').nth(i).bounding_box() for i in range(3)]
    check(all(s['height'] >= 100 for s in small), f'los demás cosméticos, grandes (≥100 px: {[round(s["height"]) for s in small]})')
    check(card.locator('.rw-pack-timer').count() == 0, 'sin fecha de fin: sin cuenta atrás')
    card.screenshot(path=str(OUT / 'packs_card.png'))
    # Cuenta atrás: el de dos se agota en 3 h (aviso urgente, cuenta en segundos)
    page.locator('[data-pack-card="pack-dos"] [data-reveal-pack]').click(); page.wait_for_selector('[data-pack-card="pack-dos"]:not([data-pack-secret])')
    t = page.locator('[data-pack-card="pack-dos"] .rw-pack-timer')
    t1 = t.inner_text(); page.wait_for_timeout(1300); t2 = t.inner_text()
    check(re.search(r'Se agota en 0?2:59:\d\d', t1) and t1 != t2 and 'urgent' in t.get_attribute('class'), f'cuenta atrás en vivo y urgente: «{t1}» → «{t2}»')
    page.locator('[data-pack-card="pack-foto"] [data-reveal-pack]').click(); page.wait_for_selector('[data-pack-card="pack-foto"]:not([data-pack-secret])')
    page.wait_for_timeout(900)
    foto = page.locator('[data-pack-card="pack-foto"]')
    check('has-img' in foto.get_attribute('class') and 'data:image/webp' in (foto.get_attribute('style') or ''), 'foto de fondo (la sirve /packimg)')
    check('Se agota en 5 d 2 h' in foto.locator('.rw-pack-timer').inner_text() or 'Se agota en 5 d 1 h' in foto.locator('.rw-pack-timer').inner_text(), 'cuenta atrás en días y horas: ' + foto.locator('.rw-pack-timer').inner_text())
    foto.screenshot(path=str(OUT / 'packs_foto.png'))
    check(not badge.is_visible() and page.locator('.rw-tab-new').count() == 0, 'todo descubierto: sin avisos')
    check(page.evaluate(f"{R}.revealPack('pack-foto')")['n'] == 0 and page.evaluate(f"{R}.balance()") == bal0 + 75, 'revelar otra vez no da más Rombos')
    page.screenshot(path=str(OUT / 'packs_tienda.png'), full_page=False)
    # Compra
    bal1 = page.evaluate(f"{R}.balance()")
    card.locator('[data-buy-pack]').click()
    page.wait_for_selector('.modal-overlay.active')
    mt = page.inner_text('.modal-overlay.active')
    check('Pack de cuatro' in mt and 'marco' in mt, 'pide confirmación antes de comprar (con los tipos)')
    page.locator('.modal-overlay.active .btn-primary').click(); page.wait_for_timeout(400)
    check(page.evaluate(f"{R}.balance()") == bal1 - want4 and all(page.evaluate(f"{R}.owns('{i}')") for i in a), f'comprado: −{want4} Rombos y los 4 cosméticos son tuyos')
    check(page.evaluate(f"{R}.data().packs.some(x => x.id === 'pack-cuatro') && {R}.data().cosmetics.via['{a[0]}'] === 'pack'"), 'queda apuntado el paquete (para el control del servidor)')
    check('Ya es todo tuyo' in page.locator('[data-pack-card="pack-cuatro"]').inner_text(), 'el paquete comprado sale como completo')
    # Ya tiene uno del paquete de dos: paga sólo el otro con el 10 %
    page.evaluate(f"{R}.grant('{info['b'][0]}', 'Tienda')")
    q = page.evaluate(f"{R}.packs().find(p => p.id === 'pack-dos')")
    check(q['pay'] == round(pb[1] * 0.9) and q['missing'] == [info['b'][1]], f'ya tiene uno: paga sólo el que falta con el 10 % ({pb[1]} → {round(pb[1] * 0.9)})')
    reload_shop(page)
    d2 = page.locator('[data-pack-card="pack-dos"]')
    check('que te falta' in d2.inner_text() and d2.locator('.rw-pack-tile.owned .rw-pack-own').count() == 1, 'avisa de que sólo pagas lo que te falta y marca lo que ya es tuyo')
    d2.screenshot(path=str(OUT / 'packs_partial.png'))
    # Al agotarse sale de la tienda (sin recargar)
    page.evaluate("(() => { const p = Nexus.services.rewards.PACKS.find(x => x.id === 'pack-dos'); p.endsAt = Nexus.clock.now() + 1500; })()")
    reload_shop(page); page.wait_for_timeout(2600)
    check(page.locator('[data-pack-card="pack-dos"]').count() == 0, 'al agotarse desaparece de la tienda')
    check(page.evaluate(f"{R}.buyPack('pack-dos')")['ok'] is False, 'agotado: no se puede comprar')
    # Sin Rombos suficientes
    page.evaluate(f"(() => {{ const r = {R}.data(); r.spent = r.earned; r.rombos = 0; }})()")
    reload_shop(page)
    fb = page.locator('[data-pack-card="pack-foto"] [data-buy-pack]')
    check('short' in fb.get_attribute('class') and 'Te faltan' in page.locator('[data-pack-card="pack-foto"]').inner_text(), 'sin Rombos: botón apagado y cuánto falta')
    fb.click(); page.wait_for_timeout(300)
    check(page.locator('.modal-overlay.active').count() == 0 and not page.evaluate(f"{R}.owns('{info['c'][0]}')"), 'sin Rombos suficientes no se compra')
    # Móvil
    m = b.new_page(viewport={'width': 390, 'height': 840}, is_mobile=True, has_touch=True)
    m.on('pageerror', lambda e: errs.append(str(e)))
    m.goto(URL); register(m, 'Packmovil'); m.evaluate(SETUP)
    m.goto(URL + '#/cosmetics'); m.wait_for_selector('.rw-pack')
    m.locator('[data-pack-card="pack-cuatro"]').scroll_into_view_if_needed(); m.wait_for_timeout(200)
    m.locator('[data-pack-card="pack-cuatro"]').screenshot(path=str(OUT / 'packs_movil_secret.png'))
    m.locator('[data-pack-card="pack-cuatro"] [data-reveal-pack]').tap(); m.wait_for_selector('[data-pack-card="pack-cuatro"]:not([data-pack-secret])'); m.wait_for_timeout(900)
    check(m.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'móvil: sin desbordamiento horizontal')
    m.locator('[data-pack-card="pack-cuatro"]').scroll_into_view_if_needed(); m.wait_for_timeout(200)
    m.locator('[data-pack-card="pack-cuatro"]').screenshot(path=str(OUT / 'packs_movil.png'))
    mb = m.locator('[data-pack-card="pack-cuatro"] .rw-pack-tile.wide .rw-prev.banner').bounding_box()
    check(mb and mb['width'] > 300, f'móvil: el fondo de perfil ocupa todo el ancho ({mb and round(mb["width"])} px)')
    # Con el servidor de verdad: el paquete lo crea el panel, la web lo recibe, revelarlo da 25 Rombos que el servidor
    # acepta (fuera del tope diario) y al volver a entrar sigue revelado
    s = b.new_page(viewport={'width': 1280, 'height': 860})
    s.on('pageerror', lambda e: errs.append(str(e)))
    s.goto(URL); register(s, 'Servipack')
    sale = s.evaluate(f"{R}.CATALOG.filter(c => c.price > 0 && !c.exclusive && c.shop !== false).slice(0, 3).map(c => c.id)")
    r = dev_admin(s, '/api/admin/packs', {'packs': [{'id': 'pk-srv', 'name': 'Del servidor', 'colors': ['#ff0044', '#3de0f5'], 'items': sale, 'endsAt': 0}]})
    check(r.get('ok'), 'servidor: el panel crea el paquete')
    s.evaluate(f"sessionStorage.removeItem('nexus:cosmetics:checked'); {R}.loadCatalog(true)"); s.wait_for_timeout(800)
    s.goto(URL + '#/cosmetics'); s.wait_for_selector('[data-pack-card="pk-srv"][data-pack-secret]', timeout=15000)
    e0 = server_rewards(s, 'Servipack')
    s.locator('[data-reveal-pack="pk-srv"]').click(); s.wait_for_selector('[data-pack-card="pk-srv"]:not([data-pack-secret])')
    s.evaluate("Nexus.services.users.saveData()")
    for _ in range(20):
        s.wait_for_timeout(500); e1 = server_rewards(s, 'Servipack')
        if e1.get('rombos', 0) != e0.get('rombos', 0): break
    check(e1.get('rombos', 0) == e0.get('rombos', 0) + 25, f"servidor: acepta los 25 Rombos de revelarlo ({e0.get('rombos')} → {e1.get('rombos')})")
    s.reload(); s.wait_for_selector('#shell:not([hidden])'); s.goto(URL + '#/home'); s.goto(URL + '#/cosmetics'); s.wait_for_selector('[data-pack-card="pk-srv"]', timeout=15000); s.wait_for_timeout(500)
    check(s.locator('[data-pack-card="pk-srv"][data-pack-secret]').count() == 0 and s.evaluate(f"{R}.packsToReveal()") == 0, 'servidor: al volver a entrar sigue revelado')
    check(not errs, 'sin errores de JavaScript' + ('' if not errs else ': ' + ' | '.join(errs[:4])))
    b.close()
print('\nTODO OK' if not bad else f'\n{len(bad)} FALLOS')
sys.exit(1 if bad else 0)
