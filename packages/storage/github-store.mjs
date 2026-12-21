/* NEXUS ARCADE · packages/storage/github-store.mjs
   DocumentStore sobre un repositorio de GitHub con la Git Data API: cada escritura es UN commit con todos sus
   archivos (árbol nuevo sobre el del padre) y la rama sólo avanza si nadie se adelantó (PATCH sin force).

     head()                GET   /git/ref/heads/<rama>                   (sha del commit de la cabeza)
     list(dir, at)         GET   /contents/<dir>?ref=<commit>            (inmutable en un commit: sin lecturas desfasadas)
     read(sha)             GET   /git/blobs/<sha>                        (inmutable: se guarda en caché)
     commit({parent,…})    GET /git/commits/<padre> → POST /git/trees → POST /git/commits → PATCH /git/refs/heads/<rama>

   GitHub puede tardar un poco en reflejar en las lecturas una rama que acaba de moverse (réplicas): si la cabeza
   que devuelve es un antepasado de un commit que hicimos nosotros, se usa el nuestro. Si otra instancia escribió y
   aún se lee la cabeza vieja, el PATCH falla (no es fast-forward) → StaleError → quien escribe reintenta. */
import { StaleError, StorageError } from './errors.mjs';
import { b64decode, b64encode, blobSha, toBytes } from './bytes.mjs';

const MAX_CACHE = 400;
const lru = (map, key, value) => { map.delete(key); map.set(key, value); if (map.size > MAX_CACHE) map.delete(map.keys().next().value); return value; };
const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');

export class GitHubDocumentStore {
    /** @param {{ repo: string, token: string, branch?: string, fetch?: typeof fetch, userAgent?: string }} o */
    constructor({ repo, token, branch = 'main', fetch: f = null, userAgent = 'nexus-arcade-api' }) {
        this.repo = repo; this.token = token; this.branch = branch; this.fetchImpl = f; this.ua = userAgent;
        this.blobCache = new Map(); this.listCache = new Map(); this.treeOf = new Map();
        this.mine = new Map();          // commit nuestro → su padre (para reconocer cabezas desfasadas)
        this.last = null;               // último commit que hicimos
    }
    async #call(method, path, body) {
        const f = this.fetchImpl || globalThis.fetch;
        let res;
        try {
            res = await f(`https://api.github.com/repos/${this.repo}/${path}`, {
                method,
                headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/vnd.github+json', 'User-Agent': this.ua,
                    'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' },
                body: body ? JSON.stringify(body) : undefined
            });
        } catch (e) { throw new StorageError('No se pudo contactar con el almacenamiento.'); }
        let json = null;
        try { json = await res.json(); } catch (e) { /* sin cuerpo */ }
        return { status: res.status, ok: res.ok, json };
    }
    async head() {
        // Parámetro único: que ninguna caché intermedia devuelva una cabeza vieja
        const r = await this.#call('GET', `git/ref/heads/${encPath(this.branch)}?_=${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`);
        if (r.status === 404 || r.status === 409) return this.last;            // rama aún sin crear (repo vacío)
        if (!r.ok || !r.json || !r.json.object) throw new StorageError();
        const sha = r.json.object.sha;
        if (this.last && sha !== this.last) {
            // ¿Es un antepasado de nuestro último commit? Entonces la lectura está desfasada.
            for (let c = this.mine.get(this.last), n = 0; c && n < 200; c = this.mine.get(c), n++) if (c === sha) return this.last;
        }
        return sha;
    }
    async list(dir, at) {
        if (at === null || at === undefined) return dir ? null : [];
        const key = `${at}\n${dir}`;
        if (this.listCache.has(key)) return lru(this.listCache, key, this.listCache.get(key));
        const r = await this.#call('GET', `contents/${dir ? encPath(dir) : ''}?ref=${encodeURIComponent(at)}`);
        let out;
        if (r.status === 404) out = dir ? null : [];
        else if (!r.ok) throw new StorageError();
        else out = Array.isArray(r.json) ? r.json.filter((x) => x.type === 'file' || x.type === 'dir')
            .map((x) => (x.type === 'file' ? { name: x.name, type: 'file', sha: x.sha } : { name: x.name, type: 'dir' })) : null;
        return lru(this.listCache, key, out);
    }
    async read(sha) {
        if (this.blobCache.has(sha)) return lru(this.blobCache, sha, this.blobCache.get(sha));
        const r = await this.#call('GET', `git/blobs/${sha}`);
        if (r.status === 404) return null;
        if (!r.ok || !r.json) throw new StorageError();
        const bytes = b64decode(r.json.content || '');
        return bytes.length < 512 * 1024 ? lru(this.blobCache, sha, bytes) : bytes;
    }
    async #tree(commit) {
        if (this.treeOf.has(commit)) return this.treeOf.get(commit);
        const r = await this.#call('GET', `git/commits/${commit}`);
        if (r.status === 404) throw new StaleError();
        if (!r.ok || !r.json || !r.json.tree) throw new StorageError();
        return lru(this.treeOf, commit, r.json.tree.sha);
    }
    async commit({ parent = null, changes = [], message = '' }) {
        const entries = [];
        for (const c of changes) {
            if (c.data === null || c.data === undefined) { entries.push({ path: c.path, mode: '100644', type: 'blob', sha: null }); continue; }
            if (typeof c.data === 'string') { entries.push({ path: c.path, mode: '100644', type: 'blob', content: c.data }); continue; }
            // Binario: primero el blob
            const bytes = toBytes(c.data);
            const b = await this.#call('POST', 'git/blobs', { content: b64encode(bytes), encoding: 'base64' });
            if (!b.ok || !b.json) throw new StorageError();
            lru(this.blobCache, b.json.sha, bytes);
            entries.push({ path: c.path, mode: '100644', type: 'blob', sha: b.json.sha });
        }
        const base = parent ? await this.#tree(parent) : null;
        const t = await this.#call('POST', 'git/trees', base ? { base_tree: base, tree: entries } : { tree: entries.filter((e) => e.sha !== null) });
        if (!t.ok || !t.json) throw t.status === 422 ? new StaleError('Árbol no válido para la versión indicada.') : new StorageError();
        if (base && t.json.sha === base) return parent;                          // nada cambió
        const c = await this.#call('POST', 'git/commits', { message: String(message || 'nexus').slice(0, 2000), tree: t.json.sha, parents: parent ? [parent] : [] });
        if (!c.ok || !c.json) throw new StorageError();
        const sha = c.json.sha;
        const u = parent
            ? await this.#call('PATCH', `git/refs/heads/${encPath(this.branch)}`, { sha, force: false })
            : await this.#call('POST', 'git/refs', { ref: `refs/heads/${this.branch}`, sha });
        if (u.status === 422 || u.status === 409) throw new StaleError();
        if (!u.ok) throw new StorageError();
        lru(this.treeOf, sha, t.json.sha);
        lru(this.mine, sha, parent);
        this.last = sha;
        // Lo que acabamos de escribir ya está en caché (texto)
        for (const ch of changes) if (typeof ch.data === 'string') lru(this.blobCache, await blobSha(ch.data), toBytes(ch.data));
        return sha;
    }
}
