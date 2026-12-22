// Lee un módulo de la web (fase 5b: módulos ES) como un script clásico, para ejecutarlo en una caja de arena de Node
// (node:vm) con un Nexus «de mentira»: quita los import y deja las declaraciones de los export.
//   asScript(texto) → texto sin import/export        runScript(archivo, contexto) → ejecuta el archivo en el contexto
import fs from 'node:fs';
import vm from 'node:vm';

// Entre módulos de juego, lo que se importa con nombre es lo que el otro archivo publica en el registro
// (export const X = Nexus.games.X): en una caja de arena se toma de ahí (o del contexto, si la prueba lo da hecho).
// Lo que viene del contrato de los juegos (sdk.js) o del registro (namespace.js) lo pone la prueba en el contexto.
const named = (list, from) => /(^|\/)(sdk|namespace)\.js$/.test(from) ? '' : list.split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
    const [name, alias = name] = p.split(/\s+as\s+/);
    return `var ${alias}; ${alias} = typeof ${alias} !== 'undefined' ? ${alias} : Nexus.games.${name};`;
}).join(' ');

export function asScript(src) {
    return src
        .replace(/^import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"];?[ \t]*$/gm, (m, list, from) => named(list, from))
        .replace(/^import\s+[^;]*?from\s+['"][^'"]+['"];?[ \t]*$/gm, '')     // import x from '…';
        .replace(/^import\s+['"][^'"]+['"];?[ \t]*$/gm, '')                  // import '…';
        .replace(/^export\s+default\s+/gm, 'var __default = ')
        .replace(/^export\s+(?:const|let|var)\b/gm, 'var')                       // (var: se puede repetir entre archivos)
        .replace(/^export\s+(function|class|async function)\b/gm, '$1')
        .replace(/^export\s*\{[^}]*\};?[ \t]*$/gm, '');
}

export function runScript(file, ctx, opts = {}) {
    if (!vm.isContext(ctx)) vm.createContext(ctx);
    return vm.runInContext(asScript(fs.readFileSync(file, 'utf8')), ctx, { filename: String(file), ...opts });
}

/** Lo mínimo del contrato de los juegos (games/sdk.js) para cargar un game.js en una caja de arena. */
export const gameStubs = () => ({
    definePlugin: (mounts) => ({ ids: Object.keys(mounts), mounts }),
    arcade: { settings: { get() {}, set() {}, getUI: (k, d) => d, setUI() {} }, audio: { play() {} }, on: () => () => {}, emit() {} }
});
