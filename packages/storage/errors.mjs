/* NEXUS ARCADE · packages/storage/errors.mjs
   Errores del almacén de documentos. Se reconocen por `code` (no por clase) para que funcionen igual
   aunque el almacén lo implemente otro módulo (p. ej. el FileDocumentStore del panel de escritorio). */

/** La versión en la que se basaba la escritura ya no es la última: hay que volver a leer la cabeza. */
export class StaleError extends Error {
    constructor(message = 'La versión del almacén ya no es la última.') { super(message); this.name = 'StaleError'; this.code = 'stale'; }
}

/** Un documento que se leyó para decidir la escritura ha cambiado: hay que repetir la operación entera. */
export class ConflictError extends Error {
    constructor(path = '', current = null) {
        super(`Conflicto en ${path || 'el almacén'}`);
        this.name = 'ConflictError'; this.code = 'conflict'; this.path = path; this.current = current;
    }
}

/** El almacén no responde o responde algo inesperado. */
export class StorageError extends Error {
    constructor(message = 'El almacenamiento no responde correctamente. Inténtalo de nuevo.', status = 502) {
        super(message); this.name = 'StorageError'; this.code = 'storage'; this.status = status;
    }
}

export const isStale = (e) => !!e && e.code === 'stale';
export const isConflict = (e) => !!e && e.code === 'conflict';
export const isStorageError = (e) => !!e && e.code === 'storage';
