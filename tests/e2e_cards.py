"""Brisca, Guiñote y Chinchón: contra la máquina y online (mesas de 2 y de 4 navegadores con bots en los huecos,
información oculta, sustitución por bot de quien se va, vuelta a la mesa). Arranca dos brokers MQTT locales.
python3 tests/e2e_cards.py"""
import pathlib, subprocess, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, local_mode
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path('/tmp/shots'); SHOTS.mkdir(exist_ok=True)
PORTS = (18871, 18872)
BROKERS = [f'ws://localhost:{p}' for p in PORTS]
URL = f'file://{ROOT}/index.html'
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m, flush=True); (not c) and bad.append(m)

HOOK = """() => {
  Nexus.games.cards.TableSession.speed = 0.06;
  for (const id of ['brisca', 'guinote', 'chinchon']) { const g = Nexus.games.registry.get(id); const m = g.mount; g.mount = (r) => (window.__g = m(r)); }
  const CH = Nexus.games.cardRules.chinchon;
  window.__autoOn = (on) => { clearInterval(window.__auto); if (!on) return; window.__auto = setInterval(() => {
    const g = window.__g; if (!g || !g.v || g.state !== 'playing') return;
    const v = g.v; if (v.turn !== v.me) return;
    const q = (s) => document.querySelector(s);
    if (v.game === 'chinchon') {
      if (v.phase === 'ligar') { if (v.lig && !v.lig.done) { const b = [...document.querySelectorAll('#cg-actions [data-act]')].find(x => x.dataset.act.includes('ligarAuto')); if (b) b.click(); } return; }
      if (v.canDraw) { const b = q('.cg-pile.can'); if (b) b.click(); return; }
      if (v.phase !== 'discard') return;
      if (v.can25) { const b = [...document.querySelectorAll('#cg-actions [data-act]')].find(x => x.dataset.act.includes('close25')); if (b) { b.click(); return; } }
      if (v.closeWith.length) { if (!g.ui.close) { q('#cg-actions [data-ui=close]').click(); return; } q(`#cg-hand [data-card="${v.closeWith[0]}"]`).click(); return; }
      const loose = v.loose.filter(c => c !== v.took).sort((a, b) => CH.value(b) - CH.value(a));
      const el = loose.length ? q(`#cg-hand [data-card="${loose[0]}"]`) : q('#cg-hand .pc.playable');
      if (el) el.click();
      return;
    }
    const btn = q('#cg-actions [data-act]'); if (btn && Math.random() < 0.6) { btn.click(); return; }
    const cs = document.querySelectorAll('#cg-hand .pc.playable'); if (cs.length) cs[Math.floor(Math.random() * cs.length)].click();
  }, 90); };
}"""
brokers = [subprocess.Popen(['node', str(ROOT / 'tests/mqtt_test_broker.mjs'), str(p)], stdout=subprocess.DEVNULL) for p in PORTS]
time.sleep(0.6)

def player(browser, name, errs, relay=False, mobile=False):
    ctx = browser.new_context(**({'viewport': {'width': 390, 'height': 840}, 'has_touch': True, 'is_mobile': True} if mobile else {'viewport': {'width': 1366, 'height': 860}}))
    page = ctx.new_page()
    page.on('pageerror', lambda e: errs.append(f'{name}: {e}'))
    page.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text and errs.append(f'{name}: {m.text}'))
    local_mode(page, BROKERS, relay)
    page.goto(URL); register(page, name, 'secreta1')
    page.evaluate(HOOK)
    return page

def open_game(page, gid):
    if page.evaluate('location.hash').startswith('#/game/'): page.goto(URL + '#/home'); page.wait_for_timeout(150)
    page.goto(URL + f'#/game/{gid}'); page.wait_for_timeout(400)

def wait_over(page, timeout=120000):
    page.wait_for_function('window.__g && window.__g.state === "over"', timeout=timeout)

try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--disable-features=WebRtcHideLocalIpsWithMdns'])
        errs = []
        A = player(b, 'Ana', errs)
        A.goto(URL + '#/library'); A.wait_for_timeout(300)
        for gid in ('brisca', 'guinote', 'chinchon'):
            check(A.locator(f'a.game-card[href="#/game/{gid}"]').count() == 1, f'{gid} en la biblioteca')

        # ═════════ BRISCA contra la máquina ═════════
        open_game(A, 'brisca')
        check(A.locator('.cg-choice').count() == 2, 'brisca: menú con máquina / online')
        A.click('[data-do=go-cpu]'); A.click('[data-do=start]')
        A.wait_for_selector('#cg-hand .pc', timeout=4000)
        v = A.evaluate('__g.v')
        check(v['n'] == 2 and len(v['hand']) == 3, 'brisca: 2 jugadores, 3 cartas en mano')
        check(v['pts'] is None and '¿?' in A.inner_text('#cg-score'), 'brisca: los puntos no se ven durante la mano')
        check(A.locator('.cg-stock .cg-muestra').count() == 1, 'brisca: muestra visible bajo el mazo')
        check('hands' not in v and all('count' in pl for pl in v['players']), 'brisca: la vista no incluye las manos ajenas')
        A.screenshot(path=str(SHOTS / 'cards_brisca.png'))
        A.evaluate('__autoOn(true)')
        wait_over(A, 90000)
        A.wait_for_selector('.modal-result, .modal', timeout=6000)
        v = A.evaluate('__g.v')
        check(sum(v['pts']) == 120, f'brisca: se reparten los 120 puntos ({v["pts"]})')
        check(max(v['games']) == 2, f'brisca: partido al mejor de 3 ({v["games"]})')
        A.screenshot(path=str(SHOTS / 'cards_brisca_end.png'))
        A.evaluate('__autoOn(false)')

        # ═════════ GUIÑOTE contra la máquina: ordenar la mano y malas/buenas ═════════
        open_game(A, 'guinote')
        A.click('[data-do=go-cpu]')
        A.wait_for_selector('#cg-hand .pc', timeout=4000)
        A.wait_for_function("document.querySelectorAll('#cg-hand .pc').length === 6 && !document.querySelector('#cg-hand .pc.deal')", timeout=6000)
        check(A.locator('#cg-handtools:not([hidden])').count() == 1, 'guiñote: herramientas para ordenar la mano')
        check('malas' in A.inner_text('#cg-score').lower(), 'guiñote: el marcador cuenta malas')
        before = A.eval_on_selector_all('#cg-hand .pc', 'els => els.map(e => e.dataset.card)')
        A.wait_for_timeout(400)
        r0, r5 = A.evaluate("(() => { const c = [...document.querySelectorAll('#cg-hand .pc')]; const b = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }; return [b(c[0]), b(c[5])]; })()")
        before = A.eval_on_selector_all('#cg-hand .pc', 'els => els.map(e => e.dataset.card)')
        A.mouse.move(r0['x'] + r0['width'] / 2, r0['y'] + r0['height'] / 2); A.mouse.down()
        for k in range(1, 11): A.mouse.move(r0['x'] + (r5['x'] + r5['width'] - r0['x']) * k / 10, r0['y'] + r0['height'] / 2)
        A.mouse.up(); A.wait_for_timeout(150)
        after = A.eval_on_selector_all('#cg-hand .pc', 'els => els.map(e => e.dataset.card)')
        check(after[-1] == before[0] and sorted(after) == sorted(before), f'guiñote: arrastrar mueve la carta al final ({before[0]})')
        check(A.evaluate('__g.v.hand.length') == 6 and A.evaluate('__g.v.trick.filter(t => t.s === 0).length') == 0, 'guiñote: arrastrar no juega la carta')
        A.click('#cg-handtools [data-sort=value]'); A.wait_for_timeout(100)
        byval = A.eval_on_selector_all('#cg-hand .pc', 'els => els.map(e => e.dataset.card)')
        check(sorted(byval) == sorted(before) and A.locator('#cg-handtools [data-sort=value].on').count() == 1, 'guiñote: ordenar por valor')
        A.evaluate('__autoOn(true)')
        wait_over(A, 240000)
        sc = A.evaluate('__g.v.score'); w = A.evaluate('__g.v.over.winners[0] % 2')
        txt = A.evaluate('__g.v.over.text')
        # el jugador automático pulsa al azar: puede declarar «¡Fuera!» antes de tiempo, y entonces gana la otra pareja sin llegar a 50
        if 'mal declarado' in txt: check(f"Gana la pareja {'AB'[w]}" in txt, f'guiñote: «¡Fuera!» mal declarado, gana la otra pareja ({txt})')
        else: check(sc[w] > 100 and f'{sc[w] - 50} buenas' in txt and sc[w] <= 250, f'guiñote: la pareja ganadora pasa de 50 buenas y el marcador coincide ({sc})')
        A.wait_for_selector('.modal', timeout=6000)
        A.screenshot(path=str(SHOTS / 'cards_guinote_end_cpu.png'))
        check('buenas' in A.inner_text('#cg-score').lower(), 'guiñote: el marcador muestra las buenas')
        A.evaluate('__autoOn(false)')

        # ═════════ CHINCHÓN contra la máquina (3 jugadores) ═════════
        open_game(A, 'chinchon')
        A.click('[data-do=go-cpu]')
        A.click('[data-players="3"]'); A.click('[data-do=start]')
        A.wait_for_selector('#cg-hand .pc', timeout=4000)
        v = A.evaluate('__g.v')
        check(v['n'] == 3 and len(v['hand']) == 7, 'chinchón: 3 jugadores, 7 cartas')
        check(A.locator('.cg-seat:not([hidden])').count() == 3, 'chinchón: 3 asientos en la mesa')
        # Robar y descartar a mano una vez
        A.wait_for_function('__g.v.turn === __g.v.me', timeout=15000)
        A.click('.cg-pile.can >> nth=0')
        A.wait_for_function('__g.v.phase === "discard"', timeout=3000)
        check(len(A.evaluate('__g.v.hand')) == 8, 'chinchón: tras robar tengo 8 cartas')
        check(A.locator('#cg-hand .pc.new').count() == 1, 'chinchón: la carta robada sale resaltada')
        check(A.locator('.ch-discard .ch-fan .pc').count() >= 1 and A.locator('.ch-lastdraw').count() == 1, 'chinchón: montón con las últimas cartas y aviso de dónde se robó')
        check(A.locator('#cg-hand .cg-meld').count() == 0 and A.locator('#cg-handtools').is_visible(), 'chinchón: la mano no se agrupa sola y se puede ordenar a mano')
        order = A.evaluate("[...document.querySelectorAll('#cg-hand .pc[data-card]')].map(x => x.dataset.card)")
        A.click('#cg-handtools [data-sort=value]'); A.wait_for_timeout(100)
        o2 = A.evaluate("[...document.querySelectorAll('#cg-hand .pc[data-card]')].map(x => x.dataset.card)")
        check(sorted(o2) == sorted(order) and A.evaluate('__g.sortMode') is None, 'chinchón: «Ordenar por número» es puntual (luego mueves libremente)')
        A.screenshot(path=str(SHOTS / 'cards_chinchon.png'))
        A.click('#cg-hand .pc.playable >> nth=0')
        A.wait_for_function('__g.v.turn !== __g.v.me || __g.v.phase === "draw"', timeout=3000)
        check(len(A.evaluate('__g.v.hand')) == 7, 'chinchón: tras descartar vuelvo a 7')
        # Con el juego automático el recuento puede durar poco en pantalla (en máquinas lentas, menos de lo que tarda
        # en comprobarse): un observador apunta si llegó a mostrarse
        A.evaluate("() => { window.__sawRound = false; new MutationObserver(() => { if (document.querySelector('.cg-round')) window.__sawRound = true; }).observe(document.body, { childList: true, subtree: true }); }")
        A.evaluate('__autoOn(true)')
        A.wait_for_function('window.__sawRound || __g.v.over', timeout=60000)
        A.screenshot(path=str(SHOTS / 'cards_chinchon_round.png'))
        check(A.evaluate('window.__sawRound'), 'chinchón: se muestra el recuento de la ronda')
        A.wait_for_function('__g.v.history.length >= 1', timeout=20000)
        check(A.locator('#cg-score .ch-sum tbody tr').count() >= 1 and A.locator('#cg-score .ch-sum tfoot').count() == 1, 'chinchón: marcador como una suma por rondas con total')
        wait_over(A, 240000)
        v = A.evaluate('__g.v')
        check(len(v['over']['winners']) == 1, f'chinchón: hay un ganador ({v["over"]["text"]})')
        A.evaluate('__autoOn(false)')

        # ═════════ GUIÑOTE online: 3 personas + 1 bot ═════════
        B = player(b, 'Beto', errs, relay=True)
        C = player(b, 'Carla', errs, mobile=True)
        for P in (A, B, C): open_game(P, 'guinote')
        for P in (A, B, C): P.click('[data-do=go-online]')
        A.wait_for_selector('.ol-status[data-state=online]', timeout=8000)
        A.click('[data-ol-do=create]'); A.wait_for_selector('.ol-code-big', timeout=8000)
        code = A.evaluate('__g.lobby.net.code')
        B.fill('.ol-code-input', code); B.click('.ol-join-form button[type=submit]')
        C.wait_for_selector(f'[data-ol-do=join][data-code="{code}"]', timeout=8000)
        check('1/4' in C.inner_text('.ol-rooms') or '2/4' in C.inner_text('.ol-rooms'), 'guiñote: el buscador muestra ocupación de la mesa')
        C.click(f'[data-ol-do=join][data-code="{code}"]')
        A.wait_for_function('document.querySelectorAll(".cg-seat-item.guest").length === 2', timeout=20000)
        B.wait_for_function('document.querySelectorAll(".cg-seat-item").length === 4', timeout=6000)
        check(A.locator('.cg-seat-item.bot').count() == 1, 'guiñote: el hueco libre lo ocupa un bot')
        check('Carla' in C.inner_text('.cg-teams') and 'Beto' in C.inner_text('.cg-teams'), 'guiñote: los invitados ven la lista de asientos')
        # El anfitrión elige parejas: cambia a Beto (asiento 2) por Carla (asiento 3) → Ana y Beto juntos
        check(A.locator('.cg-team').count() == 2 and A.locator('.cg-swap').count() == 4, 'guiñote: la sala muestra las dos parejas con botones para cambiarlas')
        check(B.locator('.cg-swap').count() == 0, 'guiñote: sólo el anfitrión puede cambiar las parejas')
        A.click('.cg-swap[data-i="1"]'); check(A.locator('.cg-seat-item.picked').count() == 1, 'guiñote: elegir un jugador para cambiarlo')
        A.click('.cg-swap[data-i="2"]')
        team_a = A.inner_text('.cg-team-A')
        check('Ana' in team_a and 'Beto' in team_a and 'Carla' in A.inner_text('.cg-team-B'), 'guiñote: el anfitrión cambia las parejas')
        B.wait_for_function("document.querySelector('.cg-team-A') && document.querySelector('.cg-team-A').innerText.includes('Beto')", timeout=6000)
        check('Ana' in B.inner_text('.cg-team-A'), 'guiñote: los invitados ven las parejas elegidas')
        A.click('[data-ol-do=shuffle]'); A.wait_for_timeout(100)
        check(A.locator('.cg-seat-item').count() == 4, 'guiñote: parejas al azar mantiene a los 4')
        # deja las parejas Ana+Beto / Carla+bot de forma determinista
        A.evaluate("(() => { const l = __g.lobby; const keys = l.seatList().map(s => s.key); const by = (k) => keys.find(x => x === k) ; const g = keys.filter(k => k.startsWith('g:')); const bot = keys.find(k => k.startsWith('b:')); const names = Object.fromEntries(l.seatList().map(s => [s.key, s.name])); const beto = g.find(k => names[k] === 'Beto'), carla = g.find(k => names[k] === 'Carla'); l.order = ['host', carla, beto, bot]; l.sendRoom(); l.showRoom(); })()")
        A.screenshot(path=str(SHOTS / 'cards_guinote_room.png'))
        A.click('[data-ol-do=start]')
        for P in (A, B, C): P.wait_for_selector('#cg-hand .pc', timeout=8000)
        vb = B.evaluate('__g.v'); vc = C.evaluate('__g.v')
        check(vb['me'] == 2 and vc['me'] == 1 and len(vb['hand']) == 6, 'guiñote: cada invitado recibe el asiento que eligió el anfitrión y 6 cartas')
        check(not set(vb['hand']) & set(vc['hand']) and not set(vb['hand']) & set(A.evaluate('__g.v.hand')), 'guiñote: manos distintas y ocultas')
        check(C.locator('.cg-seat.mate').count() == 1, 'guiñote: se marca al compañero')
        check('Ana' in B.inner_text('.cg-seat.mate'), 'guiñote: Beto juega en pareja con Ana, como eligió el anfitrión')
        C.screenshot(path=str(SHOTS / 'cards_guinote_mobile.png'))
        for P in (A, B, C): P.evaluate('__autoOn(true)')
        A.wait_for_function('__g.v.handNo > 1 || __g.v.over || __g.v.deck < 10', timeout=60000)
        # Carla se va: la sustituye un bot y la partida sigue
        C.evaluate('__autoOn(false)'); C.context.close()
        A.wait_for_function('__g.pub[1].bot === true', timeout=15000)
        check(True, 'guiñote: quien se va es sustituido por un bot')
        wait_over(A, 240000); wait_over(B, 20000)
        check(A.evaluate('__g.v.over.text') == B.evaluate('__g.v.over.text'), 'guiñote: el resultado coincide en anfitrión e invitado')
        A.wait_for_selector('.modal button:has-text("Volver a la mesa")', timeout=8000)
        A.screenshot(path=str(SHOTS / 'cards_guinote_end.png'))
        A.click('.modal button:has-text("Volver a la mesa")')
        A.wait_for_selector('.cg-seats-list', timeout=6000)
        B.click('.modal button:has-text("Volver a la mesa")')
        B.wait_for_selector('.cg-seats-list', timeout=6000)
        check(A.locator('.cg-seat-item.guest').count() == 1, 'guiñote: tras la partida vuelven a la mesa los que siguen')
        for P in (A, B): P.evaluate('__autoOn(false)')
        A.click('[data-ol-do=cancel]')
        B.wait_for_selector('.ol-error, .ol-join-form', timeout=10000)
        check(True, 'guiñote: cerrar la mesa devuelve al invitado al vestíbulo')

        # ═════════ BRISCA online 1 contra 1 (con relevo) ═════════
        for P in (A, B): open_game(P, 'brisca'); P.click('[data-do=go-online]')
        A.wait_for_selector('.ol-status[data-state=online]', timeout=8000)
        A.click('[data-ol-do=create]'); A.wait_for_selector('.ol-code-big', timeout=8000)
        code = A.evaluate('__g.lobby.net.code')
        B.fill('.ol-code-input', code); B.click('.ol-join-form button[type=submit]')
        A.wait_for_function('document.querySelectorAll(".cg-seat-item.guest").length === 1', timeout=20000)
        check(A.locator('.ol-seg [data-n]').count() == 3, 'brisca online: mesa de 2 a 4 (con 4, por parejas)')
        A.click('[data-ol-do=start]')
        for P in (A, B): P.wait_for_selector('#cg-hand .pc', timeout=8000)
        # Jugada ilegal del invitado (fuera de turno) se rechaza
        t = A.evaluate('__g.v.turn')
        if t == 0:
            B.evaluate("__g.lobby.send({ type: 'play', card: __g.v.hand[0] })"); B.wait_for_timeout(400)
            check(A.evaluate('__g.v.trick.length') == 0, 'brisca online: el anfitrión rechaza jugadas fuera de turno')
        for P in (A, B): P.evaluate('__autoOn(true)')
        wait_over(A, 120000); wait_over(B, 20000)
        va, vb = A.evaluate('__g.v'), B.evaluate('__g.v')
        check(va['pts'] == vb['pts'][::-1] or va['pts'] == vb['pts'], 'brisca online: mismos puntos en los dos navegadores')
        won_a = 0 in va['over']['winners']; won_b = 1 in vb['over']['winners']
        check(va['over']['draw'] or won_a != won_b, 'brisca online: un ganador y un perdedor')
        A.wait_for_timeout(1600)

        # Logros registrados
        ids = A.evaluate("Nexus.services.achievements.all ? Nexus.services.achievements.all().map(a => a.id) : []")
        if ids: check(all(x in ids for x in ('br_first', 'gu_40', 'ch_chinchon')), 'logros de cartas registrados')
        dup = A.evaluate("Nexus.services.achievements.get('cn_first') && Nexus.services.achievements.get('cn_first').game === 'chinchon' && Nexus.services.achievements.get('ch_first').game === 'chess'")
        check(dup, 'Chinchón y Ajedrez no comparten ids de logros (cn_* / ch_*)')
        check(not errs, 'sin errores de JavaScript' + (': ' + ' | '.join(errs[:5]) if errs else ''))
        b.close()
finally:
    for br in brokers: br.terminate()

print('\nRESULT:', 'OK' if not bad else f'{len(bad)} FAIL(S)')
sys.exit(1 if bad else 0)
