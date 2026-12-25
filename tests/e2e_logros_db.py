"""Logros de la base de datos (los edita el panel: achievements/catalog.json, llegan en el catálogo):
cambios sobre los del código (texto, rareza, recompensa a medida con cosméticos), desactivados, logros nuevos con regla
(«en una partida» N veces y «acumulado») y que quien ya tenía un logro no lo vuelva a conseguir.
python3 tests/e2e_logros_db.py"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from helpers import register, fixed_clock, toasts_passthrough
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = f'file://{ROOT}/index.html'
OUT = pathlib.Path('/tmp/shots'); OUT.mkdir(exist_ok=True)
bad = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); (not c) and bad.append(m)

A, R = 'Nexus.services.achievements', 'Nexus.services.rewards'
PLAY = "(o) => Nexus.services.progress.recordGame(Object.assign({game:'snake',mode:'classic',won:false,endless:true,score:120,time:40,xp:20}, o||{}))"
# Lista como la guarda el panel: los del código (con cambios) y dos nuevos con regla
APPLY = """(extra) => {
  const A = Nexus.services.achievements;
  A.applyDb([]);
  const list = A.all().map((d, i) => ({ id: d.id, game: d.game, name: d.name, desc: d.desc, icon: d.icon, rarity: d.rarity, order: i, reward: { items: [] } }));
  const one = (id) => list.find((x) => x.id === id);
  Object.assign(one('games_10'), { name: 'Diez partidas', rarity: 'legendary', reward: { rombos: 777, items: ['t-muy-bueno', 'bn-comunidad'] } });
  one('level_5').disabled = true;
  list.push({ id: 'x_snake_200', game: 'snake', name: 'Serpiente fina', desc: 'Haz 200 puntos en Snake 2 veces.', icon: '🐍', rarity: 'epic', order: 999,
    reward: { rombos: 99, items: ['fr-neon'] }, rule: { kind: 'match', game: 'snake', mode: 'any', result: 'any', conds: [{ f: 'score', op: '>=', v: 200 }], times: 2 }, custom: true });
  list.push({ id: 'x_partidas_3', game: 'general', name: 'Tres partidas', desc: 'Juega 3 partidas.', icon: '🎮', rarity: 'rare', order: 1000,
    reward: { rombos: 5, items: [] }, rule: { kind: 'total', metric: 'played', game: 'any', mode: 'any', op: '>=', target: 3 }, custom: true });
  for (const x of extra || []) list.push(x);
  A.applyDb(list);
  return list.length;
}"""

with sync_playwright() as p:
    b = p.chromium.launch(); page = b.new_page(viewport={'width': 1366, 'height': 860}); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text and errs.append(m.text))
    fixed_clock(page, '2026-12-02T10:00:00')    # miércoles: sin fin de semana doble
    toasts_passthrough(page)
    page.goto(URL); register(page, 'Logrero')
    n_code = page.evaluate(f"{A}.all().length")
    # Quien ya tenía un logro del código lo conserva con el mismo id (no le vuelve a salir)
    page.evaluate(f"(() => {{ Nexus.services.users.data().achievements.first_game = Date.now() - 864e5; }})()")
    n = page.evaluate(APPLY, [])
    check(n == n_code + 2, f'catálogo de la base de datos aplicado ({n})')
    d = page.evaluate(f"(() => {{ const d = {A}.get('games_10'); return {{ name: d.name, rarity: d.rarity, rombos: d.rombos, items: d.items, xp: d.xp }}; }})()")
    check(d['name'] == 'Diez partidas' and d['rarity'] == 'legendary' and d['xp'] == 300 and d['rombos'] == 777 and d['items'] == ['t-muy-bueno', 'bn-comunidad'], f'cambios del panel sobre un logro del código: {d}')
    check(page.evaluate(f"!{A}.all().some(d => d.id === 'level_5') && !{A}.visible().some(d => d.id === 'level_5')"), 'un logro desactivado no se ve ni se consigue')
    check(page.evaluate(f"!!{A}.get('x_snake_200') && {A}.get('x_snake_200').custom && {A}.isCode('games_10') && !{A}.isCode('x_snake_200')"), 'logros nuevos del panel junto a los del código')

    # Regla «en una partida» 2 veces: cuenta las partidas que cumplen y luego se consigue (sólo una vez)
    r1 = page.evaluate(PLAY, {'score': 250})
    check(not any(u['id'] == 'x_snake_200' for u in r1['unlocked']) and page.evaluate(f"{R}.data().achCount.x_snake_200") == 1, 'regla N veces: la primera partida cuenta 1')
    page.evaluate(PLAY, {'score': 50})
    check(page.evaluate(f"{R}.data().achCount.x_snake_200") == 1, 'una partida que no cumple no cuenta')
    prog = page.evaluate(f"{A}.progressOf({A}.get('x_snake_200'))")
    check(prog and prog['value'] == 1 and prog['target'] == 2, 'barra de progreso de la regla (1/2)')
    r3 = page.evaluate(PLAY, {'score': 300})
    check(any(u['id'] == 'x_snake_200' for u in r3['unlocked']), 'a la segunda partida de 200 o más se consigue')
    # Regla «acumulado»: 3 partidas jugadas (ya van 3)
    check(page.evaluate(f"!!Nexus.services.users.data().achievements.x_partidas_3"), 'regla acumulada: «Juega 3 partidas» conseguido')
    r4 = page.evaluate(PLAY, {'score': 400})
    check(not any(u['id'] in ('x_snake_200', 'x_partidas_3', 'first_game') for u in r4['unlocked']), 'lo ya conseguido no vuelve a salir (tampoco first_game, que ya lo tenía)')

    # Recompensa a medida: Rombos (fuera del tope diario) y todos sus cosméticos
    out = page.evaluate(f"""(() => {{ const r = {R}; const b0 = r.balance(); for (let i = 0; i < 6; i++) Nexus.services.progress.recordGame({{ game: 'snake', mode: 'classic', endless: true, score: 10, time: 20, xp: 5 }});
        return [!!Nexus.services.users.data().achievements.games_10, r.balance() - b0 >= 777, r.owns('t-muy-bueno') && r.owns('bn-comunidad')]; }})()""")
    check(out[0], '«Diez partidas» (editado) se consigue')
    check(out[1], 'da sus 777 Rombos a medida')
    check(out[2], 'y sus cosméticos (también uno exclusivo de ruleta)')

    # La página de logros enseña la recompensa nueva y la ficha la vista previa del cosmético
    page.keyboard.press('Escape'); page.evaluate("document.querySelectorAll('.rw-celebrate,.modal-overlay,.toast').forEach(e => e.remove())")
    page.goto(URL + '#/achievements'); page.wait_for_selector('.ac-card'); page.wait_for_timeout(1500)
    page.evaluate(APPLY, []); page.wait_for_timeout(300)
    page.fill('[data-q]', 'Serpiente fina'); page.wait_for_timeout(500)
    card = page.locator('.ac-results .ac-card').first
    rub = page.evaluate(f"{R}.item('fr-neon').name")
    check('99' in card.inner_text() and rub in card.inner_text(), 'la tarjeta enseña los Rombos a medida y el cosmético')
    page.evaluate("Nexus.ui.modal && Nexus.ui.modal.closeAll()")     # avisos que llegan del servidor (novedades…)
    card.click(); page.wait_for_selector('.ac-detail')
    page.wait_for_timeout(400); page.screenshot(path=str(OUT / 'logro_ficha.png'))
    check(page.locator('.ac-detail-item').count() == 1 and '99' in page.inner_text('.ac-detail'), 'la ficha enseña la recompensa con la vista previa del cosmético')
    check(not errs, 'sin errores: ' + ' | '.join(errs[:3]))
    b.close()

print('\nRESULT: OK' if not bad else f'\nRESULT: FALLOS: {len(bad)}'); sys.exit(1 if bad else 0)
