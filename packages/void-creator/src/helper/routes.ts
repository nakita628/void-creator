import type { Media, OpenAPI, Operation, Parameter, PathItem, Reference } from 'oas-truth'
import { isRecord, schemaRefToName } from 'oas-truth'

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

function isInline<T extends object>(value: T | Reference): value is T {
  return !('$ref' in value && typeof value.$ref === 'string')
}

/** Follows a local `$ref` into its Components map (`undefined` when it does not resolve). */
export function resolveRef<T extends object>(
  value: T | Reference | undefined,
  map: { readonly [k: string]: T | Reference } | undefined,
): T | undefined {
  if (value === undefined) return undefined
  if (isInline(value)) return value
  const target = value.$ref === undefined ? undefined : map?.[schemaRefToName(value.$ref)]
  return target !== undefined && isInline(target) ? target : undefined
}

/** What `content` holds under a media type: `null` when the document leaves it empty. */
function isMedia(value: unknown): value is Media | Reference {
  return isRecord(value)
}

/**
 * The media type a body has, through its `$ref` (`undefined` when there is none). That may lead
 * anywhere in the document: the second use of an external file is bundled as one to the first.
 */
export function resolveMedia(
  value: unknown,
  openapi: OpenAPI,
  followed: readonly string[] = [],
): Media | undefined {
  if (!isMedia(value)) return undefined
  if (isInline(value)) return value
  const { $ref: ref } = value
  return ref === undefined || followed.includes(ref)
    ? undefined
    : resolveMedia(resolvePointer(ref, openapi), openapi, [...followed, ref])
}

/** What `paths` holds under a path. The document is parsed, not validated: anything may be there. */
function isPathItem(value: unknown): value is PathItem | Reference {
  return isRecord(value)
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
  const parameters = openapi.components?.parameters
  const shared = pathItem.parameters ?? []
  return HTTP_METHODS.flatMap(([key, method]): readonly RouteOperation[] => {
    const operation = pathItem[key]
    if (operation === undefined) return []
    const merged = new Map(
      [...shared, ...(operation.parameters ?? [])].flatMap((parameter) => {
        const resolved = resolveRef(parameter, parameters)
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
      },
    ]
  })
}

/**
 * The route files of the document, one per path that has an operation. A path is a file
 * (`/pets/{petId}` is `pets/[petId].ts`) unless another path continues it, which makes it the
 * `index.ts` of its directory (`/pets` is `pets/index.ts`); the root is `index.ts`.
 *
 * `unsupported` lists the paths Void has no file for, and `collisions` the paths that are the
 * same file as another: a path and the literal `/index` below it, or two spellings of one path
 * (`/pets`, `/pets/`).
 */
export function collectRouteFiles(openapi: OpenAPI, basePath: string | undefined) {
  const paths = openapi.paths ?? {}
  const base = basePath === undefined ? [] : segmentsOf(basePath)
  const entries = Object.entries(paths).flatMap(([path, raw]: readonly [string, unknown]) => {
    if (!path.startsWith('/') || !isPathItem(raw)) return []
    const pathItem = resolveRef(raw, openapi.components?.pathItems)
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
  return { files, unsupported, collisions }
}
