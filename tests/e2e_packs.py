"""Paquetes de la Tienda: tarjeta con el degradado y los cosméticos, precio con un 5 % menos por cosmético,
compra (con confirmación), quien ya tiene alguno paga sólo lo que le falta, y móvil.
python3 tests/e2e_packs.py"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = f'file://{ROOT}/index.html'
OUT = pathlib.Path('/tmp/shots'); OUT.mkdir(exist_ok=True)
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); (not c) and bad.append(m)
R = "Nexus.services.rewards"

# Dos paquetes con cosméticos a la venta de tipos distintos (como los manda el servidor en el catálogo)
SETUP = f"""() => {{ const R = {R}, sale = R.CATALOG.filter(c => c.price > 0 && !c.exclusive && c.shop !== false);
    const pick = (kinds) => kinds.map(k => sale.find(c => c.kind === k && !window.__used.has(c.id))).filter(Boolean).map(c => (window.__used.add(c.id), c.id));
    window.__used = new Set();
    const a = pick(['frame', 'title', 'banner', 'pet-hat']), b = pick(['frame', 'pet-glasses']);
    const bundle = {{ v: 3, version: 'test', items: R.CATALOG.map(c => Object.assign({{}}, c)), retired: {{}}, svg: {{}},
        roulettes: R.ROULETTES.map(r => Object.assign({{}}, r)),
        packs: [{{ id: 'pack-cuatro', name: 'Pack de cuatro', colors: ['#ff3366', '#3de0f5'], items: a }}, {{ id: 'pack-dos', name: 'Pack de dos', colors: ['#7b4dff', '#22c55e'], items: b }}] }};
    R.applyBundle(bundle, {{ save: true }});
    R.loadCatalog = () => Promise.resolve(false);      // sin servidor: que la copia de la web no pise el catálogo de prueba
    return {{ a, b, pa: a.map(id => R.item(id).price), pb: b.map(id => R.item(id).price) }}; }}"""

with sync_playwright() as p:
    b = p.chromium.launch(); page = b.new_page(viewport={'width': 1366, 'height': 860}); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text and errs.append(m.text))
    page.goto(URL); register(page, 'Packero')
    info = page.evaluate(SETUP)
    a, pa, pb = info['a'], info['pa'], info['pb']
    check(len(a) == 4 and len(info['b']) == 2, 'dos paquetes de prueba (4 y 2 cosméticos)')
    packs = page.evaluate(f"{R}.packs()")
    want4 = round(sum(pa) * 0.8)
    check(packs[0]['off'] == 20 and packs[0]['price'] == want4 and packs[1]['off'] == 10, f'precio automático: 4 → 20 % ({sum(pa)} → {want4}); 2 → 10 %')
    page.evaluate(f"{R}.earn(20000, 'prueba'); Nexus.services.users.saveData()")
    page.goto(URL + '#/cosmetics'); page.wait_for_selector('.rw-pack')
    card = page.locator('[data-pack-card="pack-cuatro"]')
    check(card.count() == 1 and card.locator('.rw-pack-items li').count() == 4, 'la tienda muestra el paquete con sus 4 cosméticos')
    import re
    txt = card.inner_text()
    check('−20 %' in txt and str(want4) in re.sub(r'(?<=\d)[.\s\u202f\u00a0](?=\d{3})', '', txt), 'tarjeta: descuento y precio')
    check('#ff3366' in (card.get_attribute('style') or ''), 'tarjeta: fondo con los colores del panel')
    page.screenshot(path=str(OUT / 'packs_tienda.png'), full_page=False, clip={'x': 0, 'y': 0, 'width': 1366, 'height': 860})
    card.scroll_into_view_if_needed(); page.wait_for_timeout(200)
    card.screenshot(path=str(OUT / 'packs_card.png'))
    bal0 = page.evaluate(f"{R}.balance()")
    card.locator('[data-buy-pack]').click()
    page.wait_for_selector('.modal-overlay.active')
    check('Pack de cuatro' in page.inner_text('.modal-overlay.active'), 'pide confirmación antes de comprar')
    page.locator('.modal-overlay.active .btn-primary').click(); page.wait_for_timeout(400)
    check(page.evaluate(f"{R}.balance()") == bal0 - want4 and all(page.evaluate(f"{R}.owns('{i}')") for i in a), f'comprado: −{want4} Rombos y los 4 cosméticos son tuyos')
    check(page.evaluate(f"{R}.data().packs.some(x => x.id === 'pack-cuatro') && {R}.data().cosmetics.via['{a[0]}'] === 'pack'"), 'queda apuntado el paquete (para el control del servidor)')
    check('Lo tienes todo' in page.locator('[data-pack-card="pack-cuatro"]').inner_text(), 'el paquete comprado sale como completo')
    # Ya tiene uno del paquete de dos: paga sólo el otro con el 10 %
    page.evaluate(f"{R}.grant('{info['b'][0]}', 'Tienda')")
    q = page.evaluate(f"{R}.packs().find(p => p.id === 'pack-dos')")
    check(q['pay'] == round(pb[1] * 0.9) and q['missing'] == [info['b'][1]], f'ya tiene uno: paga sólo el que falta con el 10 % ({pb[1]} → {round(pb[1] * 0.9)})')
    page.goto(URL + '#/home'); page.goto(URL + '#/cosmetics'); page.wait_for_selector('[data-pack-card="pack-dos"]')
    check('que te faltan' in page.locator('[data-pack-card="pack-dos"]').inner_text(), 'la tarjeta avisa de que sólo pagas lo que te falta')
    # Sin Rombos suficientes
    page.evaluate(f"(() => {{ const r = {R}.data(); r.spent = r.earned; r.rombos = 0; }})()")
    page.goto(URL + '#/home'); page.goto(URL + '#/cosmetics'); page.wait_for_selector('[data-pack-card="pack-dos"]')
    page.locator('[data-pack-card="pack-dos"] [data-buy-pack]').click(); page.wait_for_timeout(300)
    check(page.locator('.modal-overlay.active').count() == 0 and not page.evaluate(f"{R}.owns('{info['b'][1]}')"), 'sin Rombos suficientes no se compra')
    # Móvil
    m = b.new_page(viewport={'width': 390, 'height': 840}, is_mobile=True, has_touch=True)
    m.on('pageerror', lambda e: errs.append(str(e)))
    m.goto(URL); register(m, 'Packmovil'); m.evaluate(SETUP)
    m.goto(URL + '#/cosmetics'); m.wait_for_selector('.rw-pack')
    check(m.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'móvil: sin desbordamiento horizontal')
    m.locator('[data-pack-card="pack-cuatro"]').scroll_into_view_if_needed(); m.wait_for_timeout(200)
    m.locator('[data-pack-card="pack-cuatro"]').screenshot(path=str(OUT / 'packs_movil.png'))
    check(not errs, 'sin errores de JavaScript' + ('' if not errs else ': ' + ' | '.join(errs[:4])))
    b.close()
print('\nTODO OK' if not bad else f'\n{len(bad)} FALLOS')
sys.exit(1 if bad else 0)
