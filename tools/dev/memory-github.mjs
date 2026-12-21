// GitHub en memoria (Git Data API + listados de /contents en un commit): la base de datos del Worker sin red.
// Sirve a las pruebas (tests/worker_test.mjs, tests/contract_test.mjs, tests/storage_test.mjs) y al servidor de
// desarrollo (tools/dev/server.mjs), que crea un repositorio independiente por sesión de pruebas.
//   const hub = installMemoryGitHub();     // sustituye globalThis.fetch para api.github.com
//   const r = hub.repo('owner/repo');      // { files, blobs, state, gitSha, readJson, head }
//   installFakeGitHub()                    // atajo: el repositorio 'o/r' de las pruebas
//
// Emula lo que usa GitHubDocumentStore:
//   GET   git/ref/heads/<rama>     · POST git/refs  · PATCH git/refs/heads/<rama> (sólo fast-forward, como force:false)
//   GET   git/commits/<sha>        · POST git/commits · POST git/trees (base_tree; content | sha | sha:null = borrar)
//   GET/POST git/blobs              · GET contents/<carpeta>?ref=<rama|commit>
// `files` es la vista VIVA de la cabeza (ruta → { content: base64, sha }): las pruebas pueden leerla y cambiarla a
// mano; un cambio hecho a mano cuenta como un commit de «otra instancia» en la siguiente llamada.
// state.forceConflicts = n → los n siguientes PATCH de la rama fallan (otro se adelantó).
// state.staleMs = n → tras mover la rama, leerla devuelve la cabeza anterior durante n ms (réplicas de GitHub).
// state.puts → rutas cambiadas por cada commit (en orden).
import { createHash } from 'node:crypto';

const sha1 = (s) => createHash('sha1').update(s).digest('hex');
const gitSha = (b64) => { const buf = Buffer.from(b64, 'base64'); return createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf])).digest('hex'); };

function newRepo() {
    const files = new Map();            // vista viva de la cabeza: ruta → { content(b64), sha }
    const blobs = new Map();            // sha → content(b64)
    const trees = new Map();            // sha de árbol → Map(ruta → sha de blob)
    const commits = new Map();          // sha → { tree, parent }
    const state = { forceConflicts: 0, staleMs: 0, puts: [], commits: 0 };
    const r = { files, blobs, trees, commits, state, gitSha, head: null, lag: null, n: 0 };
    r.readJson = (path) => JSON.parse(Buffer.from(files.get(path).content, 'base64').toString('utf8'));
    return r;
}

const treeSha = (tree) => sha1('tree\n' + [...tree].sort(([a], [b]) => (a < b ? -1 : 1)).map(([p, s]) => `${p} ${s}`).join('\n'));
function saveTree(r, tree) { const sha = treeSha(tree); if (!r.trees.has(sha)) r.trees.set(sha, tree); return sha; }
function newCommit(r, tree, parent, message) {
    const sha = sha1(`commit ${tree} ${parent || ''} ${message} ${++r.n}`);
    r.commits.set(sha, { tree, parent, message });
    return sha;
}
/** Mueve la rama a `sha`: actualiza la vista viva y apunta lo que cambió. */
function moveHead(r, sha) {
    const prev = r.head, tree = r.trees.get(r.commits.get(sha).tree), old = prev ? r.trees.get(r.commits.get(prev).tree) : new Map();
    const changed = [];
    for (const [p, s] of tree) if (old.get(p) !== s) changed.push(p);
    for (const p of old.keys()) if (!tree.has(p)) changed.push(p);
    r.files.clear();
    for (const [p, s] of tree) r.files.set(p, { content: r.blobs.get(s), sha: s });
    r.head = sha; r.state.commits++;
    for (const p of changed) if (tree.has(p)) r.state.puts.push(p);
    if (r.state.staleMs && prev) r.lag = { sha: prev, until: Date.now() + r.state.staleMs };
}
/** Si alguien tocó `files` a mano, eso es un commit externo. */
function sync(r) {
    const tree = r.head ? r.trees.get(r.commits.get(r.head).tree) : new Map();
    let same = tree.size === r.files.size;
    if (same) for (const [p, f] of r.files) if (tree.get(p) !== f.sha) { same = false; break; }
    if (same) return;
    const t = new Map();
    for (const [p, f] of r.files) { const s = gitSha(f.content); r.blobs.set(s, f.content); t.set(p, s); }
    const keep = [...r.state.puts];
    moveHead(r, newCommit(r, saveTree(r, t), r.head, 'cambio externo'));
    r.state.puts = keep;                // los cambios a mano no cuentan como escrituras del Worker
}
const treeAt = (r, ref) => {
    const c = r.commits.get(ref) || (ref && !/^[0-9a-f]{40}$/.test(ref) && r.head ? r.commits.get(r.head) : null);
    return c ? r.trees.get(c.tree) : null;
};

function handle(r, path, method, init, query) {
    const json = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
    const body = init.body ? JSON.parse(init.body) : {};
    sync(r);
    let m;
    if ((m = path.match(/^git\/ref\/heads\/(.+)$/)) && method === 'GET') {
        if (!r.head) return json(404, { message: 'Not Found' });
        const sha = r.lag && Date.now() < r.lag.until ? r.lag.sha : r.head;
        return json(200, { ref: `refs/heads/${m[1]}`, object: { sha, type: 'commit' } });
    }
    if (path === 'git/refs' && method === 'POST') {
        if (r.head) return json(422, { message: 'Reference already exists' });
        if (!r.commits.has(body.sha)) return json(422, { message: 'Object does not exist' });
        moveHead(r, body.sha); return json(201, { object: { sha: body.sha } });
    }
    if ((m = path.match(/^git\/refs\/heads\/(.+)$/)) && method === 'PATCH') {
        if (r.state.forceConflicts > 0) { r.state.forceConflicts--; return json(422, { message: 'Update is not a fast forward' }); }
        const c = r.commits.get(body.sha);
        if (!c) return json(422, { message: 'Object does not exist' });
        if (!body.force && c.parent !== r.head) return json(422, { message: 'Update is not a fast forward' });
        moveHead(r, body.sha); return json(200, { object: { sha: body.sha } });
    }
    if ((m = path.match(/^git\/commits\/([0-9a-f]{40})$/)) && method === 'GET') {
        const c = r.commits.get(m[1]);
        return c ? json(200, { sha: m[1], tree: { sha: c.tree }, parents: c.parent ? [{ sha: c.parent }] : [] }) : json(404, { message: 'Not Found' });
    }
    if (path === 'git/commits' && method === 'POST') {
        if (!r.trees.has(body.tree)) return json(422, { message: 'Tree does not exist' });
        return json(201, { sha: newCommit(r, body.tree, (body.parents || [])[0] || null, body.message || '') });
    }
    if (path === 'git/trees' && method === 'POST') {
        if (body.base_tree && !r.trees.has(body.base_tree)) return json(422, { message: 'base_tree does not exist' });
        const t = new Map(body.base_tree ? r.trees.get(body.base_tree) : []);
        for (const e of body.tree || []) {
            if (e.sha === null) { if (!t.has(e.path)) return json(422, { message: `path ${e.path} does not exist` }); t.delete(e.path); continue; }
            if (typeof e.content === 'string') { const b64 = Buffer.from(e.content, 'utf8').toString('base64'), s = gitSha(b64); r.blobs.set(s, b64); t.set(e.path, s); continue; }
            if (!r.blobs.has(e.sha)) return json(422, { message: 'blob does not exist' });
            t.set(e.path, e.sha);
        }
        return json(201, { sha: saveTree(r, t) });
    }
    if ((m = path.match(/^git\/blobs\/([0-9a-f]{40})$/)) && method === 'GET')
        return r.blobs.has(m[1]) ? json(200, { sha: m[1], content: r.blobs.get(m[1]), encoding: 'base64' }) : json(404, { message: 'Not Found' });
    if (path === 'git/blobs' && method === 'POST') {
        const b64 = body.encoding === 'base64' ? String(body.content).replace(/\s/g, '') : Buffer.from(String(body.content), 'utf8').toString('base64');
        const s = gitSha(b64); r.blobs.set(s, b64); return json(201, { sha: s });
    }
    if ((m = path.match(/^contents(?:\/(.*))?$/)) && method === 'GET') {
        const dir = (m[1] || '').replace(/\/+$/, ''), tree = treeAt(r, query.get('ref'));
        if (!tree) return json(404, { message: 'No commit found for the ref' });
        if (dir && tree.has(dir)) { const s = tree.get(dir); return json(200, { type: 'file', name: dir.split('/').pop(), path: dir, sha: s, content: r.blobs.get(s), encoding: 'base64' }); }
        const pre = dir ? dir + '/' : '', out = [], dirs = new Set();
        for (const [p, s] of tree) {
            if (!p.startsWith(pre)) continue;
            const rest = p.slice(pre.length), i = rest.indexOf('/');
            if (i < 0) out.push({ type: 'file', name: rest, path: p, sha: s }); else dirs.add(rest.slice(0, i));
        }
        for (const d of dirs) out.push({ type: 'dir', name: d, path: pre + d });
        return out.length || !dir ? json(200, out) : json(404, { message: 'Not Found' });     // las carpetas vacías no existen en Git
    }
    return json(404, { message: `No emulado: ${method} ${path}` });
}

let hub = null;
export function installMemoryGitHub() {
    if (hub) return hub;
    const repos = new Map();
    const repo = (name) => { if (!repos.has(name)) repos.set(name, newRepo()); return repos.get(name); };
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, init = {}) => {
        const u = new URL(typeof url === 'string' ? url : url.url);
        if (u.hostname !== 'api.github.com') return realFetch(url, init);
        const m = u.pathname.match(/^\/repos\/([^/]+\/[^/]+)\/(.*)$/);
        if (!m) return new Response('{}', { status: 404 });
        return handle(repo(decodeURIComponent(m[1])), decodeURIComponent(m[2]), (init.method || 'GET').toUpperCase(), init, u.searchParams);
    };
    hub = { repo, repos, restore: () => { globalThis.fetch = realFetch; hub = null; } };
    return hub;
}

/** Atajo de las pruebas: el repositorio 'o/r' (el GITHUB_REPO de su env). */
export function installFakeGitHub() {
    const h = installMemoryGitHub();
    return { ...h.repo('o/r'), repo: h.repo('o/r'), restore: h.restore };
}
