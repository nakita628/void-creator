import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { prismaAdapter } from 'better-auth/adapters/prisma'
import { getAuthTables } from 'better-auth/db'
import { Data, Effect, Option, Schema } from 'effect'

import type { DbConfig } from '../config/index.js'
import { mkdir, readFile, writeFile } from '../file/index.js'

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

const ER_FORMATS = ['md', 'dbml', 'svg', 'png'] as const

/** What hekireki's `erDiagram` takes. `theme` and `wireStyle` are a drawing's (`svg`, `png`). */
export type ErDiagramOptions = {
  readonly schema: string
  readonly format: (typeof ER_FORMATS)[number]
  readonly theme?: 'light' | 'dark'
  readonly wireStyle?: 'curved' | 'orthogonal'
}

export type ErDiagram = (
  options: ErDiagramOptions,
) => string | Uint8Array | Promise<string | Uint8Array>

/** What hekireki's `schemaDocs` takes. */
export type SchemaDocsOptions = {
  readonly schema: string
  readonly theme?: 'light' | 'dark'
  readonly wireStyle?: 'curved' | 'orthogonal'
  readonly client?: 'prisma' | 'drizzle' | 'kysely'
}

/** A file to write: its path, and the text or the bytes (a PNG) it holds. */
export type OutputFile = {
  readonly path: string
  readonly content: string | Uint8Array
}

export type SchemaDocs = (
  options: SchemaDocsOptions,
) => readonly OutputFile[] | Promise<readonly OutputFile[]>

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

/** The `provider` of the datasource of a Prisma schema. */
const PROVIDER = /datasource\s+\w+\s*\{[^}]*?\bprovider\s*=\s*"(?<provider>[^"]+)"/u

/** The providers Better Auth's Prisma adapter knows, which is every provider of Prisma. */
const decodeProvider = Schema.decodeUnknownOption(
  Schema.Literals(['sqlite', 'cockroachdb', 'mysql', 'postgresql', 'sqlserver', 'mongodb']),
)

/** Void's database without a configuration is D1, which is what a new Prisma schema is for. */
const DEFAULT_PROVIDER = 'sqlite'

/**
 * Writes the models of Better Auth into the Prisma schema of a `db` block: `User`, `Session`,
 * `Account`, `Verification` and the ones of each plugin, mapped to the tables Void owns. The
 * project's own models can then relate to them, and hekireki reads one schema.
 *
 * The models are what `generatePrismaSchema` of better-auth's CLI (`auth/api`) answers, which is
 * what `auth generate` writes for the Prisma adapter: a model that is already there keeps its
 * fields and gets the ones it lacks, and a schema that is not there is started. Returns whether
 * the schema was written; it is not when every model is already in it.
 */
export function writeAuthModels(db: DbConfig) {
  return Effect.gen(function* () {
    if (db.auth === undefined || db.auth === false) return false
    const auth = db.auth === true ? {} : db.auth
    if (auth.models === false) return false
    const current = yield* readFile(db.input)
    const declared = current === null ? undefined : PROVIDER.exec(current)?.groups?.provider
    const provider = Option.getOrUndefined(decodeProvider(declared ?? DEFAULT_PROVIDER))
    if (provider === undefined) {
      return yield* new DbError({
        message: `${db.input}: the datasource provider "${String(declared)}" is not one Better Auth writes models for`,
      })
    }
    const options = auth.options ?? {}
    const code = yield* Effect.tryPromise({
      try: async () => {
        // The CLI of better-auth takes most of a second to load, which a config without auth
        // does not have to wait for.
        const { generatePrismaSchema } = await import('auth/api')
        // The generator asks the adapter for the provider alone, so the client is never called.
        const adapter = prismaAdapter({}, { provider })(options)
        const result = await generatePrismaSchema({ file: db.input, adapter, options })
        return result.code
      },
      catch: (error) =>
        new DbError({
          message: `db.auth: the Better Auth models could not be written into ${db.input}: ${error instanceof Error ? error.message : String(error)}`,
        }),
    })
    // An empty answer is a schema that already has every model.
    if (code === undefined || code.trim() === '') return false
    yield* mkdir(path.dirname(db.input))
    yield* writeFile(db.input, code.trimStart())
    return true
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

function isErDiagramModule(mod: unknown): mod is { readonly erDiagram: ErDiagram } {
  return (
    typeof mod === 'object' &&
    mod !== null &&
    'erDiagram' in mod &&
    typeof mod.erDiagram === 'function'
  )
}

function isSchemaDocsModule(mod: unknown): mod is { readonly schemaDocs: SchemaDocs } {
  return (
    typeof mod === 'object' &&
    mod !== null &&
    'schemaDocs' in mod &&
    typeof mod.schemaDocs === 'function'
  )
}

/**
 * An entry of the `hekireki` of the project, or `undefined` when the one installed is from
 * before the entry was exported.
 *
 * hekireki is the project's dependency, not void-creator's: a project without a Prisma schema
 * does not install it. So it is looked up from the current directory, where the project's
 * `node_modules` is, and not from void-creator's own, which a strict layout (pnpm) keeps apart.
 */
function importHekireki(entry: `./${string}`) {
  return Effect.gen(function* () {
    const found = yield* importEntry(HEKIREKI, entry, process.cwd())
    if (found === 'NotInstalled') {
      return yield* new DbError({
        message: `The db block needs ${HEKIREKI}, which writes Void's schema from a Prisma schema, and it is not installed. Install it: npm install -D ${HEKIREKI}`,
      })
    }
    return found === 'NoEntry' ? undefined : found.mod
  })
}

/** The hekireki installed is from before a function was exported. */
function outdated(name: string, entry: string, since: string) {
  return new DbError({
    message: `The ${HEKIREKI} installed has no \`${name}\` (${HEKIREKI}/${entry}, from ${since}). Update it: npm install -D ${HEKIREKI}@latest`,
  })
}

/** hekireki's generator of Void's `db/schema.ts`, from the `hekireki` of the project. */
export function loadVoidSchema() {
  return Effect.gen(function* () {
    const mod = yield* importHekireki('./void')
    if (!isVoidSchemaModule(mod)) return yield* outdated('voidSchema', 'void', '0.63.0')
    return mod.voidSchema
  })
}

/** hekireki's generator of the ER diagram, from the `hekireki` of the project. */
export function loadErDiagram() {
  return Effect.gen(function* () {
    const mod = yield* importHekireki('./er')
    if (!isErDiagramModule(mod)) return yield* outdated('erDiagram', 'er', '0.65.0')
    return mod.erDiagram
  })
}

/** hekireki's generator of the schema's docs, from the `hekireki` of the project. */
export function loadSchemaDocs() {
  return Effect.gen(function* () {
    const mod = yield* importHekireki('./docs')
    if (!isSchemaDocsModule(mod)) return yield* outdated('schemaDocs', 'docs', '0.65.0')
    return mod.schemaDocs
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

const decodeErFormat = Schema.decodeUnknownOption(Schema.Literals(ER_FORMATS))

/**
 * One ER diagram, in the format of the extension of its output. `theme` and `wireStyle` go to
 * the drawings alone, as hekireki refuses them for a format that does not read them.
 */
function makeErDiagram(
  input: string,
  er: NonNullable<DbConfig['er']>,
  output: string,
  erDiagram: ErDiagram,
) {
  return Effect.gen(function* () {
    const format = Option.getOrUndefined(decodeErFormat(path.extname(output).slice(1)))
    if (format === undefined) {
      return yield* new DbError({
        message: `${output}: an ER diagram is a .md | .dbml | .svg | .png file`,
      })
    }
    const isDrawing = format === 'svg' || format === 'png'
    const content = yield* Effect.tryPromise({
      try: async () =>
        erDiagram({
          schema: input,
          format,
          ...(isDrawing && er.theme !== undefined && { theme: er.theme }),
          ...(isDrawing && er.wireStyle !== undefined && { wireStyle: er.wireStyle }),
        }),
      catch: (error) =>
        new DbError({
          message: `${input}: ${error instanceof Error ? error.message : String(error)}`,
        }),
    })
    const file: OutputFile = { path: output, content }
    return file
  })
}

/** The ER diagrams of the `er` of a `db` block: one per output. */
export function makeErDiagrams(db: DbConfig, erDiagram: ErDiagram) {
  return Effect.gen(function* () {
    const er = db.er
    if (er === undefined) return []
    const outputs = typeof er.output === 'string' ? [er.output] : er.output
    return yield* Effect.forEach(outputs, (output) =>
      makeErDiagram(db.input, er, output, erDiagram),
    )
  })
}

/** The files of the schema's docs for the `docs` of a `db` block, under its directory. */
export function makeDocs(db: DbConfig, schemaDocs: SchemaDocs) {
  return Effect.gen(function* () {
    const docs = db.docs
    if (docs === undefined) return []
    const files = yield* Effect.tryPromise({
      try: async () =>
        schemaDocs({
          schema: db.input,
          ...(docs.theme !== undefined && { theme: docs.theme }),
          ...(docs.wireStyle !== undefined && { wireStyle: docs.wireStyle }),
          ...(docs.client !== undefined && { client: docs.client }),
        }),
      catch: (error) =>
        new DbError({
          message: `${db.input}: ${error instanceof Error ? error.message : String(error)}`,
        }),
    })
    return files.map((file): OutputFile => ({
      path: path.join(docs.output, file.path),
      content: file.content,
    }))
  })
}
