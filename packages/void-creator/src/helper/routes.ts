import type {
  Media,
  OpenAPI,
  Operation,
  Parameter,
  PathItem,
  Reference,
  RequestBody,
} from 'oas-truth'
import { isRecord } from 'oas-truth'

import { resolvePointer } from './schemas.js'

/**
 * The methods a route file exports a handler for, in the order they are written. `head` is
 * not one of them: Void answers a HEAD request with the GET handler of the route.
 */
const HTTP_METHODS = [
  ['get', 'GET'],
  ['post', 'POST'],
  ['put', 'PUT'],
  ['patch', 'PATCH'],
  ['delete', 'DELETE'],
  ['options', 'OPTIONS'],
] as const

export type Method = (typeof HTTP_METHODS)[number][1]

export type RouteOperation = {
  readonly method: Method
  /** The path as the document writes it (`/pets/{petId}`), for the comment above the handler. */
  readonly path: string
  readonly operation: Operation
  /** Path Item parameters, then the operation's own, which replace one of the same name and place. */
  readonly parameters: readonly Parameter[]
  /** The request body, through its `$ref`. */
  readonly body: RequestBody | undefined
}

export type RouteFile = {
  /** Relative to the routes directory, without extension: `api/pets/[petId]`, `api/pets/index`. */
  readonly file: string
  /**
   * The other name Void serves the same URL from, which an earlier run may have written.
   * `undefined` when there is none, or when it is the file of another route.
   */
  readonly alternate: string | undefined
  readonly operations: readonly RouteOperation[]
}

/** Paths of the document that are one route file: `/pets` and `/pets/index` are `pets/index`. */
export type RouteCollision = {
  readonly file: string
  readonly paths: readonly string[]
}

// What the document may have in a place. It is parsed, not validated, so anything may be there.
function isParameter(value: unknown): value is Parameter | Reference {
  return isRecord(value)
}

function isBody(value: unknown): value is RequestBody | Reference {
  return isRecord(value)
}

function isMedia(value: unknown): value is Media | Reference {
  return isRecord(value)
}

function isPathItem(value: unknown): value is PathItem | Reference {
  return isRecord(value)
}

function isInline<T extends object>(value: T | Reference): value is T {
  return !('$ref' in value && typeof value.$ref === 'string')
}

/**
 * An object of the document through its `$ref` (`undefined` when that leads to none, or back to
 * itself). It may lead anywhere in the document: the second use of an external file is bundled
 * as one to the first.
 */
function resolveReference<T extends object>(
  value: unknown,
  isKind: (candidate: unknown) => candidate is T | Reference,
  openapi: OpenAPI,
  followed: readonly string[] = [],
): T | undefined {
  if (!isKind(value)) return undefined
  if (isInline(value)) return value
  const { $ref: ref } = value
  return ref === undefined || followed.includes(ref)
    ? undefined
    : resolveReference(resolvePointer(ref, openapi), isKind, openapi, [...followed, ref])
}

/** The media type a body or a parameter has, through its `$ref` (`undefined` when there is none). */
export function resolveMedia(value: unknown, openapi: OpenAPI) {
  return resolveReference(value, isMedia, openapi)
}

/**
 * A Path Item through its `$ref`, with what is beside the `$ref`, which goes before what that
 * leads to: a file is bundled so where it is used first. `undefined` as for `resolveReference`.
 */
function resolvePathItem(
  value: unknown,
  openapi: OpenAPI,
  followed: readonly string[] = [],
): PathItem | undefined {
  if (!isPathItem(value)) return undefined
  if (isInline(value)) return value
  const { $ref: ref, ...own } = value
  if (ref === undefined || followed.includes(ref)) return undefined
  const target = resolvePathItem(resolvePointer(ref, openapi), openapi, [...followed, ref])
  return target === undefined ? undefined : { ...target, ...own }
}

const PARAMETER = /\{([^}]+)\}/gu

/**
 * A path segment as Void names it: `{id}` is `[id]`, with the text around it kept
 * (`{name}.json` is `[name].json`). Void reads one parameter per segment, so a segment with
 * two has no file name; `undefined` says so.
 */
function toSegment(segment: string) {
  return [...segment.matchAll(PARAMETER)].length > 1
    ? undefined
    : segment.replaceAll(PARAMETER, '[$1]')
}

function segmentsOf(path: string) {
  return path.split('/').filter((segment) => segment !== '')
}

function makeOperations(path: string, pathItem: PathItem, openapi: OpenAPI) {
  const shared = pathItem.parameters ?? []
  return HTTP_METHODS.flatMap(([key, method]): readonly RouteOperation[] => {
    const operation = pathItem[key]
    if (operation === undefined) return []
    const merged = new Map(
      [...shared, ...(operation.parameters ?? [])].flatMap((parameter) => {
        const resolved = resolveReference(parameter, isParameter, openapi)
        return resolved === undefined
          ? []
          : [[`${resolved.in}:${resolved.name}`, resolved] as const]
      }),
    )
    return [
      {
        method,
        path,
        operation,
        parameters: [...merged.values()],
        body: resolveReference(operation.requestBody, isBody, openapi),
      },
    ]
  })
}

/** The `$ref` of an object of the document that `resolved` says leads to none. */
function findUnresolved(value: unknown, resolved: object | undefined) {
  return resolved === undefined && isRecord(value) && typeof value.$ref === 'string'
    ? [value.$ref]
    : []
}

/** The `$ref`s of a path a route is read through that lead to nothing, or back to themselves. */
function findUnresolvedReferences(raw: unknown, pathItem: PathItem | undefined, openapi: OpenAPI) {
  const operations = HTTP_METHODS.flatMap(([key]) => pathItem?.[key] ?? [])
  const parameters = [pathItem, ...operations].flatMap((holder) => holder?.parameters ?? [])
  const bodies = operations.map((operation) => operation.requestBody)
  const media = [
    ...parameters.map((parameter) => resolveReference(parameter, isParameter, openapi)),
    ...bodies.map((body) => resolveReference(body, isBody, openapi)),
  ].flatMap((holder) => Object.values(holder?.content ?? {}))
  return [
    ...findUnresolved(raw, pathItem),
    ...[...parameters, ...bodies, ...media].flatMap((value) =>
      findUnresolved(value, resolveReference(value, isRecord, openapi)),
    ),
  ]
}

/**
 * The route files of the document, one per path that has an operation. A path is a file
 * (`/pets/{petId}` is `pets/[petId].ts`) unless another path continues it, which makes it the
 * `index.ts` of its directory (`/pets` is `pets/index.ts`); the root is `index.ts`.
 *
 * `unsupported` lists the paths Void has no file for, and `collisions` the paths that are the
 * same file as another: a path and the literal `/index` below it, or two spellings of one path
 * (`/pets`, `/pets/`). `unresolved` lists the paths with a `$ref` that leads to nothing or back to
 * itself, and those `$ref`s: read as if it were not there, a route would lose what it checks.
 */
export function collectRouteFiles(openapi: OpenAPI, basePath: string | undefined) {
  const paths = openapi.paths ?? {}
  const base = basePath === undefined ? [] : segmentsOf(basePath)
  const pathItems = Object.entries(paths).flatMap(([path, raw]: readonly [string, unknown]) =>
    path.startsWith('/') && isPathItem(raw)
      ? [{ path, raw, pathItem: resolvePathItem(raw, openapi) }]
      : [],
  )
  const unresolved = pathItems.flatMap(({ path, raw, pathItem }) => {
    const refs = [...new Set(findUnresolvedReferences(raw, pathItem, openapi))]
    return refs.length === 0 ? [] : [{ path, refs }]
  })
  const entries = pathItems.flatMap(({ path, pathItem }) => {
    if (pathItem === undefined) return []
    const operations = makeOperations(path, pathItem, openapi)
    if (operations.length === 0) return []
    const segments = segmentsOf(path).map(toSegment)
    return [{ path, operations, segments }]
  })
  const unsupported = entries
    .filter((entry) => entry.segments.includes(undefined))
    .map((entry) => entry.path)
  const supported = entries.flatMap((entry) => {
    const segments = entry.segments.filter((segment) => segment !== undefined)
    return segments.length === entry.segments.length
      ? [
          {
            path: entry.path,
            operations: entry.operations,
            route: [...base, ...segments].join('/'),
          },
        ]
      : []
  })
  const named = supported.map(({ path, operations, route }) => {
    const isDirectory = supported.some((other) => other.route.startsWith(`${route}/`))
    const routeFile: RouteFile =
      route === ''
        ? { file: 'index', alternate: undefined, operations }
        : isDirectory
          ? { file: `${route}/index`, alternate: route, operations }
          : { file: route, alternate: `${route}/index`, operations }
    return { path, routeFile }
  })
  // The other name of a route can be the file of another: `/search/index` with a path below it is
  // `search/index/index.ts`, and its other name, `search/index.ts`, is where `/search` is. What
  // is there was not written for this route, so it has no other name to move from.
  const taken = new Set(named.map(({ routeFile }) => routeFile.file))
  const files = named.map(({ routeFile }): RouteFile =>
    routeFile.alternate !== undefined && taken.has(routeFile.alternate)
      ? { ...routeFile, alternate: undefined }
      : routeFile,
  )
  const collisions = [...new Set(files.map((routeFile) => routeFile.file))].flatMap(
    (file): readonly RouteCollision[] => {
      const shared = named.filter(({ routeFile }) => routeFile.file === file)
      return shared.length > 1 ? [{ file, paths: shared.map(({ path }) => path) }] : []
    },
  )
  return { files, unsupported, collisions, unresolved }
}
