/* NEXUS ARCADE · packages/storage/contract.mjs
   Suite de contrato del puerto DocumentStore: TODA implementación (memoria, GitHub, archivos del panel) tiene
   que pasarla. La usan tests/storage_test.mjs (web) y tests/admin_test.mjs (panel).
     await storeContract('nombre', () => nuevoAlmacénVacío(), ok)      ok(condición, mensaje) */
import { UnitOfWork, transact } from './unit-of-work.mjs';
import { blobSha, toText } from './bytes.mjs';
import { isStale, isConflict } from './errors.mjs';

const names = (l) => (l || []).map((x) => `${x.name}${x.type === 'dir' ? '/' : ''}`).join(',');
const noWait = { sleep: async () => {} };

export async function storeContract(label, make, ok) {
    const t = (c, m) => ok(c, `[${label}] ${m}`);
    const s = await make();
    const h0 = await s.head();
    t(h0 === null || typeof h0 === 'string', 'head() de un almacén vacío: null o una versión');

    // Escribir varios documentos en un commit
    const v1 = await s.commit({ parent: h0, changes: [
        { path: 'users/ana/account.json', data: '{"n":"Ana"}\n' }, { path: 'users/ana/stats.json', data: '{}\n' },
        { path: 'admin.json', data: '{"a":1}\n' }, { path: 'img/x.png', data: new Uint8Array([137, 80, 78, 71, 0, 255]) }
    ], message: 'uno' });
    t(typeof v1 === 'string' && v1 !== h0 && (await s.head()) === v1, 'commit() devuelve la versión nueva y pasa a ser la cabeza');
    t(names(await s.list('users/ana', v1)) === 'account.json,stats.json', 'list(): archivos de una carpeta, ordenados');
    t(names(await s.list('users', v1)) === 'ana/', 'list(): subcarpetas como type dir');
    t((await s.list('nada', v1)) === null, 'list(): carpeta inexistente → null');
    t(names(await s.list('', v1)).split(',').includes('admin.json'), 'list(\'\'): la raíz');
    const acc = (await s.list('users/ana', v1)).find((x) => x.name === 'account.json');
    t(acc.sha === await blobSha('{"n":"Ana"}\n'), 'el sha es el sha de blob de Git del contenido');
    t(toText(await s.read(acc.sha)) === '{"n":"Ana"}\n', 'read(sha) devuelve el contenido exacto');
    const png = (await s.list('img', v1))[0];
    t(Array.from(await s.read(png.sha)).join() === '137,80,78,71,0,255', 'los binarios se guardan byte a byte');
    t((await s.read('0'.repeat(40))) === null, 'read() de un sha que no existe → null');

    // Optimista: escribir sobre una versión que ya no es la cabeza falla
    const v2 = await s.commit({ parent: v1, changes: [{ path: 'admin.json', data: '{"a":2}\n' }, { path: 'users/ana/stats.json', data: null }], message: 'dos' });
    let stale = null;
    try { await s.commit({ parent: v1, changes: [{ path: 'admin.json', data: '{"a":3}\n' }], message: 'tarde' }); } catch (e) { stale = e; }
    t(isStale(stale), 'commit() con un padre que ya no es la cabeza → StaleError');
    t(names(await s.list('users/ana', v2)) === 'account.json', 'borrar (data null) quita el documento');
    try { const old = await s.list('users/ana', v1); t(names(old) === 'account.json,stats.json', 'una versión antigua sigue leyéndose igual (inmutable)'); }
    catch (e) { t(isStale(e), 'una versión antigua no disponible → StaleError'); }

    // Unidad de trabajo: un commit por operación, expectativas y reintento
    let u = await new UnitOfWork(s, noWait).begin();
    const cur = await u.read('admin.json');
    await u.put('admin.json', '{"a":10}\n', cur.sha);
    await u.put('users/beto/account.json', '{"n":"Beto"}\n', null);
    t(names(await u.list('users')) === 'ana/,beto/', 'la unidad ve sus propias escrituras antes de guardar');
    // Mientras, otra escritura toca un documento que no nos importa → se rehace encima sin conflicto
    await s.commit({ parent: await s.head(), changes: [{ path: 'otro.json', data: '1\n' }], message: 'ajeno' });
    let r = await u.commit('unidad');
    const after = await s.head();
    t(r.changed.length === 2 && after === r.version && toText(await s.read((await s.list('', after)).find((x) => x.name === 'admin.json').sha)) === '{"a":10}\n'
        && (await s.list('', after)).some((x) => x.name === 'otro.json'), 'cambio ajeno a la vez: el commit se rehace encima y se conserva todo');

    // Conflicto real: alguien cambió un documento que leímos
    u = await new UnitOfWork(s, noWait).begin();
    const a2 = await u.read('admin.json');
    await u.put('admin.json', '{"a":11}\n', a2.sha);
    await s.commit({ parent: await s.head(), changes: [{ path: 'admin.json', data: '{"a":99}\n' }], message: 'otro admin' });
    let conflict = null;
    try { await u.commit('pierde'); } catch (e) { conflict = e; }
    t(isConflict(conflict) && conflict.path === 'admin.json', 'documento leído y cambiado por otro → ConflictError (con su ruta)');
    u = await new UnitOfWork(s, noWait).begin();
    let early = null;
    try { await u.put('admin.json', 'x', 'f'.repeat(40)); } catch (e) { early = e; }
    t(isConflict(early), 'put() con un sha esperado que no es el actual → ConflictError al momento');

    // Derivaciones: se recalculan sobre la cabeza real (contadores, índices…)
    const bump = (n) => async (view) => { const f = await view.read('count.json'); return [{ path: 'count.json', data: String((f ? Number(toText(f.bytes)) : 0) + n) }]; };
    const ua = await new UnitOfWork(s, noWait).begin(), ub = await new UnitOfWork(s, noWait).begin();
    ua.derive(bump(1)); ub.derive(bump(5));
    await ua.commit('+1'); await ub.commit('+5');
    const cnt = (await s.list('', await s.head())).find((x) => x.name === 'count.json');
    t(toText(await s.read(cnt.sha)) === '6', 'dos derivaciones a la vez no se pisan (se recalculan sobre la cabeza)');

    // Nada que cambiar → no hay commit
    const before = await s.head();
    u = await new UnitOfWork(s, noWait).begin();
    const same = await u.read('count.json');
    await u.put('count.json', '6', same.sha);
    r = await u.commit('igual');
    t(r.changed.length === 0 && (await s.head()) === before, 'escribir lo mismo que ya hay no crea versión');

    // transact(): repite la operación entera si hay conflicto
    let runs = 0;
    const res = await transact(s, 'tx', async (uow) => {
        runs++;
        const f = await uow.read('admin.json');
        if (runs === 1) await s.commit({ parent: await s.head(), changes: [{ path: 'admin.json', data: '{"a":"intruso"}\n' }], message: 'intruso' });
        await uow.put('admin.json', toText(f.bytes).replace('}', ',"tx":1}'), f.sha);
        return runs;
    }, noWait);
    const adm = (await s.list('', await s.head())).find((x) => x.name === 'admin.json');
    t(res.out === 2 && toText(await s.read(adm.sha)) === '{"a":"intruso","tx":1}\n', 'transact(): ante un conflicto relee y repite la operación');
}
