import type { ComponentAdapter, Components, ParamIn, Schema } from 'oas-truth'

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

/** The schema of the JSON request body. Void's `body` slot reads JSON; other bodies are the handler's. */
function makeBodySchema(operation: RouteOperation, components: Components | undefined) {
  const body = resolveRef(operation.operation.requestBody, components?.requestBodies)
  const mediaType = Object.keys(body?.content ?? {}).find((name) => JSON_MEDIA_TYPE.test(name))
  if (mediaType === undefined) return undefined
  return resolveRef(body?.content?.[mediaType], components?.mediaTypes)?.schema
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
    body: makeBodySchema(operation, components),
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
