/* NEXUS ARCADE · packages/storage/bytes.mjs
   Bytes, texto, base64 y sha de blob de Git con lo que hay en cualquier entorno (WebCrypto, TextEncoder):
   el mismo código corre en el Worker, en Node (pruebas, servidor de desarrollo) y en el panel. */
const enc = new TextEncoder(), dec = new TextDecoder();

/** Texto (UTF-8) o bytes → bytes. */
export const toBytes = (data) => (typeof data === 'string' ? enc.encode(data) : data instanceof Uint8Array ? data : new Uint8Array(data));
/** Bytes → texto UTF-8. */
export const toText = (bytes) => dec.decode(bytes);

/** sha de blob de Git (el mismo que calcula GitHub): sha1("blob <n>\0" + contenido) en hexadecimal. */
export async function blobSha(data) {
    const body = toBytes(data), head = enc.encode(`blob ${body.length}\0`);
    const all = new Uint8Array(head.length + body.length);
    all.set(head); all.set(body, head.length);
    const h = new Uint8Array(await crypto.subtle.digest('SHA-1', all));
    return Array.from(h, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function b64encode(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
}
export function b64decode(b64) {
    const s = atob(String(b64).replace(/\s/g, '')), out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
}

/** Carpeta y nombre de una ruta del almacén ('a/b/c.json' → ['a/b', 'c.json']; 'x.json' → ['', 'x.json']). */
export function splitPath(path) {
    const i = path.lastIndexOf('/');
    return i < 0 ? ['', path] : [path.slice(0, i), path.slice(i + 1)];
}
