"""Fase 4: el servidor es la única fuente de verdad del progreso. Cambiar los datos desde la consola no altera lo
guardado ni el ranking; las partidas se cuentan con game.start / game.finish (también si se juegan sin conexión).
python3 tests/e2e_authority.py"""
import sys, pathlib, json
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, dev_admin
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = f'file://{ROOT}/index.html'
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); (not c) and bad.append(m)

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 860}); page = ctx.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    calls = []
    page.on('request', lambda r: '/app/' in r.url and r.method != 'GET' and calls.append(r.url.split('/app/')[1]))
    page.goto(URL); register(page, 'Honesto')
    server = lambda: dev_admin(page, '/api/admin/user?name=honesto', method='GET')

    # Una partida «de verdad»: la web la enseña al momento y el servidor la cuenta
    page.goto(URL + '#/game/snake'); page.wait_for_timeout(800)
    r = page.evaluate("Nexus.services.progress.recordGame({ game: 'snake', mode: 'classic', won: false, endless: true, score: 300, time: 25 })")
    check(r['xp'] >= 30, f"la web enseña el resultado al momento ({r['xp']} XP)")
    page.wait_for_function("Nexus.services.users._outbox.length === 0", timeout=15000)
    s = server()
    check(s['data']['stats']['snake']['bestScore'] == 300 and s['data']['xp']['total'] >= 30, 'el servidor la ha contado (game.finish)')
    check('game/start' in calls and 'game/finish' in calls and 'data' not in calls, 'comandos game.start + game.finish (ya no se envía PUT /data)')

    # Una partida = un guardado: misiones, Nexito y Rombos viajan con game.finish (no hay un PUT /state aparte)
    page.wait_for_timeout(3000); calls.clear()
    page.evaluate("Nexus.services.progress.recordGame({ game: 'snake', mode: 'classic', won: false, endless: true, score: 100, time: 10 })")
    page.wait_for_timeout(3500)
    check(calls.count('game/finish') == 1 and 'state' not in calls, 'una partida = un comando (lleva también el estado del jugador): ' + ', '.join(calls))

    # Trampa desde la consola: subir las marcas y la XP y forzar un guardado
    page.evaluate("""() => { const d = Nexus.services.users.data(); d.stats.snake.bestScore = 999999; d.xp.total = 1e6; d.xp.level = 99;
        d.achievements.wins_100 = Date.now(); Nexus.services.users.saveData(); return Nexus.services.users.flush(); }""")
    page.wait_for_timeout(500)
    s = server()
    check(s['data']['stats']['snake']['bestScore'] == 300 and s['data']['xp']['level'] < 10 and 'wins_100' not in s['data']['achievements'], 'cambiar los datos desde la consola no cambia lo guardado')
    lb = page.evaluate("fetch(Nexus.backend.base + '/leaderboard').then((r) => r.json())")
    me = next(x for x in lb['players'] if x['name'] == 'Honesto')
    check(me['stats']['snake']['bestScore'] == 300 and me['level'] < 10, 'ni el ranking')
    page.reload(); page.wait_for_selector('#shell:not([hidden])'); page.wait_for_timeout(1500)
    check(page.evaluate("Nexus.services.users.data().stats.snake.bestScore") == 300, 'al recargar, la web vuelve a lo que dice el servidor')

    # Sin conexión: la partida espera en la cola y se cuenta al volver
    ctx.set_offline(True)
    page.evaluate("Nexus.services.progress.recordGame({ game: 'tetris', mode: 'normal', won: true, score: 1200, time: 60 })")
    page.wait_for_timeout(800)
    check(page.evaluate("Nexus.services.users._outbox.length") == 1, 'sin conexión, la partida queda en la cola')
    ctx.set_offline(False)
    page.evaluate("Nexus.services.users.sendOutbox()")
    page.wait_for_function("Nexus.services.users._outbox.length === 0", timeout=15000)
    check(server()['data']['stats'].get('tetris', {}).get('wins') == 1, 'al volver la conexión, el servidor la cuenta')

    # Reiniciar el progreso lo hace el servidor (los Rombos se conservan)
    rombos = server()['rewards']['rombos']
    page.evaluate("Nexus.services.users.resetProgress()"); page.wait_for_timeout(1500)
    s = server()
    check(s['data']['xp']['total'] == 0 and not s['data']['stats'] and s['rewards']['rombos'] == rombos, 'reiniciar el progreso: en el servidor, conservando los Rombos')
    check(not errs, 'sin errores de JS: ' + ' | '.join(errs[:3]))
    b.close()

print('\nRESULT:', 'OK' if not bad else 'FALLOS: ' + str(len(bad)))
sys.exit(1 if bad else 0)
