// GitHub falso en memoria (Contents API + blobs por sha) para probar el Worker sin red.
// Lo usan tests/worker_test.mjs y tests/contract_test.mjs.
//   const gh = installFakeGitHub();      // sustituye globalThis.fetch para api.github.com
//   gh.files, gh.readJson(path), gh.state.puts / forceConflicts / staleMs
import { createHash } from 'node:crypto';

export function installFakeGitHub() {
    const files = new Map();            // path -> {content(b64), sha}  (sha = sha de blob de Git, como GitHub)
    const blobs = new Map();            // sha -> content(b64)
    // Como el GitHub real: tras escribir, las lecturas de /contents pueden devolver la versión anterior un rato
    // (réplicas). state.staleMs > 0 lo simula. Los blobs por sha son inmutables y siempre exactos.
    const lagged = new Map();           // path -> { old: {content, sha}|null, until }
    const state = { forceConflicts: 0, staleMs: 0, puts: [] };
    const view = (path) => { const l = lagged.get(path); if (l && Date.now() < l.until) return l.old; return files.get(path) || null; };
    const gitSha = (b64) => { const buf = Buffer.from(b64, 'base64'); return createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf])).digest('hex'); };
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, init = {}) => {
        const u = new URL(url);
        if (u.hostname !== 'api.github.com') return realFetch(url, init);
        const json = (status, obj) => new Response(JSON.stringify(obj), { status });
        const bm = u.pathname.match(/^\/repos\/[^/]+\/[^/]+\/git\/blobs\/([0-9a-f]{40})$/);
        if (bm) return blobs.has(bm[1]) ? json(200, { sha: bm[1], content: blobs.get(bm[1]), encoding: 'base64' }) : json(404, { message: 'Not Found' });
        const path = decodeURIComponent(u.pathname.replace(/^\/repos\/[^/]+\/[^/]+\/contents\//, ''));
        const method = init.method || 'GET';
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
    };
    const readJson = (path) => JSON.parse(Buffer.from(files.get(path).content, 'base64').toString('utf8'));
    return { files, blobs, lagged, state, gitSha, readJson, restore: () => { globalThis.fetch = realFetch; } };
}
