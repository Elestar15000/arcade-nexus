"""Copia de respaldo del catálogo (assets/cosmetics/bundle.json): si el servidor no responde, la web la usa."""
import subprocess, time, json, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['python3','-m','http.server','8765','--bind','127.0.0.1'], cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); errs=[]
    pg.add_init_script('window.NEXUS_DEBUG = true;')   # las pruebas inspeccionan el registro (window.Nexus)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    cfg = "window.NEXUS_CONFIG = Object.assign(window.NEXUS_CONFIG || {}, { APP_URL: 'http://127.0.0.1:9/app' });"
    # Catálogo de la base de datos simulado: el de la web + un banner y un título nuevos
    pg.route('**/config.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=cfg))
    hits=[]
    def mirror(route):
        hits.append(route.request.url)
        base = pg.evaluate("JSON.parse(JSON.stringify(window.NEXUS_COSMETICS))")
        base['updatedAt'] = 9999999999999; base['version'] = 'mirror-test'
        base['items'] = base['items'] + [{'id':'t-espejo','kind':'title','name':'Del espejo','price':10}]
        base['banners'] = [{'id':'espejo','on':True,'html':'<div class="nh-slide-body"><h2 class="nh-title">Desde la copia</h2></div>','css':'','svg':''}]
        route.fulfill(status=200, content_type='application/json', body=json.dumps(base))
    pg.route('**/assets/cosmetics/bundle.json*', mirror)
    pg.goto('http://127.0.0.1:8765/index.html'); pg.wait_for_timeout(2500)
    r = pg.evaluate("[!!Nexus.services.rewards.item('t-espejo'), (Nexus.services.rewards.banners()||[]).map(b=>b.id)]")
    ok = len(hits) >= 1 and r[0] and r[1] == ['espejo'] and not errs
    print(('PASS' if ok else 'FAIL') + ' sin servidor: tienda y banners salen de la copia publicada con la web')
    print('RESULT: OK' if ok else 'RESULT: 1 FAIL(S)')
finally: srv.terminate()
