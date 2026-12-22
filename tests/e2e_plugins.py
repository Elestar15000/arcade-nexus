"""Juegos como plugins (fase 5b): cada juego se descarga al abrirlo y se monta sin errores, sin precarga (como en uso
normal: las demás pruebas, con NEXUS_DEBUG, traen el código de todos al arrancar).   python3 tests/e2e_plugins.py"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
errors = []
def check(cond, msg):
    print(('PASS ' if cond else 'FAIL ') + msg)
    if not cond: errors.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    cx = b.new_context(viewport={'width': 1366, 'height': 860})
    cx.add_init_script('window.NEXUS_LAZY = true;')
    pg = cx.new_page()
    pg.goto('file://' + str(ROOT / 'index.html')); pg.wait_for_selector('#auth-screen:not([hidden])')
    register(pg, 'Plugins', 'abcd12'); pg.wait_for_timeout(300)
    ids = pg.evaluate("Nexus.games.registry.available().map(g => g.id)")
    check(len(ids) >= 23 and not pg.evaluate("Nexus.games.registry.available().some(g => g.loaded)"), f'{len(ids)} fichas de juego y ningún código cargado al entrar')
    base = pg.url.split('#')[0]
    for gid in ids:
        q = cx.new_page(); errs = []                    # página nueva: nada cargado de antes
        q.on('pageerror', lambda e, errs=errs: errs.append(str(e)))
        q.goto(base + '#/game/' + gid)
        try:
            q.wait_for_selector('.page-game .game', timeout=15000)
            ok = q.evaluate("(id) => Nexus.games.registry.get(id).loaded && Nexus.controllers.game.current && Nexus.controllers.game.current.id === id", gid)
        except Exception:
            ok = False; errs.append('no se monta')
        check(ok and not errs, f'{gid}: se descarga al abrirlo y se monta' + (' — ' + '; '.join(errs[:2]) if errs else ''))
        q.close()
    b.close()
print('\nRESULT:', 'OK' if not errors else f'{len(errors)} FALLOS')
sys.exit(1 if errors else 0)
