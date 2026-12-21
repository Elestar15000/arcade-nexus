// Puerto DocumentStore: la misma suite de contrato con cada implementación (fase 2: «suite de contrato en memoria y
// en GitHub»). GitHub se emula con tools/dev/memory-github.mjs (Git Data API).   node tests/storage_test.mjs
import { MemoryDocumentStore, GitHubDocumentStore, UnitOfWork, toText } from '../packages/storage/index.mjs';
import { storeContract } from '../packages/storage/contract.mjs';
import { installMemoryGitHub } from '../tools/dev/memory-github.mjs';

let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const hub = installMemoryGitHub();
let n = 0;
const github = () => new GitHubDocumentStore({ repo: `test/contrato-${++n}`, token: 't' });

await storeContract('memoria', () => new MemoryDocumentStore(), ok);
await storeContract('github', github, ok);

// ── Particularidades de GitHub ──
{
    const s = github(), repo = hub.repo(s.repo);
    const v1 = await s.commit({ parent: await s.head(), changes: [{ path: 'a.json', data: '1\n' }], message: 'a' });
    ok(repo.state.commits === 1 && repo.files.has('a.json'), '[github] el primer commit crea la rama');
    const v2 = await s.commit({ parent: v1, changes: [{ path: 'a.json', data: '2\n' }, { path: 'd/b.json', data: '3\n' }, { path: 'd/c.json', data: '4\n' }], message: 'tres archivos' });
    ok(repo.state.commits === 2 && repo.commits.get(v2).message === 'tres archivos', '[github] varios archivos = UN commit');
    // Réplicas: tras escribir, leer la rama devuelve la cabeza anterior un rato
    repo.state.staleMs = 400;
    const v3 = await s.commit({ parent: v2, changes: [{ path: 'a.json', data: '5\n' }], message: 'x' });
    ok((await s.head()) === v3, '[github] cabeza desfasada tras NUESTRO commit: se usa el nuestro');
    const other = new GitHubDocumentStore({ repo: s.repo, token: 't' });
    ok((await other.head()) === v2, '[github] (otra instancia sí ve la cabeza vieja mientras dure el desfase)');
    const u = await new UnitOfWork(other).begin();
    const f = await u.read('d/b.json');
    await u.put('d/b.json', '30\n', f.sha);
    const t0 = Date.now(), r = await u.commit('otra instancia');
    ok(r.changed.length === 1 && repo.readJson('d/b.json') === 30 && repo.readJson('a.json') === 5, `[github] la otra instancia acaba escribiendo encima sin perder nada (${Date.now() - t0} ms)`);
    ok(repo.commits.get(repo.head).parent === v3, '[github] historial lineal (fast-forward)');
    repo.state.staleMs = 0;
    await new Promise((res) => setTimeout(res, 450));
    // Cambio a mano en el repositorio = commit externo
    repo.files.set('a.json', { content: Buffer.from('7\n').toString('base64'), sha: repo.gitSha(Buffer.from('7\n').toString('base64')) });
    const h = await s.head(), l = await s.list('', h);
    ok(toText(await s.read(l.find((x) => x.name === 'a.json').sha)) === '7\n', '[github] (emulador) un cambio a mano cuenta como commit externo');
    repo.state.forceConflicts = 2;
    const u2 = await new UnitOfWork(s, { sleep: async () => {} }).begin();
    await u2.put('z.json', '1\n', null);
    ok((await u2.commit('con carreras')).changed[0] === 'z.json', '[github] la rama se movió dos veces mientras guardábamos: se reintenta');
}

hub.restore();
console.log(bad ? `\n${bad} fallo(s)` : '\nAlmacén de documentos: todo OK');
process.exit(bad ? 1 : 0);
