// Construye el sitio de producción en _site/ (lo que se publica en Cloudflare Pages):
//   · src/main.js (módulos ES) → js/app.<hash>.js minificado, y cada juego en su trozo (js/c/…) que se descarga al abrirlo;
//     sin comentarios ni source maps;
//   · las hojas de estilo propias → UNA minificada (assets/css/app.<hash>.css: las rutas relativas siguen valiendo);
//   · copia config.js, las imágenes y los datos de assets/ y la política de cabeceras (_headers);
//   · NO copia src/, packages/, backend/, tools/ ni tests/: en el sitio sólo está lo que el navegador necesita.
//   node tools/build/site.mjs [--out _site]
// Usa esbuild: ESBUILD_BIN, node_modules/.bin/esbuild o el de PATH (en CI: npm install --no-save esbuild).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.resolve(ROOT, arg('out', '_site'));

function esbuildBin() {
    const cands = [process.env.ESBUILD_BIN, path.join(ROOT, 'node_modules/.bin/esbuild'), '/opt/npm-tools/node_modules/esbuild/bin/esbuild'].filter(Boolean);
    for (const c of cands) if (fs.existsSync(c)) return c;
    return 'esbuild';                                   // en el PATH
}
const minify = (code, loader) => execFileSync(esbuildBin(), [`--loader=${loader}`, '--minify', '--legal-comments=none', '--charset=utf8', '--target=es2020'],
    { input: code, maxBuffer: 64 * 1024 * 1024 }).toString('utf8');
const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 10);
const copy = (from, to, filter = () => true) => {
    const st = fs.statSync(from);
    if (st.isDirectory()) { for (const f of fs.readdirSync(from)) copy(path.join(from, f), path.join(to, f), filter); return; }
    if (!filter(from)) return;
    fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to);
};

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

// ── Código: src/main.js y todo lo que importa → módulos ES empaquetados (esbuild). Los juegos se cargan bajo demanda
//    (import()), así que cada uno sale en su propio trozo (js/c/…) y la portada no los descarga ──
if (!/<script type="module" src="src\/main\.js"><\/script>/.test(html)) throw new Error('No encuentro <script type="module" src="src/main.js"> en index.html');
const JS = path.join(OUT, 'js');
execFileSync(esbuildBin(), [path.join(ROOT, 'src/main.js'), '--bundle', '--splitting', '--format=esm', '--minify', '--legal-comments=none', '--charset=utf8',
    '--target=es2020', `--outdir=${JS}`, '--entry-names=app.[hash]', '--chunk-names=c/[hash]', '--log-level=warning'], { stdio: 'inherit' });
const jsName = 'js/' + fs.readdirSync(JS).find((f) => /^app\.[A-Z0-9]+\.js$/i.test(f));
const chunks = fs.existsSync(path.join(JS, 'c')) ? fs.readdirSync(path.join(JS, 'c')).length : 0;
html = html.replace('<script type="module" src="src/main.js"></script>', `<script type="module" src="${jsName}"></script>`);

// ── Estilos propios: una hoja (en assets/css/, así sus url(../…) relativas siguen valiendo) ──
const links = [...html.matchAll(/<link rel="stylesheet" href="(assets\/css\/[^"?]+\.css)">\s*/g)];
const css = minify(links.map((m) => fs.readFileSync(path.join(ROOT, m[1]), 'utf8')).join('\n'), 'css');
const cssName = `assets/css/app.${hash(css)}.css`;
fs.mkdirSync(path.join(OUT, 'assets/css'), { recursive: true });
fs.writeFileSync(path.join(OUT, cssName), css);
links.forEach((m, i) => { html = html.replace(m[0], i === 0 ? `<link rel="stylesheet" href="${cssName}">\n    ` : ''); });

// ── HTML sin comentarios (pueden nombrar rutas internas) ──
html = html.replace(/<!--[\s\S]*?-->\s*/g, '').replace(/\n\s*\n+/g, '\n');
fs.writeFileSync(path.join(OUT, 'index.html'), html);

// ── Resto de archivos que pide el navegador ──
fs.copyFileSync(path.join(ROOT, 'config.js'), path.join(OUT, 'config.js'));
// (los .js de assets/ van dentro del código empaquetado: no se copian)
const bundled = new Set(links.map((m) => path.join(ROOT, m[1])));
copy(path.join(ROOT, 'assets'), path.join(OUT, 'assets'), (f) => !bundled.has(f) && !/\.(md|mjs|js)$/i.test(f) && !path.basename(f).startsWith('.'));
fs.copyFileSync(path.join(ROOT, '_headers'), path.join(OUT, '_headers'));
for (const f of ['favicon.ico', 'favicon.svg', 'robots.txt']) if (fs.existsSync(path.join(ROOT, f))) fs.copyFileSync(path.join(ROOT, f), path.join(OUT, f));

const kb = (f) => (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0);
console.log(`_site: src/main.js → ${jsName} (${kb(jsName)} KB) + ${chunks} trozos bajo demanda · ${links.length} hojas → ${cssName} (${kb(cssName)} KB)`);
