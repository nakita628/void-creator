import type { OpenAPI } from 'oas-truth'
import { isRecord, toIdentifierPascalCase } from 'oas-truth'

import { mapValues, NAMED_SUBSCHEMAS, SUBSCHEMAS } from './references.js'
import { ANNOTATIONS, parsePointer, resolvePointer } from './schemas.js'

/** The keys that lead to a value from the root of the document. */
type Place = readonly string[]

/** Reads what is in a place, or writes another there. */
type Read = (value: unknown, place: Place) => unknown

/** The keywords whose value is a schema or a list of them, the ones no validator checks too. */
const SCHEMA_FIELDS: ReadonlySet<string> = new Set([
  ...SUBSCHEMAS,
  'contentSchema',
  'additionalItems',
])

/** The keywords whose value has a schema under each name. */
const SCHEMA_MAPS: ReadonlySet<string> = new Set([
  ...NAMED_SUBSCHEMAS,
  '$defs',
  'definitions',
  'dependencies',
])

/** The objects of a document that lead to its schemas. */
type Kind =
  | 'document'
  | 'components'
  | 'pathItem'
  | 'operation'
  | 'callback'
  | 'parameter'
  | 'body'
  | 'media'
  | 'encoding'
  | 'schema'

/** What a key holds: an object of the kind, or a map or a list of them. */
type Field = { readonly kind: Kind; readonly isMany: boolean }

function one(kind: Kind): Field {
  return { kind, isMany: false }
}

function many(kind: Kind): Field {
  return { kind, isMany: true }
}

const METHODS = [
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
  'query',
] as const

/**
 * Where each object holds another. A Header Object is read as a parameter and a Response Object
 * as a body: they hold their schemas under the same keys. `*` is every key of an object.
 */
const FIELDS: {
  readonly [K in Exclude<Kind, 'schema'>]: ReadonlyMap<string, Field>
} = {
  document: new Map([
    ['paths', many('pathItem')],
    ['webhooks', many('pathItem')],
    ['components', one('components')],
  ]),
  components: new Map([
    ['schemas', many('schema')],
    ['parameters', many('parameter')],
    ['headers', many('parameter')],
    ['requestBodies', many('body')],
    ['responses', many('body')],
    ['mediaTypes', many('media')],
    ['pathItems', many('pathItem')],
    ['callbacks', many('callback')],
  ]),
  pathItem: new Map([
    ['parameters', many('parameter')],
    ['additionalOperations', many('operation')],
    ...METHODS.map((method) => [method, one('operation')] as const),
  ]),
  operation: new Map([
    ['parameters', many('parameter')],
    ['requestBody', one('body')],
    ['responses', many('body')],
    ['callbacks', many('callback')],
  ]),
  callback: new Map([['*', one('pathItem')]]),
  parameter: new Map([
    ['schema', one('schema')],
    ['content', many('media')],
  ]),
  body: new Map([
    ['content', many('media')],
    ['headers', many('parameter')],
  ]),
  media: new Map([
    ['schema', one('schema')],
    ['itemSchema', one('schema')],
    ['encoding', many('encoding')],
  ]),
  encoding: new Map([['headers', many('parameter')]]),
}

/** A map or a list with `read` over each value of it. */
function mapEach(value: unknown, place: Place, read: Read) {
  if (Array.isArray(value)) return value.map((item, index) => read(item, [...place, String(index)]))
  return isRecord(value) ? mapValues(value, (child, key) => read(child, [...place, key])) : value
}

/** An object of the document with `read` over each schema in it, but not the ones in those. */
function mapSchemas(value: unknown, kind: Kind, place: Place, read: Read): unknown {
  if (kind === 'schema') return read(value, place)
  if (!isRecord(value)) return value
  const fields = FIELDS[kind]
  return mapValues(value, (child, key) => {
    const field = fields.get(key) ?? fields.get('*')
    if (field === undefined) return child
    const readField: Read = (item, at) => mapSchemas(item, field.kind, at, read)
    return field.isMany
      ? mapEach(child, [...place, key], readField)
      : readField(child, [...place, key])
  })
}

/** The document with `read` over each schema in it, but not the ones in those. */
function withSchemas(openapi: OpenAPI, read: Read): OpenAPI {
  const document = mapSchemas(openapi, 'document', [], read)
  return isRecord(document) ? { ...openapi, ...document } : openapi
}

/** A schema with `read` over each schema a keyword of it holds. */
function mapSubschemas(schema: object, read: (subschema: unknown) => unknown) {
  return mapValues(schema, (value, key) => {
    if (SCHEMA_MAPS.has(key)) return mapEach(value, [], read)
    if (!SCHEMA_FIELDS.has(key)) return value
    return Array.isArray(value) ? value.map(read) : read(value)
  })
}

/** Whether a place is an entry of `components.schemas`, which is declared as it is. */
function isComponent(place: Place) {
  return place.length === 3 && place[0] === 'components' && place[1] === 'schemas'
}

/** A place as text, for the keys of a map. */
function toKey(place: Place) {
  return JSON.stringify(place)
}

/** The `$ref` of a schema that has nothing beside it that checks a value. */
function bareReferenceOf(schema: unknown) {
  return isRecord(schema) &&
    typeof schema.$ref === 'string' &&
    Object.keys(schema).every((key) => key === '$ref' || ANNOTATIONS.has(key))
    ? schema.$ref
    : undefined
}

/**
 * What a `$ref` of a schema leads to. One to a `$ref` with nothing beside it that checks a value
 * leads where that does, unless that is a component. `undefined` when it names nothing.
 */
function locate(
  ref: string,
  openapi: OpenAPI,
  followed: readonly string[] = [],
): { readonly place: Place; readonly schema: unknown } | undefined {
  const place = parsePointer(ref)
  const schema = resolvePointer(ref, openapi)
  if (place === undefined || schema === undefined) return undefined
  const bare = isComponent(place) ? undefined : bareReferenceOf(schema)
  const next =
    bare === undefined || followed.includes(bare)
      ? undefined
      : locate(bare, openapi, [...followed, ref])
  return next ?? { place, schema }
}

/** Whether a place is the schema of a parameter, or of its `content`. */
function isOfParameter(place: Place) {
  return place.at(-3) === 'parameters' || place.at(-5) === 'parameters'
}

/** The keywords that say which schemas a value has, or which values. */
const TELLING = ['$ref', 'allOf', 'oneOf', 'anyOf', 'const', 'enum'] as const

/** Whether a member of a `discriminator` has any value in its property, by what is written in it. */
function hasAnyValue(member: unknown, propertyName: unknown) {
  if (!isRecord(member) || TELLING.some((key) => key in member)) return false
  const property =
    isRecord(member.properties) && typeof propertyName === 'string'
      ? member.properties[propertyName]
      : undefined
  return !isRecord(property) || !TELLING.some((key) => key in property)
}

/**
 * A schema with what is read in place written there, as where a file is used first, for a `$ref`
 * that leads to no component. That is every schema of a parameter (`isWhole`), whose text an
 * adapter does not read through a `$ref`, and the members of a `discriminator` that its mapping
 * does not name, which would be told by the name of a component they are not. A `discriminator`
 * that does not tell such a member from another is left out: Zod refuses every value by it.
 * `following` holds the places that are written on the way, whose `$ref`s stay.
 */
function inlineSchema(
  schema: unknown,
  openapi: OpenAPI,
  isWhole: boolean,
  following: readonly string[] = [],
): unknown {
  /** What a bare `$ref` leads to, unless that is a component. */
  const find = (value: unknown) => {
    const ref = bareReferenceOf(value)
    const target = ref === undefined ? undefined : locate(ref, openapi)
    return target === undefined || isComponent(target.place) ? undefined : target
  }
  const inline = (value: unknown): unknown => {
    const target = find(value)
    if (target === undefined) return value
    const key = toKey(target.place)
    return following.includes(key)
      ? value
      : inlineSchema(target.schema, openapi, isWhole, [...following, key])
  }
  if (!isRecord(schema)) return schema
  if (isWhole && schema.$ref !== undefined) return inline(schema)
  const { discriminator, ...own } = schema
  if (!isRecord(discriminator)) {
    return mapSubschemas(schema, (value) => inlineSchema(value, openapi, isWhole, following))
  }
  const mapped = new Set(
    Object.values(isRecord(discriminator.mapping) ? discriminator.mapping : {}).flatMap((ref) => {
      const target = typeof ref === 'string' ? locate(ref, openapi) : undefined
      return target === undefined ? [] : [toKey(target.place)]
    }),
  )
  const isMapped = (member: unknown) => {
    const target = find(member)
    return target !== undefined && mapped.has(toKey(target.place))
  }
  const members = [schema.oneOf, schema.anyOf].flatMap((list): readonly unknown[] =>
    Array.isArray(list) ? list : [],
  )
  const isTelling = !members.some(
    (member) =>
      !isMapped(member) && hasAnyValue(find(member)?.schema ?? member, discriminator.propertyName),
  )
  if (!isTelling) return inlineSchema(own, openapi, isWhole, following)
  return mapSubschemas(schema, (value) => {
    if (bareReferenceOf(value) === undefined) {
      return inlineSchema(value, openapi, isWhole, following)
    }
    return members.includes(value) && !isMapped(value) ? inline(value) : value
  })
}

/**
 * The schemas a `$ref` leads to that are not components, in the order they are met: the schema
 * of a path, of a part of a component (`#/components/schemas/Pet/properties/owner`), or of
 * a place OpenAPI has no name for.
 */
function findTargets(openapi: OpenAPI) {
  const targets = new Map<string, { readonly place: Place; readonly schema: unknown }>()
  const read = (schema: unknown): unknown => {
    if (!isRecord(schema)) return schema
    const target = typeof schema.$ref === 'string' ? locate(schema.$ref, openapi) : undefined
    if (target !== undefined && !isComponent(target.place) && !targets.has(toKey(target.place))) {
      targets.set(toKey(target.place), target)
      // It is read here too, as it may be where the document has no schema by its structure.
      read(target.schema)
    }
    return mapSubschemas(schema, read)
  }
  mapSchemas(openapi, 'document', [], read)
  return targets
}

/** A name, or the first of `name2`, `name3`, … that is not taken. */
function claimName(name: string, taken: ReadonlySet<string>, count = 2): string {
  if (!taken.has(name)) return name
  const numbered = `${name}${String(count)}`
  return taken.has(numbered) ? claimName(name, taken, count + 1) : numbered
}

/** The name each target has as an entry of `components.schemas`, by its place. */
function makeNames(targets: ReturnType<typeof findTargets>, openapi: OpenAPI) {
  const taken = new Set(Object.keys(openapi.components?.schemas ?? {}))
  const names = new Map<string, string>()
  for (const [key, { place }] of targets) {
    const words = place.at(-1) === 'schema' ? place.slice(0, -1) : place
    const name = claimName(toIdentifierPascalCase(words.join(' ')), taken)
    names.set(key, name)
    taken.add(name)
  }
  return names
}

/** How the `$ref`s of the document are written. */
type Renaming = {
  readonly rename: (ref: string) => string
  /** Whether a renamed `$ref` is to an entry the document does not have. */
  readonly isHoisted: (ref: string) => boolean
}

/**
 * The `discriminator` of a schema, whose mapping names the members by their `$ref`s. `undefined`
 * when a member it does not map is an entry the document does not have: the value of a member
 * with none of its own is the name of its component, and here nobody sends that name.
 */
function renameDiscriminator(
  schema: { readonly [k: string]: unknown },
  { rename, isHoisted }: Renaming,
) {
  const { discriminator, oneOf, anyOf } = schema
  if (!isRecord(discriminator)) return discriminator
  const mapping = isRecord(discriminator.mapping)
    ? mapValues(discriminator.mapping, (value) =>
        typeof value === 'string' ? rename(value) : value,
      )
    : undefined
  const mapped = new Set<unknown>(Object.values(mapping ?? {}))
  const isNameless = [oneOf, anyOf]
    .flatMap((members): readonly unknown[] => (Array.isArray(members) ? members : []))
    .flatMap((member) =>
      isRecord(member) && typeof member.$ref === 'string' ? [rename(member.$ref)] : [],
    )
    .some((ref) => isHoisted(ref) && !mapped.has(ref))
  if (isNameless) return undefined
  return mapping === undefined ? discriminator : { ...discriminator, mapping }
}

/** A schema with each `$ref` in it renamed, at any depth. */
function renameReferences(schema: unknown, renaming: Renaming): unknown {
  if (!isRecord(schema)) return schema
  const { $ref: ref, discriminator: _, ...own } = schema
  const discriminator = renameDiscriminator(schema, renaming)
  return {
    ...(typeof ref === 'string' && { $ref: renaming.rename(ref) }),
    ...mapSubschemas(own, (subschema) => renameReferences(subschema, renaming)),
    ...(discriminator !== undefined && { discriminator }),
  }
}

/** A schema as an entry of `components.schemas`: a boolean one, or one left empty, as an object. */
function toEntry(schema: unknown) {
  if (isRecord(schema)) return schema
  return schema === false ? { not: {} } : {}
}

/**
 * The document with each schema a `$ref` leads to as an entry of `components.schemas`. Only
 * those entries are declared, and an adapter writes a `$ref` as the name of a declaration.
 * Bundling a document split over files leaves such a `$ref` where a file is used again, to the
 * place that has what the file says.
 *
 * An entry is named after that place: the schema of the JSON body of `POST /a` is
 * `PathsAPostRequestBodyContentApplicationJson`. The entries the document has keep their names.
 * A `$ref` to the entry is left in the place, unless that is a parameter's or a part of another
 * schema: an adapter reads a `default`, the text of a parameter and the value of a
 * `discriminator` there, and not through a `$ref`.
 */
export function hoistSchemas(document: OpenAPI): OpenAPI {
  const openapi = withSchemas(document, (schema, place) =>
    inlineSchema(schema, document, isOfParameter(place)),
  )
  const targets = findTargets(openapi)
  const names = makeNames(targets, openapi)
  const rename = (ref: string) => {
    const target = locate(ref, openapi)
    const name =
      target === undefined ? undefined : (names.get(toKey(target.place)) ?? target.place.at(-1))
    return name === undefined
      ? ref
      : `#/components/schemas/${encodeURIComponent(name.replaceAll('~', '~0').replaceAll('/', '~1'))}`
  }
  const entries = Object.fromEntries(
    [...targets].flatMap(([key, { schema }]) => {
      const name = names.get(key)
      return name === undefined ? [] : [[name, toEntry(schema)] as const]
    }),
  )
  const hoisted = new Set([...names.values()].map((name) => `#/components/schemas/${name}`))
  const renaming: Renaming = { rename, isHoisted: (ref) => hoisted.has(ref) }
  return withSchemas(
    targets.size === 0
      ? openapi
      : {
          ...openapi,
          components: {
            ...openapi.components,
            schemas: { ...openapi.components?.schemas, ...entries },
          },
        },
    (schema, place) => {
      const name = isOfParameter(place) ? undefined : names.get(toKey(place))
      return name === undefined
        ? renameReferences(schema, renaming)
        : { $ref: `#/components/schemas/${name}` }
    },
  )
}

/**
 * The components that are only a `$ref` that leads back to itself, by their place: one checks
 * nothing, and its declaration does not load, or refers to itself without an end.
 */
export function findSchemaLoops(openapi: OpenAPI) {
  const isLoop = (schema: unknown, followed: readonly unknown[] = []): boolean => {
    const ref = bareReferenceOf(schema)
    return (
      ref !== undefined &&
      (followed.includes(ref) || isLoop(resolvePointer(ref, openapi), [...followed, ref]))
    )
  }
  return Object.entries(openapi.components?.schemas ?? {}).flatMap(([name, schema]) =>
    isLoop(schema) ? [`components.schemas.${name}`] : [],
  )
}
