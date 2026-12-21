/* NEXUS ARCADE · packages/domain/errors.mjs
   Error de una regla de negocio. No sabe nada de HTTP: `status` es sólo una pista para quien lo traduzca
   (el Worker lo convierte en una respuesta; la web lo muestra tal cual). */
export class DomainError extends Error {
    constructor(code, message, status = 400, extra = null) {
        super(message);
        this.name = 'DomainError';
        this.code = code;
        this.status = status;
        this.extra = extra;
    }
}
