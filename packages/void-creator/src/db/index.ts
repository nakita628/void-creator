import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { getAuthTables } from 'better-auth/db'
import { Data, Effect, Option, Schema } from 'effect'

import type { DbConfig } from '../config/index.js'
import { readFile } from '../file/index.js'

export class DbError extends Data.TaggedError('DbError')<{
  readonly message: string
}> {}

export const DEFAULT_DB_OUTPUT = 'db/schema.ts'

const DEFAULT_AUTH_MODULE = '@auth-schema'

/** Tables `db/schema.ts` references and does not declare. */
export type ExternalTables = {
  /** What the tables are imported from. */
  readonly module: string
  /** SQL table name to the name it is exported under. */
  readonly tables: Readonly<{ [key: string]: string }>
}

/** What hekireki's `voidSchema` takes. */
export type VoidSchemaOptions = {
  /** The path of the Prisma schema. */
  readonly schema: string
  readonly relation?: boolean
  readonly external?: ExternalTables
}

export type VoidSchema = (options: VoidSchemaOptions) => string | Promise<string>

const HEKIREKI = 'hekireki'

/** The `exports` of a manifest, as far as the entry asked for. */
function manifestSchema(entry: string) {
  return Schema.fromJsonString(
    Schema.Struct({
      exports: Schema.Struct({
        [entry]: Schema.Union([Schema.String, Schema.Struct({ import: Schema.String })]),
      }),
    }),
  )
}

/**
 * The name Void exports an auth table under: Better Auth's key, made an identifier, and `Table`
 * (`userTable`, `organizationTable`). It is what Void's own generator of
 * `.void/better-auth-schema.ts` does, and what `@auth-schema` hands out.
 */
function exportName(key: string) {
  const name = key.replaceAll(/[^\w$]/gu, '_')
  return `${/^[A-Za-z_$]/u.test(name) ? name : `_${name}`}Table`
}

/**
 * The tables the `auth` of a `db` block stands for, or `undefined` when it has none. They come
 * from `getAuthTables` of better-auth, the function Void itself generates its auth schema with,
 * so they are known without `void prepare` having run: Better Auth's own tables, the ones each
 * plugin of `auth.options` adds, and the names `auth.options` renames them to.
 */
export function resolveAuthTables(db: DbConfig) {
  return Effect.gen(function* () {
    if (db.auth === undefined || db.auth === false) return undefined
    const auth = db.auth === true ? {} : db.auth
    const generated = yield* Effect.try({
      try: () =>
        Object.fromEntries(
          Object.entries(getAuthTables(auth.options ?? {})).map(
            ([key, table]) => [table.modelName, exportName(key)] as const,
          ),
        ),
      catch: (error) =>
        new DbError({
          message: `db.auth.options: ${error instanceof Error ? error.message : String(error)}`,
        }),
    })
    const external: ExternalTables = {
      module: auth.module ?? DEFAULT_AUTH_MODULE,
      tables: { ...generated, ...auth.tables },
    }
    return external
  })
}

function isVoidSchemaModule(mod: unknown): mod is { readonly voidSchema: VoidSchema } {
  return (
    typeof mod === 'object' &&
    mod !== null &&
    'voidSchema' in mod &&
    typeof mod.voidSchema === 'function'
  )
}

/** A directory and each of its parents, nearest first. */
function ancestors(dir: string): readonly string[] {
  const parent = path.dirname(dir)
  return parent === dir ? [dir] : [dir, ...ancestors(parent)]
}

/**
 * The manifest of a package and its path, as a module in `from` would get it, or `undefined`
 * when it is not installed.
 *
 * The `node_modules` of each parent directory is walked by hand. The packages looked up are ESM
 * only, which `require.resolve` does not resolve, and `require.resolve` also reads `NODE_PATH`,
 * which `pnpm run` points at its store, where a package some other one depends on would answer
 * for one the project does not have.
 */
function findManifest(name: string, from: string) {
  return Effect.gen(function* () {
    for (const dir of ancestors(from)) {
      const manifestPath = path.join(dir, 'node_modules', name, 'package.json')
      const manifest = yield* readFile(manifestPath)
      if (manifest !== null) return { manifestPath, manifest }
    }
    return undefined
  })
}

/**
 * An entry of a package, as a module in `from` would import it: `'NotInstalled'` without the
 * package, `'NoEntry'` when its manifest does not export the entry. The manifest says where
 * the entry is.
 */
function importEntry(name: string, entry: `./${string}`, from: string) {
  return Effect.gen(function* () {
    const found = yield* findManifest(name, from)
    if (found === undefined) return 'NotInstalled' as const
    const manifest = Option.getOrUndefined(
      Schema.decodeUnknownOption(manifestSchema(entry))(found.manifest),
    )
    const target = manifest?.exports[entry]
    if (target === undefined) return 'NoEntry' as const
    const file = path.resolve(
      path.dirname(found.manifestPath),
      typeof target === 'string' ? target : target.import,
    )
    const mod: unknown = yield* Effect.tryPromise({
      try: () => import(/* @vite-ignore */ pathToFileURL(file).href),
      catch: (error) =>
        new DbError({
          message: `${name}/${entry.slice(2)} could not be loaded: ${error instanceof Error ? error.message : String(error)}`,
        }),
    })
    return { mod }
  })
}

/**
 * hekireki's generator of Void's `db/schema.ts`, from the `hekireki` of the project.
 *
 * hekireki is the project's dependency, not void-creator's: a project without a Prisma schema
 * does not install it. So it is looked up from the current directory, where the project's
 * `node_modules` is, and not from void-creator's own, which a strict layout (pnpm) keeps apart.
 */
export function loadVoidSchema() {
  return Effect.gen(function* () {
    const entry = yield* importEntry(HEKIREKI, './void', process.cwd())
    if (entry === 'NotInstalled') {
      return yield* new DbError({
        message: `The db block needs ${HEKIREKI}, which writes Void's schema from a Prisma schema, and it is not installed. Install it: npm install -D ${HEKIREKI}`,
      })
    }
    if (entry === 'NoEntry' || !isVoidSchemaModule(entry.mod)) {
      return yield* new DbError({
        message: `The ${HEKIREKI} installed has no \`voidSchema\` (${HEKIREKI}/void, from 0.63.0). Update it: npm install -D ${HEKIREKI}@latest`,
      })
    }
    return entry.mod.voidSchema
  })
}

/** The code of Void's schema file for a `db` block. */
export function makeDbSchema(db: DbConfig, voidSchema: VoidSchema) {
  return Effect.gen(function* () {
    const external = yield* resolveAuthTables(db)
    return yield* Effect.tryPromise({
      try: async () =>
        voidSchema({
          schema: db.input,
          ...(db.relation !== undefined && { relation: db.relation }),
          ...(external !== undefined && { external }),
        }),
      catch: (error) =>
        new DbError({
          message: `${db.input}: ${error instanceof Error ? error.message : String(error)}`,
        }),
    })
  })
}
