/* NEXUS ARCADE · packages/domain/documents.mjs
   Esquema versionado de los documentos del jugador (fase 5a). Cada documento guardado lleva { _v, _type, … }:
     · los objetos, sus campos junto a _v y _type;
     · las listas (history), dentro de `items`.
   Al leer, un migrador por tipo sube las versiones antiguas al vuelo; la versión nueva se guarda en la siguiente
   escritura. Los documentos sin _v son los de antes del versionado (users/<nombre>/…) y se leen tal cual. */
import { isObj } from './util.mjs';

export const DOC_VERSION = 1;
/** Documentos que son una lista. */
export const LIST_DOCS = new Set(['history']);

/**
 * Migradores: MIGRATIONS[tipo][n] convierte un documento de la versión n a la n + 1 (sin _v/_type).
 * Ejemplo para el futuro:  wallet: { 1: (d) => ({ ...d, ledger: d.log || [] }) }
 */
export const MIGRATIONS = {};

/** Valor del dominio → documento versionado. */
export function encodeDoc(type, value) {
    if (LIST_DOCS.has(type)) return { _v: DOC_VERSION, _type: type, items: Array.isArray(value) ? value : [] };
    const out = { _v: DOC_VERSION, _type: type };
    if (isObj(value)) for (const [k, v] of Object.entries(value)) if (k !== '_v' && k !== '_type') out[k] = v;
    return out;
}

/** Documento guardado (de cualquier versión, o sin versión) → valor del dominio, ya migrado a la versión actual. */
export function decodeDoc(type, doc) {
    if (!isObj(doc) || doc._v === undefined) return doc;               // anterior al versionado: tal cual
    let v = Number.isFinite(Number(doc._v)) ? Number(doc._v) : 1;
    let body = LIST_DOCS.has(type) ? (Array.isArray(doc.items) ? doc.items : []) : (() => { const { _v, _type, ...rest } = doc; return rest; })();
    const steps = MIGRATIONS[type] || {};
    while (v < DOC_VERSION && steps[v]) body = steps[v++](body);
    return body;
}

/** ¿Hay que reescribir el documento para ponerlo en la versión actual? */
export const isCurrent = (doc) => isObj(doc) && Number(doc._v) === DOC_VERSION;
