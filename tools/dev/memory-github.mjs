// GitHub en memoria (Contents API + blobs por sha): la base de datos del Worker sin red.
// Sirve a las pruebas (tests/worker_test.mjs, tests/contract_test.mjs) y al servidor de desarrollo
// (tools/dev/server.mjs), que crea un repositorio independiente por sesión de pruebas.
//   const hub = installMemoryGitHub();     // sustituye globalThis.fetch para api.github.com
//   const r = hub.repo('owner/repo');      // { files, blobs, lagged, state, gitSha, readJson }
//   installFakeGitHub()                    // atajo: el repositorio 'o/r' de las pruebas
import { createHash } from 'node:crypto';

const gitSha = (b64) => { const buf = Buffer.from(b64, 'base64'); return createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf])).digest('hex'); };

function newRepo() {
    const files = new Map();            // path -> {content(b64), sha}  (sha = sha de blob de Git, como GitHub)
    const blobs = new Map();            // sha -> content(b64)
    // Como el GitHub real: tras escribir, las lecturas de /contents pueden devolver la versión anterior un rato
    // (réplicas). state.staleMs > 0 lo simula. Los blobs por sha son inmutables y siempre exactos.
    const lagged = new Map();           // path -> { old: {content, sha}|null, until }
    const state = { forceConflicts: 0, staleMs: 0, puts: [] };
    const readJson = (path) => JSON.parse(Buffer.from(files.get(path).content, 'base64').toString('utf8'));
    return { files, blobs, lagged, state, gitSha, readJson };
}

function handle(r, path, method, init) {
    const json = (status, obj) => new Response(JSON.stringify(obj), { status });
    const { files, blobs, lagged, state } = r;
    const view = (p) => { const l = lagged.get(p); if (l && Date.now() < l.until) return l.old; return files.get(p) || null; };
    if (method === 'GET') {
        const f = view(path);
        if (f) return json(200, { type: 'file', content: f.content, sha: f.sha });
        const keys = new Set([...files.keys(), ...lagged.keys()]);
        const list = [...keys].map(k => [k, view(k)]).filter(([k, v]) => v && k.startsWith(path + '/') && !k.slice(path.length + 1).includes('/'))
            .map(([k, v]) => ({ type: 'file', name: k.slice(path.length + 1), path: k, sha: v.sha }));
        const dirs = new Set([...files.keys()].filter(k => k.startsWith(path + '/') && k.slice(path.length + 1).includes('/')).map(k => k.slice(path.length + 1).split('/')[0]));
        for (const d of dirs) list.push({ type: 'dir', name: d, path: path + '/' + d });
        return list.length ? json(200, list) : json(404, {});     // las carpetas vacías no existen en Git
    }
    const body = JSON.parse(init.body);
    const cur = files.get(path);
    if (method === 'PUT') {
        if (state.forceConflicts > 0 && path === 'leaderboard.json') { state.forceConflicts--; return json(409, {}); }
        if (cur && body.sha !== cur.sha) return body.sha ? json(409, { message: `is at ${cur.sha} but expected ${body.sha}` }) : json(422, { message: 'Invalid request.\n\n"sha" wasn\'t supplied.' });
        if (!cur && body.sha) return json(404, {});
        const sha = gitSha(body.content);
        if (state.staleMs) lagged.set(path, { old: cur || null, until: Date.now() + state.staleMs });
        files.set(path, { content: body.content, sha }); blobs.set(sha, body.content); state.puts.push(path);
        return json(200, { content: { sha } });
    }
    if (method === 'DELETE') { if (!cur) return json(404, {}); if (body.sha !== cur.sha) return json(409, {}); files.delete(path); return json(200, {}); }
    return json(405, {});
}

let hub = null;
export function installMemoryGitHub() {
    if (hub) return hub;
    const repos = new Map();
    const repo = (name) => { if (!repos.has(name)) repos.set(name, newRepo()); return repos.get(name); };
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, init = {}) => {
        const u = new URL(url);
        if (u.hostname !== 'api.github.com') return realFetch(url, init);
        const m = u.pathname.match(/^\/repos\/([^/]+\/[^/]+)\/(.*)$/);
        if (!m) return new Response('{}', { status: 404 });
        const r = repo(decodeURIComponent(m[1]));
        const bm = m[2].match(/^git\/blobs\/([0-9a-f]{40})$/);
        if (bm) return r.blobs.has(bm[1]) ? new Response(JSON.stringify({ sha: bm[1], content: r.blobs.get(bm[1]), encoding: 'base64' }), { status: 200 }) : new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
        return handle(r, decodeURIComponent(m[2].replace(/^contents\//, '')), init.method || 'GET', init);
    };
    hub = { repo, repos, restore: () => { globalThis.fetch = realFetch; hub = null; } };
    return hub;
}

/** Atajo de las pruebas: el repositorio 'o/r' (el GITHUB_REPO de su env). */
export function installFakeGitHub() {
    const h = installMemoryGitHub();
    return { ...h.repo('o/r'), restore: h.restore };
}
