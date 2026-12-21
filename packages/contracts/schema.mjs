/* ============================================================
   NEXUS ARCADE · packages/contracts/schema.mjs
   Validador mínimo de esquemas (subconjunto de JSON Schema), sin dependencias,
   para que la web, el Edge, el Core y el panel compartan los mismos contratos.

   Palabras clave admitidas:
     type ('object'|'array'|'string'|'number'|'integer'|'boolean'|'null', o lista)
     properties, required, additionalProperties (false | esquema)
     items, minItems, maxItems
     minLength, maxLength, pattern, enum, const
     minimum, maximum
     anyOf
   validate(schema, value) → [] si es válido; si no, lista de errores «ruta: motivo».
   ============================================================ */

const typeOf = (v) => v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v;
const isType = (v, t) => t === 'number' ? typeof v === 'number' && Number.isFinite(v) : t === 'integer' ? Number.isInteger(v) : typeOf(v) === t;

export function validate(schema, value, path = '$') {
    const errors = [];
    walk(schema, value, path, errors);
    return errors;
}

function walk(s, v, path, errors) {
    if (!s || s === true) return;
    if (s.anyOf) {
        const ok = s.anyOf.some((alt) => validate(alt, v, path).length === 0);
        if (!ok) errors.push(`${path}: no encaja con ninguna alternativa`);
        return;
    }
    if (s.type) {
        const types = Array.isArray(s.type) ? s.type : [s.type];
        if (!types.some((t) => isType(v, t))) { errors.push(`${path}: se esperaba ${types.join('|')} y llega ${typeOf(v)}`); return; }
    }
    if ('const' in s && v !== s.const) errors.push(`${path}: debe valer ${JSON.stringify(s.const)}`);
    if (s.enum && !s.enum.includes(v)) errors.push(`${path}: valor no permitido (${JSON.stringify(v)})`);
    if (typeof v === 'string') {
        if (s.minLength !== undefined && v.length < s.minLength) errors.push(`${path}: mínimo ${s.minLength} caracteres`);
        if (s.maxLength !== undefined && v.length > s.maxLength) errors.push(`${path}: máximo ${s.maxLength} caracteres`);
        if (s.pattern && !new RegExp(s.pattern).test(v)) errors.push(`${path}: formato no válido`);
    }
    if (typeof v === 'number') {
        if (s.minimum !== undefined && v < s.minimum) errors.push(`${path}: mínimo ${s.minimum}`);
        if (s.maximum !== undefined && v > s.maximum) errors.push(`${path}: máximo ${s.maximum}`);
    }
    if (Array.isArray(v)) {
        if (s.minItems !== undefined && v.length < s.minItems) errors.push(`${path}: mínimo ${s.minItems} elementos`);
        if (s.maxItems !== undefined && v.length > s.maxItems) errors.push(`${path}: máximo ${s.maxItems} elementos`);
        if (s.items) v.forEach((x, i) => walk(s.items, x, `${path}[${i}]`, errors));
    }
    if (typeOf(v) === 'object') {
        for (const k of s.required || []) if (!(k in v)) errors.push(`${path}.${k}: obligatorio`);
        const props = s.properties || {};
        for (const [k, x] of Object.entries(v)) {
            if (props[k]) walk(props[k], x, `${path}.${k}`, errors);
            else if (s.additionalProperties === false) errors.push(`${path}.${k}: campo no permitido`);
            else if (s.additionalProperties && typeof s.additionalProperties === 'object') walk(s.additionalProperties, x, `${path}.${k}`, errors);
        }
    }
}

/** Lanza un Error con todos los motivos si `value` no cumple `schema`. */
export function assertValid(schema, value, what = 'valor') {
    const e = validate(schema, value);
    if (e.length) { const err = new Error(`${what} no cumple el contrato: ${e.slice(0, 5).join('; ')}`); err.problems = e; throw err; }
    return value;
}

/**
 * Copia de `value` sólo con los campos que declara el esquema (los objetos con `properties`; en profundidad).
 * Los objetos sin `properties` (p. ej. `data`) se dejan enteros: los sanea quien los recibe.
 */
export function prune(schema, value) {
    if (!schema || typeOf(value) !== 'object' || !schema.properties) return value;
    const out = {};
    for (const [k, s] of Object.entries(schema.properties)) if (Object.prototype.hasOwnProperty.call(value, k)) out[k] = prune(s, value[k]);
    return out;
}
