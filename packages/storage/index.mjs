/* NEXUS ARCADE · packages/storage/index.mjs
   Puerto DocumentStore (base de datos NoSQL de documentos JSON versionada como un repositorio Git) y sus
   adaptadores. Sin dependencias: lo usan el Worker, el servidor de desarrollo, las pruebas y el panel.

   Contrato de un DocumentStore (lo comprueba contract.mjs con cada implementación):
     head()                                → versión de la cabeza (string) o null si el almacén está vacío
     list(dir, at)                         → [{ name, type: 'file'|'dir', sha? }] ordenado por nombre, o null si la
                                             carpeta no existe ('' = raíz). Una versión antigua puede no estar
                                             disponible: entonces lanza StaleError.
     read(sha)                             → bytes (Uint8Array) del documento con ese sha de blob, o null
     commit({ parent, changes, message })  → versión nueva. changes: [{ path, data: string|Uint8Array|null }]
                                             (null = borrar). Si parent ya no es la cabeza → StaleError.
   Las carpetas no existen por sí mismas: aparecen con su primer documento y desaparecen con el último. */
export { StaleError, ConflictError, StorageError, isStale, isConflict, isStorageError } from './errors.mjs';
export { blobSha, toBytes, toText, b64encode, b64decode, splitPath } from './bytes.mjs';
export { UnitOfWork, viewAt, transact } from './unit-of-work.mjs';
export { MemoryDocumentStore } from './memory-store.mjs';
export { GitHubDocumentStore } from './github-store.mjs';
