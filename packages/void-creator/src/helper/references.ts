import { isDeepStrictEqual } from 'node:util'

import type { Schema } from 'oas-truth'
import { isRecord } from 'oas-truth'

import { ANNOTATIONS, resolvePointer } from './schemas.js'

type Schemas = { readonly [k: string]: Schema }

/** Whether a component, its `$ref`s inlined, is left as the declaration of the component. */
type IsKept = (component: Schema) => boolean

/** The keywords whose value is a schema, or a list of them. */
const SUBSCHEMAS: ReadonlySet<string> = new Set([
  'items',
  'prefixItems',
  'unevaluatedItems',
  'contains',
  'additionalProperties',
  'unevaluatedProperties',
  'propertyNames',
  'allOf',
  'anyOf',
  'oneOf',
  'not',
  'if',
  'then',
  'else',
])

/** The keywords whose value has a schema under each name. */
const NAMED_SUBSCHEMAS: ReadonlySet<string> = new Set([
  'properties',
  'patternProperties',
  'dependentSchemas',
])

/** The keywords of a least value: of two, the higher holds for both. */
const LOWER_BOUNDS: ReadonlySet<string> = new Set([
  'minimum',
  'exclusiveMinimum',
  'minLength',
  'minItems',
  'minProperties',
])

/** The keywords of a greatest value: of two, the lower holds for both. */
const UPPER_BOUNDS: ReadonlySet<string> = new Set([
  'maximum',
  'exclusiveMaximum',
  'maxLength',
  'maxItems',
  'maxProperties',
])

/** The keywords an adapter reads a text by, whatever most keywords beside them say. */
const COMBINATORS = ['oneOf', 'anyOf'] as const

/** The keywords an adapter does check beside a combinator: they are about the value it read. */
const BESIDE_COMBINATORS: ReadonlySet<string> = new Set(['not', 'if', 'then', 'else'])

/** Whether a value is a schema with keywords, not the boolean OpenAPI 3.1 allows in its place. */
function isSchema(value: unknown): value is Schema {
  return isRecord(value) && !Array.isArray(value)
}

/** Whether a keyword checks nothing: an annotation, a `default`, or an extension. */
function isAnnotation(key: string) {
  return ANNOTATIONS.has(key) || key === 'default' || key.startsWith('x-')
}

function mapValues(record: object, map: (value: unknown, key: string) => unknown) {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, map(value, key)]))
}

/**
 * The schema with `read` over each schema a keyword of it holds. The members of a
 * `discriminator` stay the references its mapping names them by.
 */
function mapSubschemas(schema: Schema, read: (subschema: Schema) => Schema): Schema {
  const each = (value: unknown) => (isSchema(value) ? read(value) : value)
  return mapValues(schema, (value, key) => {
    if (schema.discriminator !== undefined && (key === 'oneOf' || key === 'anyOf')) return value
    if (NAMED_SUBSCHEMAS.has(key) && isSchema(value)) return mapValues(value, each)
    if (!SUBSCHEMAS.has(key)) return value
    return Array.isArray(value) ? value.map(each) : each(value)
  })
}

/** The `$ref`s written in a value, at any depth. */
function referencesIn(value: unknown): readonly string[] {
  if (Array.isArray(value)) return value.flatMap(referencesIn)
  if (!isRecord(value)) return []
  const own = typeof value.$ref === 'string' ? [value.$ref] : []
  return [...own, ...Object.values(value).flatMap(referencesIn)]
}

/** Whether a `$ref` in the schema leads, through the ones in what it names, to one of `refs`. */
function isLeadingTo(refs: readonly string[], schema: Schema, schemas: Schemas) {
  if (refs.length === 0) return false
  const met = new Set(referencesIn(schema))
  // A set goes on to what is added to it on the way.
  for (const ref of met) {
    for (const next of referencesIn(resolvePointer(ref, { components: { schemas } }))) met.add(next)
  }
  return refs.some((ref) => met.has(ref))
}

/**
 * Whether a schema has a keyword about another of its own, which `other` has as well: it would
 * be about both when joined. `additionalProperties` is about the keys `properties` does not
 * declare, an `if` about its `then` and `else`, and the boolean `exclusiveMinimum` of OpenAPI 3.0
 * about the `minimum`.
 */
function hasKeywordAbout(schema: Schema, other: Schema) {
  const { additionalProperties = true } = schema
  return (
    (additionalProperties !== true &&
      (other.properties !== undefined || other.patternProperties !== undefined)) ||
    (schema.if !== undefined &&
      other.if === undefined &&
      (other.then !== undefined || other.else !== undefined)) ||
    (schema.exclusiveMinimum === true && other.minimum !== undefined) ||
    (schema.exclusiveMaximum === true && other.maximum !== undefined)
  )
}

/** Whether a schema has a combinator, and the other a keyword that would be lost beside it. */
function hasCombinatorBeside(schema: Schema, other: Schema) {
  return (
    COMBINATORS.some((key) => schema[key] !== undefined) &&
    Object.keys(other).some((key) => !isAnnotation(key) && !BESIDE_COMBINATORS.has(key))
  )
}

/** The types of a schema that another takes too, `integer` being a `number`. */
function typesWithin(schema: Schema, other: Schema) {
  const types: ReadonlySet<unknown> = new Set([other.type].flat())
  return [schema.type]
    .flat()
    .filter((type) => types.has(type) || (type === 'integer' && types.has('number')))
}

/**
 * Whether a number is within the bounds of a schema; `undefined` for another value, and for a
 * fraction in `multipleOf`, which a division does not tell exactly.
 */
function isWithinBounds(value: unknown, schema: Schema) {
  const { minimum, maximum, exclusiveMinimum, exclusiveMaximum, multipleOf = 1 } = schema
  if (typeof value !== 'number' || !Number.isInteger(multipleOf)) return undefined
  return (
    (minimum === undefined || (exclusiveMinimum === true ? value > minimum : value >= minimum)) &&
    (maximum === undefined || (exclusiveMaximum === true ? value < maximum : value <= maximum)) &&
    (typeof exclusiveMinimum !== 'number' || value > exclusiveMinimum) &&
    (typeof exclusiveMaximum !== 'number' || value < exclusiveMaximum) &&
    (schema.multipleOf === undefined || value % multipleOf === 0)
  )
}

/**
 * A joined schema with the values of its `enum` or `const` that the keywords beside it take: an
 * adapter does not check them by all of these, as by a `multipleOf`. `undefined` when none is
 * left, or for keywords about a value that is not a number, which stay with the component.
 */
function settleValues(schema: Schema): Schema | undefined {
  if (schema.const !== undefined) {
    const isListed = schema.enum?.some((value) => isDeepStrictEqual(value, schema.const)) ?? true
    return isListed && isWithinBounds(schema.const, schema) === true ? schema : undefined
  }
  if (schema.enum === undefined) return schema
  const values = schema.enum.map((value) => ({ value, isWithin: isWithinBounds(value, schema) }))
  if (values.some(({ isWithin }) => isWithin === undefined)) return undefined
  const kept = values.flatMap(({ value, isWithin }) => (isWithin === true ? [value] : []))
  return kept.length === 0 ? undefined : { ...schema, enum: kept }
}

/**
 * Two records in one, with `join` over the values of a key both have. `undefined` when `join`
 * has none for one.
 */
function joinRecords(
  a: object,
  b: object,
  join: (key: string, own: unknown, other: unknown) => unknown,
): { readonly [k: string]: unknown } | undefined {
  const own = new Map<string, unknown>(Object.entries(a))
  const joined = Object.entries(b).map(
    ([key, value]) => [key, own.has(key) ? join(key, own.get(key), value) : value] as const,
  )
  return joined.some(([, value]) => value === undefined)
    ? undefined
    : { ...a, ...Object.fromEntries(joined) }
}

/**
 * One schema that checks what two both do, by the keywords of the two. `undefined` when it takes
 * more than one, as for a keyword each has with a value of its own (a `pattern`), or a `oneOf`
 * with a keyword beside it.
 */
function joinSchemas(a: Schema, b: Schema): Schema | undefined {
  // Nothing is joined to a schema that checks nothing, so the other is as it was written.
  if (Object.keys(b).every(isAnnotation)) return { ...a, ...b }
  if (Object.keys(a).every(isAnnotation)) return { ...a, ...b }
  if (hasKeywordAbout(a, b) || hasKeywordAbout(b, a)) return undefined
  if (hasCombinatorBeside(a, b) || hasCombinatorBeside(b, a)) return undefined
  const joined = joinRecords(a, b, (key, own, other) => {
    // The second is the outer one: what it says of the value goes before what the component says.
    if (isAnnotation(key) || isDeepStrictEqual(own, other)) return other
    if (key === 'required') return [...new Set([...(a.required ?? []), ...(b.required ?? [])])]
    // What is neither of the two is not the one, and not the other.
    if (key === 'not') return { anyOf: [own, other] }
    if (key === 'type') {
      const types = [...new Set([...typesWithin(a, b), ...typesWithin(b, a)])]
      return types.length > 1 ? types : types[0]
    }
    if (key === 'enum') {
      const values = (a.enum ?? []).filter((value) =>
        (b.enum ?? []).some((candidate) => isDeepStrictEqual(value, candidate)),
      )
      return values.length === 0 ? undefined : values
    }
    if (key === 'properties') {
      return joinRecords(a.properties ?? {}, b.properties ?? {}, (_, first, second) =>
        isSchema(first) && isSchema(second) ? joinSchemas(first, second) : undefined,
      )
    }
    if (typeof own !== 'number' || typeof other !== 'number') return undefined
    if (LOWER_BOUNDS.has(key)) return Math.max(own, other)
    return UPPER_BOUNDS.has(key) ? Math.min(own, other) : undefined
  })
  return joined === undefined ? undefined : settleValues(joined)
}

/**
 * What a schema checks, in one schema without a `$ref` or an `allOf`: the schema its `$ref`
 * names and the members of its `allOf`, joined with the keywords beside them. `undefined` when
 * it takes more than one, or when a `$ref` names nothing or leads back to itself.
 */
function joinReferences(
  schema: Schema,
  schemas: Schemas,
  isKept: IsKept,
  following: readonly string[],
): Schema | undefined {
  const { $ref: ref, allOf = [], ...own } = schema
  const target =
    ref === undefined || following.includes(ref)
      ? undefined
      : resolvePointer(ref, { components: { schemas } })
  if (ref !== undefined && !isSchema(target)) return undefined
  const parts = [
    ...(ref !== undefined && isSchema(target)
      ? [joinReferences(target, schemas, isKept, [...following, ref])]
      : []),
    ...allOf.map((member) =>
      isSchema(member) ? joinReferences(member, schemas, isKept, following) : undefined,
    ),
    mapSubschemas(own, (subschema) => inlineReferences(subschema, schemas, isKept, following)),
  ]
  return parts.reduce((joined, part) =>
    joined === undefined || part === undefined ? undefined : joinSchemas(joined, part),
  )
}

/**
 * The schema with each `$ref` replaced by the component it names, as if the document had it
 * there: `{ $ref: Count, maximum: 5 }` is `{ type: integer, minimum: 1, maximum: 5 }`. That is
 * one schema, with the members of an `allOf` in it too, since a text is read once: two schemas
 * that each read it do not agree on its value.
 *
 * A `$ref` stays where `isKept` takes its component as it is declared, where the schema cannot
 * be written as one, and where it leads back to a component it is in: components that refer to
 * each other, each written out in the others, would grow with the number of ways through them.
 * `following` holds the `$ref`s followed to the schema.
 */
export function inlineReferences(
  schema: Schema,
  schemas: Schemas,
  isKept: IsKept,
  following: readonly string[] = [],
): Schema {
  if (referencesIn(schema).length === 0) return schema
  if (schema.$ref === undefined && schema.allOf === undefined) {
    return mapSubschemas(schema, (subschema) =>
      inlineReferences(subschema, schemas, isKept, following),
    )
  }
  const joined = isLeadingTo(following, schema, schemas)
    ? undefined
    : joinReferences(schema, schemas, isKept, following)
  return joined === undefined || isKept(joined) ? schema : joined
}
