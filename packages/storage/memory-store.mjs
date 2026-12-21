/* NEXUS ARCADE · packages/storage/memory-store.mjs
   DocumentStore en memoria: un historial de versiones inmutables (como commits de Git) sin red.
   Para pruebas y herramientas; cumple el mismo contrato que GitHubDocumentStore (ver store.mjs). */
import { StaleError } from './errors.mjs';
import { blobSha, toBytes } from './bytes.mjs';

export class MemoryDocumentStore {
    constructor() {
        this.blobs = new Map();         // sha → bytes
        this.versions = new Map();      // versión → { parent, tree: Map(ruta → sha), message }
        this.current = null;            // versión de la cabeza (null: almacén vacío)
        this.n = 0;
    }
    #tree(at) {
        if (at === null || at === undefined) return new Map();
        const v = this.versions.get(at);
        if (!v) throw new StaleError(`Versión desconocida: ${at}`);
        return v.tree;
    }
    async head() { return this.current; }
    async list(dir, at) {
        const tree = this.#tree(at), pre = dir ? dir + '/' : '', files = [], dirs = new Set();
        for (const [p, sha] of tree) {
            if (!p.startsWith(pre)) continue;
            const rest = p.slice(pre.length), i = rest.indexOf('/');
            if (i < 0) files.push({ name: rest, type: 'file', sha }); else dirs.add(rest.slice(0, i));
        }
        if (!files.length && !dirs.size) return dir ? null : [];
        return [...files, ...[...dirs].map((name) => ({ name, type: 'dir' }))].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    }
    async read(sha) { return this.blobs.get(sha) || null; }
    async commit({ parent = null, changes = [], message = '' }) {
        if (parent !== this.current) throw new StaleError();
        const tree = new Map(this.#tree(parent));
        for (const c of changes) {
            if (c.data === null || c.data === undefined) { tree.delete(c.path); continue; }
            const bytes = toBytes(c.data), sha = await blobSha(bytes);
            this.blobs.set(sha, bytes); tree.set(c.path, sha);
        }
        const v = `m${(++this.n).toString(16).padStart(7, '0')}`;
        this.versions.set(v, { parent, tree, message });
        this.current = v;
        return v;
    }
    /** (pruebas) Mapa ruta → sha de una versión. */
    files(at = this.current) { return new Map(this.#tree(at)); }
}
