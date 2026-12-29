import path from 'node:path'

import { Data, Effect } from 'effect'
import type { ComponentAdapter, OpenAPI } from 'oas-truth'
import { makeAdapter } from 'oas-truth'

import type { VoidCreatorConfig } from '../config/index.js'
import { HOOK_LIBRARIES } from '../config/index.js'
import type { OutputFile } from '../db/index.js'
import {
  DEFAULT_DB_OUTPUT,
  loadErDiagram,
  loadSchemaDocs,
  loadVoidSchema,
  makeDbSchema,
  makeDocs,
  makeErDiagrams,
  writeAuthModels,
} from '../db/index.js'
import { mkdir, readFile, unlink, writeFile, writeOutput } from '../file/index.js'
import { fmt } from '../format/index.js'
import type { HookLibrary, HookOperation } from '../generator/hooks.js'
import { findExportConflicts, makeHooks } from '../generator/hooks.js'
import { findBodyConflict, makeRoute } from '../generator/route.js'
import { makeImports, rebaseImports, stripComments, toImportEntries } from '../helper/imports.js'
import type { RouteFile } from '../helper/routes.js'
import { collectRouteFiles } from '../helper/routes.js'
import { mergeRouteFile, renderRouteFile } from '../merge/index.js'
import { parseOpenAPI } from '../openapi/index.js'
import { makeComponentFiles, toAliasSpecifier, toSpecifier } from './components.js'

export class GenerateError extends Data.TaggedError('GenerateError')<{
  readonly message: string
}> {}

const DEFAULT_OUTPUT = 'routes'

/** Where a run writes its routes, and what they import the schemas from. */
type Layout = {
  readonly routesDir: string
  readonly schemas: { readonly names: readonly string[]; readonly module: string }
}

function emit(code: string, output: string, config: VoidCreatorConfig) {
  return Effect.gen(function* () {
    const [formatted] = yield* Effect.all([fmt(code, config.format), mkdir(path.dirname(output))], {
      concurrency: 'unbounded',
    })
    yield* writeFile(output, formatted)
  })
}

function writeRouteFile(
  routeFile: RouteFile,
  openapi: OpenAPI,
  adapter: ComponentAdapter,
  config: VoidCreatorConfig,
  layout: Layout,
) {
  return Effect.gen(function* () {
    const output = path.join(layout.routesDir, `${routeFile.file}.ts`)
    const alternate =
      routeFile.alternate === undefined
        ? undefined
        : path.join(layout.routesDir, `${routeFile.alternate}.ts`)
    const routes = routeFile.operations.map((operation) => makeRoute(operation, adapter, openapi))
    const heads = routes.map((route) => route.head).join('\n')
    const relativeFrom = toSpecifier(output, layout.schemas.module)
    const aliasFrom =
      config.pathAlias === undefined
        ? undefined
        : toAliasSpecifier(config.pathAlias, layout.schemas.module)
    const schemasFrom = aliasFrom ?? relativeFrom
    const importLines = makeImports(
      toImportEntries("import { defineHandler } from 'void'"),
      toImportEntries(
        [
          adapter.renderImport({ code: heads }),
          ...layout.schemas.names.map((name) => `import { ${name} } from '${schemasFrom}'`),
        ].join('\n'),
      ),
      heads,
    )
    // A path that gains or loses a path below it changes its file name (`pets.ts`,
    // `pets/index.ts`); what its user wrote under the other name moves with it. The move is a
    // directory down or up, so the relative imports are written again from where the file is now.
    const current = yield* readFile(output)
    const moved =
      current === null && routeFile.alternate !== undefined && alternate !== undefined
        ? yield* readFile(alternate)
        : null
    const existing =
      current ??
      (moved === null || routeFile.alternate === undefined
        ? null
        : rebaseImports(
            moved,
            path.posix.dirname(routeFile.alternate),
            path.posix.dirname(routeFile.file),
          ))
    const merged =
      existing === null
        ? renderRouteFile(importLines, routes)
        : // Both spellings are the components: a file written before `pathAlias` changed imports
          // them by the other one.
          mergeRouteFile(existing, importLines, routes, {
            from: schemasFrom,
            spellings: [relativeFrom, aliasFrom].filter((from) => from !== undefined),
          })
    if (merged === undefined) {
      return yield* new GenerateError({
        message: `${output} does not parse, so it was not regenerated. Fix it and run void-creator again.`,
      })
    }
    yield* emit(merged, output, config)
    if (moved !== null && alternate !== undefined) yield* unlink(alternate)
    return output
  })
}

/**
 * The operations of the route files as the hooks call them: by the pattern Void keys the route
 * with in `RouteMap`, which is the route file without its `index`.
 */
function makeHookOperations(
  files: readonly RouteFile[],
  adapter: ComponentAdapter,
  openapi: OpenAPI,
): readonly HookOperation[] {
  return files.flatMap((routeFile) =>
    routeFile.operations.map((operation) => ({
      name: `${operation.method} ${operation.path}`
        .split(/[^A-Za-z0-9]+/u)
        .filter((word) => word !== '')
        .map((word, index) =>
          index === 0
            ? `${word.charAt(0)}${word.slice(1).toLowerCase()}`
            : `${word.charAt(0).toUpperCase()}${word.slice(1)}`,
        )
        .join(''),
      path: operation.path,
      pattern: `/${routeFile.file}`.replace(/\/index$/u, '').replace(/^$/u, '/'),
      method: operation.method,
      hasInput: makeRoute(operation, adapter, openapi).hasInput,
      paginated: operation.operation['x-pagination'] === true,
    })),
  )
}

/** Writes the hooks of one library, when the config has a block for it. Returns the files written. */
function writeHooks(
  library: HookLibrary,
  operations: readonly HookOperation[],
  config: VoidCreatorConfig,
) {
  return Effect.gen(function* () {
    const output = config[library]?.output
    if (output === undefined) return []
    yield* emit(makeHooks(library, operations), output, config)
    return [output]
  })
}

/** A file that is written whole on every run, and the option of the config it is from. */
type Output = { readonly option: string; readonly path: string }

/** The files a config names besides the ones of the routes, with the ones of the components. */
function makeOutputs(config: VoidCreatorConfig, components: readonly Output[]): readonly Output[] {
  const { db } = config
  const docs = db?.docs?.output
  return [
    ...components,
    ...HOOK_LIBRARIES.flatMap((library) => {
      const output = config[library]?.output
      return output === undefined ? [] : [{ option: library, path: output }]
    }),
    ...(db === undefined ? [] : [{ option: 'db', path: db.output ?? DEFAULT_DB_OUTPUT }]),
    ...[db?.er?.output ?? []].flat().map((output) => ({ option: 'db.er', path: output })),
    ...(docs === undefined
      ? []
      : ['README.md', 'er.svg'].map((name) => ({
          option: 'db.docs',
          path: path.join(docs, name),
        }))),
  ]
}

/** Fails when two options name one file, which would hold only the one that is written last. */
function checkOutputs(outputs: readonly Output[]) {
  return Effect.gen(function* () {
    const files = new Map<string, readonly Output[]>()
    for (const output of outputs) {
      const file = path.resolve(output.path)
      files.set(file, [...(files.get(file) ?? []), output])
    }
    // By the options, as two split kinds of one directory can share more than its `index.ts`.
    const shared = new Map(
      [...files.values()].flatMap((sharing) => {
        const options = [...new Set(sharing.map(({ option }) => option))]
        return options.length > 1 ? [[options.join(' and '), sharing[0]?.path] as const] : []
      }),
    )
    if (shared.size > 0) {
      const lines = [...shared].map(([options, file]) => `${options} are one file, ${file}`)
      return yield* new GenerateError({
        message: `Each output is written whole, so nothing was written: ${lines.join('; ')}. Give each a file of its own.`,
      })
    }
    return undefined
  })
}

/**
 * Parses the document into what `writeRoutes` writes, and fails on a document or a config that
 * would lose a handler. It writes nothing, so a run that fails here leaves every file as it is.
 */
function planRoutes(input: NonNullable<VoidCreatorConfig['input']>, config: VoidCreatorConfig) {
  return Effect.gen(function* () {
    const openapi = yield* parseOpenAPI(input)
    const adapter = makeAdapter(config.schema ?? 'zod')
    const { files, unsupported, collisions } = collectRouteFiles(openapi, config.basePath)
    if (unsupported.length > 0) {
      return yield* new GenerateError({
        message: `Void reads one parameter per path segment, so there is no route file for: ${unsupported.join(', ')}`,
      })
    }
    const routesDir = config.output ?? DEFAULT_OUTPUT
    // Two paths written to one file would leave the handlers of one of them, whichever was
    // written last: nothing is written until the document names a file per path.
    if (collisions.length > 0) {
      const lines = collisions.map(
        ({ file, paths }) =>
          `${paths.join(' and ')} are both ${path.join(routesDir, `${file}.ts`)}`,
      )
      return yield* new GenerateError({
        message: `Void serves one path per route file, so nothing was written: ${lines.join('; ')}`,
      })
    }
    const ambiguous = files.flatMap((routeFile) =>
      routeFile.operations.flatMap((operation) => {
        const mediaTypes = findBodyConflict(operation, openapi)
        return mediaTypes.length === 0
          ? []
          : [`${operation.method} ${operation.path} (${mediaTypes.join(', ')})`]
      }),
    )
    if (ambiguous.length > 0) {
      return yield* new GenerateError({
        message: `Void checks JSON and forms against one schema, whatever the Content-Type, so nothing was written. The media types of these request bodies have different schemas: ${ambiguous.join('; ')}. Give them one schema, or a path each.`,
      })
    }
    const components = makeComponentFiles(openapi, config, adapter)
    // These files are written whole, so a route file of the same path would lose its handlers.
    // Under the other name of a route they would be read as the file it moved from.
    const generated = new Set(
      makeOutputs(config, components.files).map((output) => path.resolve(output.path)),
    )
    const overwritten = files.flatMap((routeFile) => {
      const file = [routeFile.file, routeFile.alternate]
        .filter((name) => name !== undefined)
        .map((name) => path.join(routesDir, `${name}.ts`))
        .find((name) => generated.has(path.resolve(name)))
      const route = routeFile.operations[0]?.path
      return file === undefined || route === undefined ? [] : [`${file} is a file of ${route}`]
    })
    if (overwritten.length > 0) {
      return yield* new GenerateError({
        message: `The components, the hooks and the db schema need files no route has, so nothing was written: ${overwritten.join('; ')}. Set another output for what is written there, and remove what an earlier run wrote of it from the file.`,
      })
    }
    const libraries = HOOK_LIBRARIES.filter((library) => config[library] !== undefined)
    const operations = libraries.length === 0 ? [] : makeHookOperations(files, adapter, openapi)
    // Two operations of one name would be two hooks of one name, which is not a module.
    const names = operations.map((operation) => operation.name)
    const repeated = [...new Set(names.filter((name, index) => names.indexOf(name) !== index))]
    if (repeated.length > 0) {
      return yield* new GenerateError({
        message: `The hooks are named by method and path, and these are the name of two operations: ${repeated.join(', ')}`,
      })
    }
    const conflicts = findExportConflicts(libraries, operations)
    if (conflicts.length > 0) {
      const lines = conflicts.map(
        ({ name, operations: owners }) =>
          `${name} (${owners.map(({ method, path: route }) => `${method} ${route}`).join(' and ')})`,
      )
      return yield* new GenerateError({
        message: `The infinite hooks of a paginated operation need names no other operation has, so nothing was written. Two operations export each of these: ${lines.join('; ')}`,
      })
    }
    return { openapi, adapter, files, routesDir, libraries, operations, components }
  })
}

/**
 * Writes the components of the document, then a Void route file per path: a `defineHandler` per
 * operation, validated by the parameters and the JSON body the document declares. A route file
 * that is already there keeps its handlers. Returns the files written.
 */
function writeRoutes(
  plan: Effect.Success<ReturnType<typeof planRoutes>>,
  config: VoidCreatorConfig,
) {
  return Effect.gen(function* () {
    const { openapi, adapter, files, routesDir, libraries, operations, components } = plan
    yield* Effect.forEach(components.files, (file) =>
      emit(stripComments(file.code), file.path, config),
    )
    const layout = { routesDir, schemas: components.schemas }
    const written = yield* Effect.forEach(
      files,
      (routeFile) => writeRouteFile(routeFile, openapi, adapter, config, layout),
      { concurrency: 'unbounded' },
    )
    const hooks = yield* Effect.forEach(libraries, (library) =>
      writeHooks(library, operations, config),
    )
    return [...components.files.map((file) => file.path), ...written, ...hooks.flat()]
  })
}

/** Writes a file that is not code of the project's, as it is. Returns its path. */
function writeOutputFile(file: OutputFile) {
  return Effect.gen(function* () {
    yield* mkdir(path.dirname(file.path))
    yield* writeOutput(file.path, file.content)
    return file.path
  })
}

/**
 * Writes Void's schema file from the Prisma schema of the `db` block, after the models of Better
 * Auth are written into that Prisma schema, and the ER diagram and the docs of that Prisma schema
 * when the block asks for them. Returns the files written.
 */
function writeDbSchema(db: NonNullable<VoidCreatorConfig['db']>, config: VoidCreatorConfig) {
  return Effect.gen(function* () {
    const output = db.output ?? DEFAULT_DB_OUTPUT
    const voidSchema = yield* loadVoidSchema()
    const prisma = (yield* writeAuthModels(db)) ? [db.input] : []
    const code = yield* makeDbSchema(db, voidSchema)
    yield* emit(code, output, config)
    const diagrams = db.er === undefined ? [] : yield* makeErDiagrams(db, yield* loadErDiagram())
    const docs = db.docs === undefined ? [] : yield* makeDocs(db, yield* loadSchemaDocs())
    const written = yield* Effect.forEach([...diagrams, ...docs], writeOutputFile, {
      concurrency: 'unbounded',
    })
    return [...prisma, output, ...written]
  })
}

/**
 * Runs a config: the schema file of its `db` block, and the components and routes of its
 * `input` document. Returns the files written.
 */
export function voidCreator(config: VoidCreatorConfig) {
  return Effect.gen(function* () {
    // Both write files, so the routes are checked before either does.
    const plan = config.input === undefined ? undefined : yield* planRoutes(config.input, config)
    yield* checkOutputs(makeOutputs(config, plan?.components.files ?? []))
    const schema = config.db === undefined ? [] : yield* writeDbSchema(config.db, config)
    const routes = plan === undefined ? [] : yield* writeRoutes(plan, config)
    return [...schema, ...routes]
  })
}
