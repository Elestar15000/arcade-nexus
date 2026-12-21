/* NEXUS ARCADE · packages/storage/unit-of-work.mjs
   Unidad de trabajo (patrón Unit of Work) sobre un DocumentStore: una operación de negocio lee en UNA versión,
   acumula sus escrituras y las guarda en UN solo commit.

     const uow = await new UnitOfWork(store).begin();
     const f = await uow.read('users/ana/account.json');          // { sha, bytes } | null   (ve sus propias escrituras)
     await uow.put('users/ana/account.json', texto, f.sha);       // expectativa: sigue siendo f.sha (null = no debe existir)
     uow.derive(async (view) => [{ path, data }]);                // cambios que se recalculan sobre la cabeza real
     const { version, changed } = await uow.commit('mensaje');

   Al guardar, si otra escritura movió la cabeza mientras tanto:
     · si ninguno de los documentos con expectativa cambió, se rehace el commit encima (rebase) sin repetir nada;
     · si alguno cambió → ConflictError: quien llamó repite la operación entera (relee y vuelve a decidir);
     · las derivaciones (p. ej. el ranking, que es conmutativo) se recalculan siempre sobre la cabeza nueva. */
import { ConflictError, isStale } from './errors.mjs';
import { blobSha, splitPath, toBytes } from './bytes.mjs';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Lectura de una versión concreta: list(dir) · stat(path) · read(path) · blob(sha). */
export function viewAt(store, at) {
    const v = {
        at,
        list: (dir) => store.list(dir, at),
        async stat(path) {
            const [dir, name] = splitPath(path);
            const l = await store.list(dir, at);
            const f = l && l.find((x) => x.name === name && x.type === 'file');
            return f ? { sha: f.sha } : null;
        },
        async read(path) {
            const s = await v.stat(path);
            if (!s) return null;
            const bytes = await store.read(s.sha);
            return bytes ? { sha: s.sha, bytes } : null;
        },
        blob: (sha) => store.read(sha)
    };
    return v;
}

export class UnitOfWork {
    /** @param {object} store DocumentStore · o.attempts: intentos de commit · o.sleep(ms) para las esperas */
    constructor(store, { attempts = 6, sleep = pause, backoff = (n) => 150 * 2 ** n + Math.random() * 120 } = {}) {
        this.store = store; this.attempts = attempts; this.sleep = sleep; this.backoff = backoff;
        this.at = undefined;               // versión en la que se lee
        this.pending = new Map();          // ruta → { data, sha } | null (borrado)
        this.expect = new Map();           // ruta → sha esperado en la versión base (null = no existe)
        this.derived = [];
        this.version = undefined;          // versión resultante tras commit()
    }
    async begin() { if (this.at === undefined) this.at = await this.store.head(); return this; }
    get base() { return viewAt(this.store, this.at); }

    // ── Lecturas (ven lo escrito en esta unidad) ──
    async list(dir) {
        await this.begin();
        const base = await this.store.list(dir, this.at);
        const map = new Map((base || []).map((x) => [x.name, x]));
        const pre = dir ? dir + '/' : '';
        for (const [p, v] of this.pending) {
            if (!p.startsWith(pre)) continue;
            const rest = p.slice(pre.length), i = rest.indexOf('/');
            if (i >= 0) { if (v) map.set(rest.slice(0, i), { name: rest.slice(0, i), type: 'dir' }); continue; }
            if (v) map.set(rest, { name: rest, type: 'file', sha: v.sha }); else map.delete(rest);
        }
        if (!map.size) return base === null ? null : (dir ? null : []);
        return [...map.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    }
    async stat(path) {
        await this.begin();
        if (this.pending.has(path)) { const v = this.pending.get(path); return v ? { sha: v.sha } : null; }
        return this.base.stat(path);
    }
    async read(path) {
        await this.begin();
        if (this.pending.has(path)) { const v = this.pending.get(path); return v ? { sha: v.sha, bytes: v.bytes } : null; }
        return this.base.read(path);
    }
    async blob(sha) {
        for (const v of this.pending.values()) if (v && v.sha === sha) return v.bytes;
        return this.store.read(sha);
    }

    // ── Escrituras ──
    async #check(path, expected) {
        if (expected === undefined) return;
        const cur = await this.stat(path);
        if ((cur ? cur.sha : null) !== expected) throw new ConflictError(path, cur ? cur.sha : null);
        if (!this.pending.has(path) && !this.expect.has(path)) this.expect.set(path, expected);
    }
    /** Escribe (texto o bytes). expected: sha que debe tener ahora (null = que no exista; undefined = sin comprobar). → sha nuevo */
    async put(path, data, expected) {
        await this.begin();
        await this.#check(path, expected);
        const bytes = toBytes(data), sha = await blobSha(bytes);
        this.pending.set(path, { data: typeof data === 'string' ? data : bytes, sha, bytes });
        return sha;
    }
    async remove(path, expected) {
        await this.begin();
        await this.#check(path, expected);
        if (await this.stat(path)) this.pending.set(path, null);
    }
    /** fn(view) → [{ path, data|null }]: se recalcula sobre la cabeza real en cada intento de commit. */
    derive(fn) { this.derived.push(fn); return this; }
    get dirty() { return this.pending.size > 0 || this.derived.length > 0; }

    async #attempt(parent, message) {
        const view = viewAt(this.store, parent), changes = new Map();
        for (const [p, v] of this.pending) changes.set(p, v ? { path: p, data: v.data, sha: v.sha } : { path: p, data: null });
        if (this.derived.length) {
            // Las derivaciones ven la cabeza real con lo escrito en esta unidad encima
            const overlay = {
                at: parent, list: (d) => view.list(d), blob: (s) => this.blob(s),
                async stat(p) { if (changes.has(p)) { const c = changes.get(p); return c.data === null ? null : { sha: c.sha }; } return view.stat(p); },
                async read(p) { if (changes.has(p)) { const c = changes.get(p); return c.data === null ? null : { sha: c.sha, bytes: toBytes(c.data) }; } return view.read(p); }
            };
            for (const fn of this.derived) for (const c of (await fn(overlay)) || []) changes.set(c.path, { path: c.path, data: c.data === undefined ? null : c.data, sha: c.data == null ? null : await blobSha(c.data) });
        }
        // Fuera lo que no cambia nada respecto a la cabeza (escribir lo mismo, borrar lo que no existe)
        const list = [];
        for (const c of changes.values()) {
            const cur = await view.stat(c.path);
            if (c.data === null ? !cur : cur && cur.sha === c.sha) continue;
            list.push({ path: c.path, data: c.data });
        }
        if (!list.length) { this.version = parent; return { version: parent, changed: [] }; }
        this.version = await this.store.commit({ parent, changes: list, message });
        return { version: this.version, changed: list.map((c) => c.path) };
    }

    /** Guarda todo en un commit. → { version, changed: [rutas] } */
    async commit(message) {
        await this.begin();
        let parent = this.at;
        for (let attempt = 0; attempt < this.attempts; attempt++) {
            try {
                if (attempt > 0) {
                    parent = await this.store.head();
                    const view = viewAt(this.store, parent);
                    for (const [p, sha] of this.expect) {
                        const cur = await view.stat(p);
                        if ((cur ? cur.sha : null) !== sha) throw new ConflictError(p, cur ? cur.sha : null);
                    }
                }
                const r = await this.#attempt(parent, message);
                if (r) return r;
            } catch (e) {
                // Stale: la cabeza se movió (al leer una versión que ya no está o al escribir) → se rehace encima
                if (!isStale(e)) throw e;
            }
            await this.sleep(this.backoff(attempt));
        }
        throw new ConflictError('', null);
    }
}

/** Atajo: una operación con reintentos completos. fn(uow) decide las escrituras; si hay conflicto se repite. */
export async function transact(store, message, fn, { attempts = 5, ...opts } = {}) {
    let last;
    for (let i = 0; i < attempts; i++) {
        const uow = await new UnitOfWork(store, opts).begin();
        try {
            const out = await fn(uow);
            const r = await uow.commit(typeof message === 'function' ? message(out) : message);
            return { out, ...r };
        } catch (e) { if (!(e && (e.code === 'conflict' || e.code === 'stale'))) throw e; last = e; await (opts.sleep || pause)(100 * 2 ** i); }
    }
    throw last;
}
