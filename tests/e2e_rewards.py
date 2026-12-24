"""Logros 2.0: Rombos, misiones, racha, temporada, tienda, cosméticos, escaleras, secretos y celebraciones.
python3 tests/e2e_rewards.py"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, fixed_clock, dev_admin, toasts_passthrough, server_rewards
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = f'file://{ROOT}/index.html'
OUT = pathlib.Path('/tmp/shots'); OUT.mkdir(exist_ok=True)
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); (not c) and bad.append(m)

PLAY = "(o) => Nexus.services.progress.recordGame(Object.assign({game:'snake',mode:'classic',won:false,endless:true,score:120,time:40,xp:20}, o||{}))"

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 860}); page = ctx.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text and errs.append(m.text))
    fixed_clock(page, '2026-12-02T10:00:00')   # misiones y temporada fijas: la prueba no depende del día
    toasts_passthrough(page)
    page.goto(URL); register(page, 'Rombo')

    R = "Nexus.services.rewards"
    # Estado inicial
    check(page.evaluate(f"{R}.balance()") == 0, 'cuenta nueva con 0 Rombos')
    m = page.evaluate(f"{R}.missions()")
    check(len(m['daily']) == 3 and m['weekly'] is not None, '3 misiones diarias y 1 semanal')
    check([x['tier'] for x in m['daily']] == ['easy', 'medium', 'hard'], 'misiones fácil / media / difícil')
    # Deterministas: el mismo día da las mismas misiones
    same = page.evaluate(f"JSON.stringify({R}._daily(Nexus.util.dayKey()).map(x => x.id)) === JSON.stringify({R}.missions().daily.map(x => x.id))")
    check(same, 'misiones deterministas por día')
    check(page.evaluate(f"{R}.shopItems().length === {R}.CATALOG.filter(c => !c.exclusive && c.shop !== false).length && {R}.shopItems().length > 40"), 'la tienda muestra todo menos lo oculto y lo exclusivo')
    check(page.evaluate(f"[...new Set({R}.CATALOG.map(c => c.kind))].sort().join()") == 'avatar,banner,frame,pet-dome,pet-glasses,pet-hat,pet-scarf,title', 'solo cosméticos de jugador y de Nexito')
    check(page.evaluate(f"{R}.CATALOG.filter(c => c.kind === 'pet-dome').length") >= 10 and page.evaluate(f"!!{R}.item('nx-cupula-navidad')"), 'muchas cúpulas, incluida la de Navidad')
    # Migración: los cosméticos retirados se cambian o se reembolsan
    # (las secuencias que tocan recompensas a mano van en una sola llamada: una respuesta del servidor a mitad las corregiría)
    mig, noold = page.evaluate(f"""(() => {{ const c = {R}.data().cosmetics; c.owned.push('th-oro', 'nx-base-arcade'); c.equipped.theme = 'th-oro'; c.equipped['pet-base'] = 'nx-base-arcade';
        const b0 = {R}.balance(); {R}.migrate();
        return [{R}.owns('nx-cupula-arcade') && !{R}.owns('th-oro') && !{R}.owns('nx-base-arcade') && {R}.balance() === b0 + 1200,
            Object.keys({R}.data().cosmetics.equipped).every(k => {R}.KINDS[k])]; }})()""")
    check(mig, 'migración: pedestal → cúpula y tema reembolsado')
    check(noold, 'migración: sin tipos retirados equipados')
    # Control del servidor: lo gastado se lleva aparte (saldo = ganado − gastado) y las compras se marcan para que el servidor exija el pago
    shop, coherent = page.evaluate(f"""(() => {{ const r = {R}.data(); r.rombos += 2000; r.earned += 2000; const s0 = r.spent;
        const ok = {R}.buy('nx-corona').ok;
        return [ok && {R}.data().spent === s0 + 900 && {R}.data().cosmetics.via['nx-corona'] === 'shop', {R}.data().rombos === {R}.data().earned - {R}.data().spent]; }})()""")
    check(shop, 'compra: suma a lo gastado y queda marcada como compra')
    check(coherent, 'saldo = ganado − gastado')
    # Si el servidor corrige (o hay un ajuste del administrador), el cliente adopta sus recompensas
    page.evaluate(f"""(() => {{ const r = JSON.parse(JSON.stringify({R}.data())); r.rombos = 7; r.earned = r.spent + 7; r.cosmetics.owned = r.cosmetics.owned.filter(x => x !== 'nx-corona');
        Nexus.services.users._adoptRewards(r, ['Cosmético sin pagar descartado: nx-corona']); }})()""")
    check(page.evaluate(f"{R}.balance()") == 7 and not page.evaluate(f"{R}.owns('nx-corona')"), 'el cliente adopta las recompensas corregidas por el servidor')

    # Primera partida: logro «first_game» + Rombos
    res = page.evaluate(PLAY)
    check(any(u['id'] == 'first_game' for u in res['unlocked']), 'primera partida desbloquea «first_game»')
    bal = page.evaluate(f"{R}.balance()")
    check(bal >= 10, f'Rombos ganados con el logro ({bal})')
    check(page.evaluate(f"{R}.data().points") >= 10, 'puntos de logro actualizados')
    check(page.evaluate("!!Nexus.services.achievements.gradeOf('first_game') && !!Nexus.services.achievements.ladderOf('games_10')"), 'escalera de partidas con grados')

    # Misiones: la de jugar N partidas avanza
    for i in range(12): page.evaluate(PLAY, {'score': 100 + i})
    m = page.evaluate(f"{R}.missions()")
    check(any(x['prog'] > 0 or x['done'] for x in m['daily'] + [m['weekly']]), 'las misiones avanzan al jugar')
    check(page.evaluate(f"{R}.data().season.played") == 13, 'partidas del periodo de comunidad contadas')
    check(page.evaluate(f"{R}.data().rombos >= 0 && {R}.data().earned >= {R}.data().rombos"), 'saldo coherente (sin negativos)')

    # Reroll: una vez al día
    page.evaluate(f"{R}.data().missions.rerolled = false; {R}.data().missions.list.forEach(m => {{ m.done = false; m.prog = 0; }})")
    r1 = page.evaluate(f"{R}.reroll(0)"); r2 = page.evaluate(f"{R}.reroll(1)")
    check(bool(r1) and not r2, 'cambiar misión: una vez al día')

    # Tienda: sin saldo no se compra; con saldo sí y una sola vez
    item = page.evaluate(f"{R}.shopItems().find(i => i.price > 0 && !{R}.owns(i.id))")
    page.evaluate(f"{R}.data().rombos = 0")
    check(not page.evaluate(f"{R}.buy('{item['id']}').ok"), 'sin saldo no se compra')
    # (en una sola llamada: si entretanto llega la respuesta de un guardado, el servidor corrige el saldo puesto a mano)
    bought, after, before = page.evaluate(f"(() => {{ {R}.data().rombos = 5000; const b = {R}.balance(); const ok = {R}.buy('{item['id']}').ok && {R}.owns('{item['id']}'); return [ok, {R}.balance(), b]; }})()")
    check(bought, f"compra de {item['id']}")
    check(after == before - item['price'], 'el precio se descuenta')
    check(not page.evaluate(f"{R}.buy('{item['id']}').ok"), 'no se compra dos veces')

    # Sin pase de temporada
    page.evaluate(f"{R}.earn(600, 'test')")
    check(page.evaluate(f"typeof {R}.seasonState === 'undefined' && !('SEASON_REWARDS' in {R}) && !('level' in {R}.data().season)"), 'pase de temporada retirado')
    check(page.evaluate(f"{R}.data().log.length") > 0, 'historial de movimientos')

    # Títulos: sólo Estratega + los cuatro de la ruleta
    names = page.evaluate(f"{R}.CATALOG.filter(c => c.kind === 'title').map(c => c.name)")
    check(sorted(names) == sorted(['Estratega', 'Soy muy bueno', "Está to domao'", 'Es criminal', 'Lo que juega este tío']), f'catálogo de títulos {names}')
    check(page.evaluate(f"{R}.item('t-estratega').price") == 250 and page.evaluate(f"{R}.ROULETTE.length") == 4, 'Estratega en la tienda y 4 en la ruleta')
    check(page.evaluate(f"{R}.ROULETTE.every(id => {R}.item(id).exclusive && !{R}.shopItems().some(c => c.id === id))"), 'los títulos de la ruleta son exclusivos: no salen en la tienda')
    check(page.evaluate("Nexus.services.achievements.all().every(d => !d.title)"), 'los logros ya no dan títulos')
    # Migración: títulos retirados (reembolso de los que se vendían) y de Maestría
    # (en una sola llamada: una respuesta del servidor a mitad podría corregir lo puesto a mano)
    out, b0, b1 = page.evaluate(f"""(() => {{ const c = {R}.data().cosmetics; c.owned.push('t-pixel', 't-campeon', 't-master-chess'); c.equipped.title = 't-pixel';
        const b0 = {R}.balance(); {R}.migrate();
        return [!{R}.owns('t-pixel') && !{R}.owns('t-campeon') && !{R}.owns('t-master-chess') && !{R}.equipped('title'), b0, {R}.balance()]; }})()""")
    check(out, 'títulos retirados fuera (y desequipados)')
    check(b1 == b0 + 250, 'reembolso del título que se vendía')

    # Ruleta de títulos: un giro gratis, una sola vez
    check(not page.evaluate(f"{R}.roulette().used") and page.evaluate(f"{R}.roulettes().length") == 1, 'ruleta sin girar')
    # Lo que ya tienes no cuenta para el giro: con tres de los cuatro, sólo puede tocar el que falta
    # (los giros los decide el servidor: los tres títulos se dan como lo haría el panel de administración)
    page.evaluate("Nexus.services.users.flush()"); page.wait_for_timeout(300)
    before_spin = server_rewards(page, 'Rombo')['rombos']      # el giro lo cobra el servidor: se mira su saldo
    for t in ['t-muy-bueno', 't-domao', 't-este-tio']: dev_admin(page, '/api/admin/rewards', {'name': 'Rombo', 'op': 'grant', 'id': t})
    sp = page.evaluate(f"{R}.spinRoulette('titulos-2026-12')")
    check(sp['ok'] and sp['item']['id'] == 't-criminal' and page.evaluate(f"{R}.owns('t-criminal')"), 'la ruleta da el título que falta (lo que ya tienes no cuenta)')
    check(not page.evaluate(f"{R}.spinRoulette('titulos-2026-12')")['ok'] and page.evaluate(f"{R}.roulette().id") == 't-criminal', 'sólo un giro por cuenta')
    check(server_rewards(page, 'Rombo')['rombos'] == before_spin, 'la ruleta es gratis')
    for t in ['t-muy-bueno', 't-domao', 't-este-tio']: dev_admin(page, '/api/admin/rewards', {'name': 'Rombo', 'op': 'revoke', 'id': t})
    page.evaluate(f"(() => {{ const c = {R}.data().cosmetics; c.owned = c.owned.filter(x => !['t-muy-bueno', 't-domao', 't-este-tio'].includes(x)); }})()")

    # Cosméticos: título y marco equipables
    page.evaluate(f"{R}.grant('fr-gold', 'test')")
    page.evaluate(f"{R}.equip('title', 't-criminal'); {R}.equip('frame', 'fr-gold')")
    page.wait_for_timeout(200)
    check(page.inner_text('#user-title').strip() == 'Es criminal' and page.locator('#user-title .nx-title.tone-fuego').count() == 1, 'título con su insignia bajo el nombre')
    check(page.locator('.sidebar .avatar.frame-fr-gold, #sidebar .avatar.frame-fr-gold').count() + page.locator('.avatar.frame-fr-gold').count() >= 1, 'marco dorado en el avatar')
    check(not page.evaluate(f"{R}.equip('frame', 'fr-legend')"), 'no se equipa lo que no se tiene')

    # Escaparate: máximo 3
    ids = page.evaluate("Object.keys(Nexus.services.achievements.unlockedMap())")
    for i in ids[:4]: page.evaluate(f"{R}.toggleShowcase('{i}')")
    check(len(page.evaluate(f"{R}.showcase()")) <= 3, 'escaparate con máximo 3 logros')

    # Rareza real: con menos de 20 jugadores se usa la rareza de diseño
    check(page.evaluate("Nexus.services.achievements.rarityOf(Nexus.services.achievements.get('first_game'))") == 'common', 'rareza de diseño sin datos suficientes')
    page.evaluate("Nexus.services.achievements.setRealRarity({first_game: 3}, 50)")
    check(page.evaluate("Nexus.services.achievements.rarityOf(Nexus.services.achievements.get('first_game'))") == 'legendary', 'rareza real: 3 % → legendario')
    page.evaluate("Nexus.services.achievements.setRealRarity({}, 0)")

    # Curva de XP con tope
    check(page.evaluate("Nexus.services.progress.xpForLevel(80)") <= 1500, 'XP por nivel con tope (1500)')

    # Persistencia tras recargar
    bal = page.evaluate(f"{R}.balance()")
    page.evaluate("Nexus.services.users.saveData(); Nexus.services.users.flush && Nexus.services.users.flush()")
    page.reload(); page.wait_for_selector('#shell:not([hidden])')
    check(page.evaluate(f"{R}.balance()") == bal, 'saldo persistente tras recargar')
    check(page.evaluate(f"{R}.equipped('frame')") == 'fr-gold', 'cosmético equipado persistente')
    check(int(page.inner_text('#topbar-rombos-n').replace('.', '').replace(',', '') or 0) == bal, 'saldo en la barra superior')

    # Páginas
    # Los avisos del panel (p. ej. «te han dado estos títulos») salen en una ventana cuando llegan del servidor y,
    # según cuándo, tapan el botón siguiente: antes de cada clic se cierran las ventanas abiertas
    def click(sel, **kw):
        page.evaluate("Nexus.ui.modal && Nexus.ui.modal.closeAll()")
        page.click(sel, **kw)
    page.goto(URL + '#/achievements'); page.wait_for_selector('.ac-hero')
    page.wait_for_timeout(700); page.screenshot(path=str(OUT / 'rw_1_logros.png'), full_page=True)
    check(page.locator('.ac-stat').count() == 4, 'logros: 4 cifras bajo la cabecera')
    check(page.locator('.ac-card.r-ladder').count() >= 10, 'escaleras visibles')
    check(page.locator('.ac-chip').count() == 4, 'filtros Todos · Por categoría · Por rareza · Secretos')
    n0 = page.locator('.ac-card').count()
    click('[data-more]'); page.wait_for_timeout(300)
    check(page.locator('.ac-card').count() > n0, '«Mostrar más» carga otra tanda')
    click('.ac-chip[data-mode=secretos]'); page.wait_for_timeout(300)
    check(page.locator('.ac-card.r-secret').count() >= 5, 'logros secretos ocultos (???)')
    click('.ac-chip[data-mode=rareza]'); page.wait_for_timeout(300)
    check(page.locator('.ac-sec').count() >= 3, 'agrupados por rareza')
    click('.ac-chip[data-mode=categoria]'); page.wait_for_timeout(300)
    check(page.locator('.ac-mastery').count() >= 5, 'por categoría, con Maestría por juego')
    page.screenshot(path=str(OUT / 'rw_1b_categoria.png'))
    page.select_option('.ac-select select', 'unlocked'); page.wait_for_timeout(300)
    check(page.locator('.ac-card.locked').count() == 0, 'filtro de estado: sólo desbloqueados')
    click('.ac-switch a[href="#/achievements/misiones"]'); page.wait_for_selector('.mx-tabs')
    page.wait_for_timeout(500); page.screenshot(path=str(OUT / 'rw_misiones.png'), full_page=True)
    check(page.locator('.mx-list .mx-row').count() == 3, 'misiones diarias: 3 filas')
    check(page.locator('.mx-feat').count() == 1, 'recompensa destacada')
    click('.mx-tab[data-mtab=semanales]'); page.wait_for_timeout(200)
    check(page.locator('.mx-list .mx-row').count() == 1, 'pestaña semanal')
    click('.mx-tab[data-mtab=especiales]'); page.wait_for_timeout(200)
    page.screenshot(path=str(OUT / 'rw_especiales.png'), full_page=True)
    check(page.locator('.mx-card').count() >= 2, 'pestaña de especiales')
    click('.mx-tab[data-mtab=diarias]'); page.wait_for_timeout(200)
    page.locator('.mx-go').first.click(); page.wait_for_timeout(400)
    check(page.evaluate("location.hash") == '#/library', '«Ir» lleva a la biblioteca')

    # Cosméticos: página propia con acceso en el menú lateral y en el de la cuenta
    check(page.locator('.sidebar [href="#/cosmetics"], #sidebar [href="#/cosmetics"], [data-route=cosmetics]').count() >= 1, 'acceso «Cosméticos» en el menú')
    click('#topbar-rombos'); page.wait_for_selector('.cos-page')
    check(page.locator('.rw-tab').count() == 2, 'Cosméticos: Tienda y Colección (sin pase)')
    check(page.locator('.rl.used .rl-list li.won').count() == 1, 'ruleta ya girada en la tienda')
    for tab in ['tienda', 'coleccion']:
        click(f'.rw-tab[data-tab={tab}]'); page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / f'rw_{tab}.png'), full_page=True)
    click('.rw-tab[data-tab=tienda]'); page.wait_for_timeout(200)
    check(page.locator('.rw-shop .rw-item').count() == page.evaluate(f"{R}.shopItems().length"), 'tienda: todo lo visible')
    click('[data-family=pet]'); page.wait_for_timeout(200)
    check(page.locator('.rw-shop .rw-item').count() == page.evaluate(f"{R}.shopItems().filter(c => /^pet-/.test(c.kind)).length"), 'tienda: filtro Nexito')
    click('.rw-tab[data-tab=coleccion]'); page.wait_for_timeout(200)
    click('[data-family=all]'); page.wait_for_timeout(200)
    owned = page.evaluate(f"{R}.data().cosmetics.owned.filter(id => {R}.item(id) && {R}.KINDS[{R}.item(id).kind]).length")
    check(page.locator('.rw-shop .rw-item[data-item]').count() == owned and page.locator('.rw-item.locked').count() == 0, f'colección: solo lo que se tiene ({owned})')
    page.goto(URL + '#/profile'); page.wait_for_timeout(400)
    click('[data-cos-tab=coleccion]'); page.wait_for_selector('.cos-page')
    check(page.locator('.rw-tab.active[data-tab=coleccion]').count() == 1, 'Perfil → Personalizar abre la Colección')

    page.goto(URL + '#/home'); page.wait_for_timeout(600)
    check(page.locator('.nh-goals').count() == 1, 'inicio: «Casi lo tienes» y misiones')
    page.screenshot(path=str(OUT / 'rw_home.png'), full_page=True)
    page.goto(URL + '#/profile'); page.wait_for_timeout(500)
    page.screenshot(path=str(OUT / 'rw_profile.png'), full_page=True)
    page.goto(URL + '#/rankings'); page.wait_for_timeout(600)
    click('.tab[data-tab=points]'); page.wait_for_timeout(300)
    check(page.locator('#rk-table [data-player]').count() >= 1, 'ranking por puntos de logro')
    click('#rk-table [data-player]'); page.wait_for_selector('.modal-overlay.active')
    check(page.locator('.rk-cmp-head').count() == 1, 'comparar logros con otro jugador')
    page.screenshot(path=str(OUT / 'rw_compare.png'))
    page.keyboard.press('Escape'); page.wait_for_timeout(300)

    # Celebración legendaria fuera de partida
    page.evaluate("Nexus.ui.celebrate.achievement(Nexus.services.achievements.get('collector'))")
    page.wait_for_timeout(900)
    check(page.locator('.rw-celebrate').count() == 1, 'celebración a pantalla completa (épico)')
    page.screenshot(path=str(OUT / 'rw_celebrate.png'))

    # Móvil sin scroll horizontal
    page.set_viewport_size({'width': 390, 'height': 800})
    for url in ['achievements', 'achievements/misiones']:
        page.goto(URL + '#/' + url); page.wait_for_timeout(500)
        w = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        check(w <= 1, f'móvil {url}: sin scroll horizontal')
        page.screenshot(path=str(OUT / f"rw_m_{url.replace('/', '_')}.png"), full_page=True)
    for route, tabs in [('cosmetics', ['tienda', 'coleccion'])]:
        page.goto(URL + '#/' + route); page.wait_for_timeout(500)
        for tab in tabs:
            click(f'.rw-tab[data-tab={tab}]'); page.wait_for_timeout(200)
            w = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            check(w <= 1, f'móvil {tab}: sin scroll horizontal')
    page.screenshot(path=str(OUT / 'rw_mobile.png'), full_page=True)

    check(not errs, 'sin errores de JS: ' + ' | '.join(errs[:3]))
    b.close()

print('\nRESULT:', 'OK' if not bad else 'FALLOS: ' + str(len(bad)))
sys.exit(1 if bad else 0)
