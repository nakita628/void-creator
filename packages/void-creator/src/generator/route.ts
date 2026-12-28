import { isDeepStrictEqual } from 'node:util'

import type { ComponentAdapter, Components, ParamIn, Schema } from 'oas-truth'
import { isRecord } from 'oas-truth'

import type { Method, RouteOperation } from '../helper/routes.js'
import { resolveRef } from '../helper/routes.js'

/** A handler of a route file: everything but the function, which is the user's to write. */
export type GeneratedRoute = {
  readonly method: Method
  /** `defineHandler`, or `defineHandler.withValidator({...})`: what is called with the handler. */
  readonly head: string
  /** The handler validates `params`, `query` or `body`, which a call of the route then passes. */
  readonly hasInput: boolean
  /** The handler a new route starts with. */
  readonly stub: string
}

/** The validator slots of Void's `withValidator`, in the order they are written. */
const SLOTS = ['params', 'query', 'body'] as const

const NOT_IMPLEMENTED = "return c.json({ message: 'Not Implemented' }, 501)"

/** `application/json` and the `+json` types, with or without parameters. */
const JSON_MEDIA_TYPE = /^\s*application\/(?:[\w.-]+\+)?json\s*(?:;|$)/iu

/** An object schema of the parameters of one place, or `undefined` when there are none. */
function makeParametersSchema(operation: RouteOperation, place: ParamIn): Schema | undefined {
  const parameters = operation.parameters.filter((parameter) => parameter.in === place)
  if (parameters.length === 0) return undefined
  const required = parameters
    .filter((parameter) => place === 'path' || parameter.required === true)
    .map((parameter) => parameter.name)
  return {
    type: 'object',
    properties: Object.fromEntries(
      parameters.map((parameter) => [
        parameter.name,
        parameter.schema ?? Object.values(parameter.content ?? {})[0]?.schema ?? {},
      ]),
    ),
    ...(required.length > 0 && { required }),
  }
}

/**
 * The JSON media types of the request body, with their schemas. Void's `body` slot reads JSON;
 * other bodies are the handler's.
 */
function makeJsonBodies(operation: RouteOperation, components: Components | undefined) {
  const body = resolveRef(operation.operation.requestBody, components?.requestBodies)
  return Object.entries(body?.content ?? {}).flatMap(([mediaType, content]) =>
    JSON_MEDIA_TYPE.test(mediaType)
      ? [{ mediaType, schema: resolveRef(content, components?.mediaTypes)?.schema }]
      : [],
  )
}

/** The keywords that describe a schema: a validator checks the same without them. */
const ANNOTATIONS: ReadonlySet<string> = new Set([
  '$comment',
  'title',
  'description',
  'deprecated',
  'example',
  'examples',
  'externalDocs',
])

/** The keywords whose keys are names of the document's, not keywords. */
const NAMED: ReadonlySet<string> = new Set([
  'properties',
  'patternProperties',
  'dependentSchemas',
  'dependentRequired',
  '$defs',
  'mapping',
])

/** The keywords whose value is data, not a schema. */
const VALUES: ReadonlySet<string> = new Set(['const', 'enum', 'default'])

/** A schema without what describes it, at any depth. */
function withoutAnnotations(value: unknown, isNamed = false): unknown {
  if (Array.isArray(value)) return value.map((item) => withoutAnnotations(item))
  if (!isRecord(value)) return value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => isNamed || !ANNOTATIONS.has(key))
      .map(([key, child]) => [
        key,
        !isNamed && VALUES.has(key) ? child : withoutAnnotations(child, !isNamed && NAMED.has(key)),
      ]),
  )
}

/**
 * The JSON media types of a request body that do not all have one schema; empty when they do.
 * The `body` slot is one schema for every Content-Type, so it would check the requests of one
 * media type against the schema of another. A `$ref` is one schema with the component it names.
 */
export function findBodyConflict(
  operation: RouteOperation,
  components: Components | undefined,
): readonly string[] {
  const bodies = makeJsonBodies(operation, components)
  const schemas = bodies.map(({ schema }) => {
    const own = withoutAnnotations(schema)
    // A keyword beside a `$ref` checks the value too, so only a `$ref` alone is its component.
    return isRecord(own) && Object.keys(own).length === 1
      ? withoutAnnotations(resolveRef(schema, components?.schemas) ?? schema)
      : own
  })
  return schemas.every((schema) => isDeepStrictEqual(schema, schemas[0]))
    ? []
    : bodies.map(({ mediaType }) => mediaType)
}

/** One operation as a handler of its route file. */
export function makeRoute(
  operation: RouteOperation,
  adapter: ComponentAdapter,
  components: Components | undefined,
): GeneratedRoute {
  const schemas = {
    params: makeParametersSchema(operation, 'path'),
    query: makeParametersSchema(operation, 'query'),
    // Every JSON media type has this schema: `findBodyConflict` stops the run otherwise.
    body: makeJsonBodies(operation, components)[0]?.schema,
  }
  const places = { params: 'path', query: 'query', body: undefined } as const
  const slots = SLOTS.flatMap((slot) => {
    const schema = schemas[slot]
    return schema === undefined
      ? []
      : [{ slot, expression: adapter.toExpression(schema, places[slot]) }]
  })
  if (slots.length === 0) {
    return {
      method: operation.method,
      head: 'defineHandler',
      hasInput: false,
      stub: `async (c) => {\n  ${NOT_IMPLEMENTED}\n}`,
    }
  }
  const validators = slots.map(({ slot, expression }) => `${slot}: ${expression}`).join(', ')
  const input = slots.map(({ slot }) => slot).join(', ')
  return {
    method: operation.method,
    head: `defineHandler.withValidator({ ${validators} })`,
    hasInput: true,
    stub: `async (c, { ${input} }) => {\n  ${NOT_IMPLEMENTED}\n}`,
  }
}
