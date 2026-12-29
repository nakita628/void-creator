import type { ComponentAdapter, Components, OpenAPI, ParamIn, Schema } from 'oas-truth'

import { inlineReferences } from '../helper/references.js'
import type { Method, RouteOperation } from '../helper/routes.js'
import { resolveMedia, resolveRef } from '../helper/routes.js'
import { isSameSchema } from '../helper/schemas.js'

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

/** The media types of a form, which Void reads into the `body` slot as well. */
const FORM_MEDIA_TYPE =
  /^\s*(?:multipart\/form-data|application\/x-www-form-urlencoded)\s*(?:;|$)/iu

/** What the `$ref`s of a schema name, for the adapter to know the type of what is there. */
type Definitions = NonNullable<Components['schemas']>

/** A boolean stands for a schema in OpenAPI 3.1: `true` takes any value, and `false` none. */
function toSchema(schema: Schema | boolean): Schema {
  if (schema === true) return {}
  return schema === false ? { not: {} } : schema
}

/**
 * An object schema of the parameters of one place, or `undefined` when there are none.
 *
 * A parameter arrives as text, and a component is declared for a JSON value, which `"3"` is not.
 * So a `$ref` is written as the schema it names, for the adapter to read the text by. One that
 * reads its text as its declaration reads a JSON value (a string) stays the declaration.
 */
function makeParametersSchema(
  operation: RouteOperation,
  place: ParamIn,
  adapter: ComponentAdapter,
  definitions: Definitions,
): Schema | undefined {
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
        inlineReferences(
          toSchema(parameter.schema ?? Object.values(parameter.content ?? {})[0]?.schema ?? {}),
          definitions,
          (component) =>
            adapter.toExpression(component, place, { definitions }) ===
            adapter.toExpression(component, undefined, { definitions }),
        ),
      ]),
    ),
    ...(required.length > 0 && { required }),
  }
}

/** The JSON and the form media types of the request body, with their schemas. */
function makeBodies(operation: RouteOperation, openapi: OpenAPI) {
  const body = resolveRef(operation.operation.requestBody, openapi.components?.requestBodies)
  return Object.entries(body?.content ?? {}).flatMap(([mediaType, content]) => {
    const isJson = JSON_MEDIA_TYPE.test(mediaType)
    return isJson || FORM_MEDIA_TYPE.test(mediaType)
      ? [{ mediaType, isJson, schema: resolveMedia(content, openapi)?.schema }]
      : []
  })
}

/**
 * The media types of a request body that do not all have one schema; empty when they do. The
 * `body` slot is one schema for every Content-Type, so it would check the requests of one media
 * type against the schema of another. It is the schema of the JSON: a form beside JSON that has
 * none, or a form alone, is checked by nothing, and the handler reads it.
 */
export function findBodyConflict(operation: RouteOperation, openapi: OpenAPI): readonly string[] {
  const bodies = makeBodies(operation, openapi)
  const hasSlot = bodies.some(({ isJson, schema }) => isJson && schema !== undefined)
  const checked = bodies.filter(({ isJson }) => isJson || hasSlot)
  return checked.every(({ schema }) => isSameSchema(schema, checked[0]?.schema, openapi))
    ? []
    : checked.map(({ mediaType }) => mediaType)
}

/** One operation as a handler of its route file. */
export function makeRoute(
  operation: RouteOperation,
  adapter: ComponentAdapter,
  openapi: OpenAPI,
): GeneratedRoute {
  const definitions = openapi.components?.schemas ?? {}
  const schemas = {
    params: makeParametersSchema(operation, 'path', adapter, definitions),
    query: makeParametersSchema(operation, 'query', adapter, definitions),
    // Every JSON media type has this schema: `findBodyConflict` stops the run otherwise.
    body: makeBodies(operation, openapi).find(({ isJson }) => isJson)?.schema,
  }
  const places = { params: 'path', query: 'query', body: undefined } as const
  const slots = SLOTS.flatMap((slot) => {
    const schema = schemas[slot]
    return schema === undefined
      ? []
      : [{ slot, expression: adapter.toExpression(schema, places[slot], { definitions }) }]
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
