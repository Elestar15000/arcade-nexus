"""Nexito, la mascota de racha: la racha cuenta con sólo entrar en la web, se rompe si pasa un día sin entrar,
hitos (14 días = 400 Rombos), sin estados/necesidades/comida/escudos, logros secretos nuevos, limpieza de los datos
antiguos, migración de las rachas antiguas, Worker y la interfaz.
python3 tests/e2e_pet.py"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, toasts_passthrough, dev_admin
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = f'file://{ROOT}/index.html'
OUT = pathlib.Path('/tmp/shots'); OUT.mkdir(exist_ok=True)
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); (not c) and bad.append(m)

# Reloj simulado: T(d, h) = día d a la hora h, contado desde hoy.
JS = """
window.T = (d, h = 12) => { const x = new Date(); x.setHours(h, 0, 0, 0); x.setDate(x.getDate() + d); return x.getTime(); };
window.P = Nexus.services.pet;
window.st = () => JSON.parse(JSON.stringify(P.data().streak));
window.evs = []; ['pet:cared', 'pet:broken', 'pet:milestone'].forEach((n) => Nexus.bus.on(n, (e) => evs.push([n, e])));
"""

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 900}); page = ctx.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text and errs.append(m.text))
    toasts_passthrough(page)
    page.goto(URL); register(page, 'Cuidador')
    page.evaluate(JS)
    page.wait_for_timeout(300)

    # ── Entrar cuenta: el día de hoy ya suma ──
    s = page.evaluate("st()")
    check(s['count'] == 1 and s['last'] == page.evaluate("Nexus.util.dayKey()") and page.evaluate("P.data().caredDays") == 1, 'cuenta nueva: al entrar, la racha ya es 1')
    check(page.evaluate("P.visitedToday()"), 'hoy ya cuenta')
    check(page.evaluate("P.visit()") is None and page.evaluate("st().count") == 1, 'volver a entrar el mismo día no suma otra vez')
    check(page.evaluate("['feed', 'tick', 'mood', 'todo', 'buyShield', 'buyTreat', 'giveFood', 'onAllMissions', 'startVacation', 'onGame'].every((k) => typeof P[k] === 'undefined')"), 'sin comida, estados, escudos, rescate ni vacaciones')
    d = page.evaluate("P.data()")
    check(all(k not in d for k in ['needs', 'food', 'today', 'vacation', 'tick']) and 'shields' not in d['streak'] and 'danger' not in d['streak'], 'los datos de Nexito sólo guardan racha, hitos y ajustes')

    # ── Días seguidos e hito de 3 días ──
    bal = page.evaluate("Nexus.services.rewards.balance()")
    page.evaluate("P.visit(T(1)); P.visit(T(2))")
    s = page.evaluate("st()")
    check(s['count'] == 3 and s['best'] == 3, 'entrar tres días seguidos: racha 3')
    check(3 in s['milestones'] and page.evaluate("Nexus.services.rewards.balance()") >= bal + 60, 'hito de 3 días: 60 Rombos')
    check(page.evaluate("Nexus.services.achievements.isUnlocked('days_3')"), 'logro «Constancia» con la racha de Nexito')
    check(page.evaluate("P.data().caredDays") == 3, '3 días con Nexito')

    # ── Un día sin entrar: la racha se rompe (sin escudos ni rescate) ──
    page.evaluate("evs.length = 0; P.visit(T(4))")
    s = page.evaluate("st()")
    check(s['count'] == 1 and s['best'] == 3, 'un día sin entrar: la racha vuelve a 1 y se guarda la mejor')
    check(page.evaluate("evs.some(([n, e]) => n === 'pet:broken' && e.lost === 3)"), 'aviso de racha terminada')

    # ── Logros secretos nuevos ──
    page.evaluate("P.visit(T(5, 2))")
    check(page.evaluate("P.data().stats.nightVisits") == 1 and page.evaluate("Nexus.services.achievements.isUnlocked('sx_pet_night')"), 'logro secreto «Visita de medianoche» (entrar entre las 0:00 y las 5:00)')
    page.evaluate("for (let i = 0; i < 25; i++) P.poke()")
    check(page.evaluate("Nexus.services.achievements.isUnlocked('sx_pet_wake')"), 'logro secreto «Mimos» (tocar a Nexito 25 veces)')

    # ── Hitos: 14 días = 400 Rombos, sin repetirse ──
    page.evaluate("P.data().streak.milestones = []; Nexus.services.rewards.data().rombos = 0")
    page.evaluate("P._milestone(14)")
    check(page.evaluate("Nexus.services.rewards.balance()") == 400, 'hito de 14 días: 400 Rombos')
    page.evaluate("P._milestone(7)")
    check(page.evaluate("Nexus.services.rewards.owns('nx-bufanda')"), 'hito de 7 días: bufanda')
    page.evaluate("Nexus.services.rewards.data().rombos = 0; P._milestone(7); P._milestone(14)")
    check(page.evaluate("Nexus.services.rewards.balance()") == 0, 'un hito no se cobra dos veces')
    check(page.evaluate("P.MILESTONES.map((m) => m.days).join()") == '3,7,14,30,100,365' and page.evaluate("P.MILESTONES.every((m) => !m.shield)"), 'hitos: 3, 7, 14, 30, 100 y 365 días (ninguno da escudos)')

    # ── Limpieza de los datos de antes ──
    old = page.evaluate("""(() => { const raw = JSON.parse(JSON.stringify(Nexus.services.users.data()));
        Object.assign(raw.rewards.pet, { needs: { food: 3, fun: 4, rest: 5 }, food: { tarta: 2 }, today: { day: 'x' }, vacation: { from: '', to: '', year: '', used: 0 }, tick: 5 });
        Object.assign(raw.rewards.pet.streak, { shields: 2, danger: '2026-01-01', shieldLog: [] }); raw.rewards.pet.stats.fed = 9;
        return Nexus.schema.normalize(raw).rewards.pet; })()""")
    check(all(k not in old for k in ['needs', 'food', 'today', 'vacation', 'tick']) and 'shields' not in old['streak'] and 'danger' not in old['streak'] and 'fed' not in old['stats'], 'al cargar una cuenta antigua se borran necesidades, comida, escudos y rescate')

    # Vuelta a hoy (el servidor controla la racha: no se guarda un futuro simulado)
    page.evaluate("Object.assign(P.data().streak, { count: 1, best: 3, last: Nexus.util.dayKey() }); P.data().caredDays = 1")

    # ── Vestir y logro secreto ──
    # Se dan como lo haría el panel (en el servidor): uno dado sólo en el navegador lo descarta el servidor en el siguiente
    # guardado, y según cuándo llegue esa respuesta la prueba fallaba. Luego un guardado trae al cliente lo del servidor.
    page.evaluate("Nexus.services.users.saveData(); Nexus.services.users.flush()"); page.wait_for_timeout(300)
    for it in ['nx-gorra', 'nx-gafas-sol', 'nx-cupula-navidad']: dev_admin(page, '/api/admin/rewards', {'name': 'Cuidador', 'op': 'grant', 'id': it})
    page.evaluate("Nexus.services.users.saveData(); Nexus.services.users.flush()")
    page.wait_for_function("['nx-gorra', 'nx-gafas-sol', 'nx-cupula-navidad'].every((id) => Nexus.services.rewards.owns(id))", timeout=20000)
    page.evaluate("['pet-hat','nx-gorra','pet-glasses','nx-gafas-sol','pet-scarf','nx-bufanda','pet-dome','nx-cupula-navidad'].forEach((v, i, a) => { if (i % 2 === 0) P.equip(v, a[i + 1]); })")
    check(page.evaluate("Object.keys(P.SLOTS).join()") == 'pet-hat,pet-glasses,pet-scarf,pet-dome', 'Nexito: sombrero, accesorio, ropa y cúpula')
    check(page.evaluate("Object.values(P.outfit()).filter(Boolean).length") == 4, 'Nexito vestido con 4 prendas')
    check(page.evaluate("Nexus.services.achievements.isUnlocked('sx_pet_dress')"), 'logro secreto «De punta en blanco»')
    check(not page.evaluate("P.equip('pet-hat', 'nx-corona')"), 'no se equipa lo que no se tiene')

    # ── Nombre ──
    check(not page.evaluate("P.rename('x').ok"), 'nombre demasiado corto rechazado')
    check(page.evaluate("P.rename('Rombito').ok") and page.evaluate("P.name()") == 'Rombito', 'renombrar a Nexito')

    # ── Migración de las rachas antiguas ──
    mig = page.evaluate("""(() => { const d = Nexus.util.dayKey(), raw = JSON.parse(JSON.stringify(Nexus.services.users.data()));
        delete raw.rewards.pet; raw.meta.dayStreak = 6; raw.meta.bestDayStreak = 9; raw.meta.lastDay = d; raw.meta.daysPlayed = 40;
        raw.rewards.missions.streak.best = 7; const n = Nexus.schema.normalize(raw); return n.rewards.pet; })()""")
    check(mig['streak']['count'] == 6 and mig['streak']['best'] == 9, 'migración: racha de días 6 (mejor 9)')
    check(mig['caredDays'] == 40 and sorted(mig['streak']['milestones']) == [3, 7], 'migración: días jugados y premios ya cobrados')

    # ── Resumen público ──
    sm = page.evaluate("Nexus.backend && Nexus.backend.summarize ? null : null")
    lb = page.evaluate("Nexus.services.leaderboard.load().then(() => Nexus.services.leaderboard.byStreak().length)")
    check(lb >= 1, 'ranking de rachas de Nexito')

    # ── Interfaz ──
    # La racha la controla el servidor: un 12 puesto en el navegador lo corregiría el siguiente guardado. Se guarda lo
    # pendiente, se pone la racha sólo en la página (sin guardar) y se abre Nexito sin recargar.
    page.evaluate("async () => { Nexus.services.users.saveData(); await Nexus.services.users.flush(); }"); page.wait_for_timeout(300)
    page.evaluate("Nexus.services.pet.data().streak.count = 12; Nexus.services.pet.data().caredDays = 30; location.hash = '#/home'")
    page.wait_for_timeout(300)
    page.evaluate("location.hash = '#/pet'")
    page.wait_for_selector('.nxt-scene'); page.wait_for_timeout(500)

    def open_panel(name, sel):
        # Si llega una respuesta del servidor justo después del clic, la página se repinta y cierra el panel: se reintenta
        for _ in range(6):
            page.click(f'.nxt-act[data-panel={name}]')
            try: page.wait_for_selector(sel, timeout=4000); page.wait_for_timeout(300)
            except Exception: continue
            if page.locator(sel).count(): return
    page.screenshot(path=str(OUT / 'pet_1.png'))
    check(page.locator('.nxt-need').count() == 0 and page.locator('.nxt-act[data-panel=food]').count() == 0 and 'Escudo' not in page.inner_text('.nxt-page'), 'página: sin necesidades, comida ni escudos')
    check('Entrar en Nexus Arcade' in page.inner_text('.nxt-today') and page.locator('.nxt-today.done').count() == 1, 'página: hoy ya cuenta (con sólo entrar)')
    check('12' in page.inner_text('.nxt-streak'), 'página: racha actual visible')
    check(page.locator('.nav-item[data-route="pet"]').count() == 1, 'entrada «Nexito» en el menú')
    for (vw, vh) in [(1440, 900), (1366, 768), (1280, 720)]:
        page.set_viewport_size({'width': vw, 'height': vh}); page.wait_for_timeout(300)
        sc = page.evaluate("(() => { const c = Nexus.ui.router.container; return c.scrollHeight - c.clientHeight; })()")
        check(sc <= 1, f'página: cabe en {vw}×{vh} sin desplazarse (sobran {sc} px)')
    page.set_viewport_size({'width': 1366, 'height': 900})
    open_panel('dress', '.nxt-slot')
    check(page.locator('.nxt-slot').count() == 4, 'vestir: 4 huecos')
    page.click('.nxt-slot[data-slot=pet-dome]'); page.wait_for_selector('.nxt-slot.on[data-slot=pet-dome]')
    check(page.locator('.nxt-wear-it[data-wear=pet-dome]').count() >= 1, 'vestir: al elegir un hueco salen sus prendas')
    check(page.locator('.nxt-wear-it.locked').count() == 0 and page.locator('.nxt-wear-it[data-id=nx-corona]').count() == 0, 'vestir: solo lo que tiene')
    check(page.locator('.nxt-scene .nxp-snow').count() > 10, 'cúpula de Navidad con nieve')
    page.screenshot(path=str(OUT / 'pet_dress.png'), full_page=True)
    check(page.locator('.nxt-act[data-panel=evo]').count() == 0 and page.locator('.nxt-act[data-panel=rules]').count() == 1, 'sin panel de evolución')
    check(page.locator('.nxt-scene svg.nx-scene .nxp-face').count() == 0, 'sin caras de estado de ánimo')
    open_panel('rules', '.nxt-rules')
    check('sólo entrar' in page.inner_text('.nxt-rules'), 'cómo funciona: la racha cuenta con sólo entrar')
    page.click('.nxt-gear'); page.wait_for_selector('[data-hidden]'); page.wait_for_timeout(200)
    page.screenshot(path=str(OUT / 'pet_settings.png'), full_page=True)
    page.check('[data-hidden]'); page.wait_for_timeout(300)
    check(not page.locator('.nav-item[data-route="pet"]').is_visible(), 'ocultar a Nexito lo quita del menú')
    page.goto(URL + '#/home'); page.wait_for_timeout(500)
    check(page.locator('.nh-pet').count() == 0, 'oculto: sin tarjeta en Inicio')
    page.evaluate("P.setHidden(false)"); page.goto(URL + '#/stats'); page.goto(URL + '#/home'); page.wait_for_timeout(500)
    check(page.locator('.nh-pet').count() == 1, 'tarjeta de Nexito en Inicio')
    page.screenshot(path=str(OUT / 'pet_home.png'))

    # Modal de resultados: ya no hay línea de Nexito (ni merienda)
    page.evaluate("""(() => { const r = Nexus.services.progress.recordGame({ game: 'snake', mode: 'classic', won: false, endless: true, score: 50, time: 30, xp: 10 });
        Nexus.ui.modal.resultModal({ title: 'Fin', result: r, game: 'snake' }); })()""")
    page.wait_for_selector('.modal-overlay.active'); page.wait_for_timeout(300)
    check(page.locator('.modal-pet').count() == 0 and page.locator('[data-pet-snack]').count() == 0, 'resultados: sin merienda ni línea de Nexito')
    page.keyboard.press('Escape'); page.wait_for_timeout(300)

    # Ajustes generales
    page.goto(URL + '#/settings'); page.wait_for_timeout(400)
    check(page.locator('#st-pet-show').count() == 0 and page.locator('.page-settings .section').count() == 2, 'ajustes: solo sonido y modos BETA (Nexito se ajusta en su página)')
    page.click('#topbar-user-btn'); page.wait_for_timeout(150)
    check(page.locator('#topbar-menu a[href="#/pet"]').count() == 0 and page.locator('#topbar-menu a[href="#/stats"]').count() == 1, 'menú de usuario: estadísticas sí, Nexito no')
    check(page.locator('#sidebar a[href="#/pet"]').count() == 1 and page.locator('#sidebar a[href="#/stats"]').count() == 0, 'barra de navegación: Nexito sí, estadísticas no')
    page.keyboard.press('Escape')

    check(page.evaluate("typeof Nexus.ui.nexito.evolveOverlay") == 'undefined', 'sin celebración de evolución')
    page.goto(URL + '#/home'); page.wait_for_timeout(300)

    # Persistencia
    c = page.evaluate("st().count")
    page.reload(); page.wait_for_selector('#shell:not([hidden])')
    check(page.evaluate("Nexus.services.pet.streak().count") == c and page.evaluate("Nexus.services.pet.name()") == 'Rombito', 'Nexito persiste tras recargar')

    # Móvil
    page.set_viewport_size({'width': 390, 'height': 844})
    page.goto(URL + '#/pet'); page.wait_for_timeout(600)
    w = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    check(w <= 1, 'móvil: sin scroll horizontal')
    page.screenshot(path=str(OUT / 'pet_mobile.png'), full_page=True)

    check(not errs, 'sin errores de JS: ' + ' | '.join(errs[:3]))
    b.close()

print('\nRESULT:', 'OK' if not bad else 'FALLOS: ' + str(len(bad)))
sys.exit(1 if bad else 0)
