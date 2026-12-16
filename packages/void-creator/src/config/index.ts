import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import type { BetterAuthOptions } from 'better-auth'
import { Data, Effect, FileSystem, Schema, SchemaIssue } from 'effect'
import type { FormatConfig } from 'oxfmt'

export const DEFAULT_CONFIG_FILE = 'void-creator.config.ts'

/** The libraries Void's `withValidator` takes and oas-truth writes: Standard Schema ones. */
export const SCHEMA_LIBRARIES = ['zod', 'valibot', 'arktype'] as const

/** The libraries hooks are written for: one per client Void ships, and SWR for React. */
export const HOOK_LIBRARIES = [
  'swr',
  'tanstack-query',
  'vue-query',
  'svelte-query',
  'solid-query',
] as const

export const COMPONENTS_KINDS = [
  'schemas',
  'parameters',
  'headers',
  'securitySchemes',
  'requestBodies',
  'responses',
  'examples',
  'links',
  'callbacks',
  'pathItems',
  'mediaTypes',
] as const

/**
 * `Schema.declare` over the template literals keeps the literal type on both sides, so
 * `defineConfig` rejects a wrong extension while it is typed, and lets the message say which
 * extensions are meant.
 */
const InputSchema = Schema.declare<
  | `${string}.yaml`
  | `${string}.yml`
  | `${string}.json`
  | `${string}.tsp`
  | `http://${string}`
  | `https://${string}`
>(
  Schema.is(
    Schema.Union([
      Schema.TemplateLiteral([Schema.String, Schema.Literals(['.yaml', '.yml', '.json', '.tsp'])]),
      // A document behind a URL is fetched whatever its path ends in (`/api/v1-json`).
      Schema.TemplateLiteral([Schema.Literals(['http://', 'https://']), Schema.String]),
    ]),
  ),
  { message: 'must be .yaml | .yml | .json | .tsp, or an http(s) URL' },
)

/** The same construction as `InputSchema`, for the Prisma schema a `db` block reads. */
const PrismaInputSchema = Schema.declare<`${string}.prisma`>(
  Schema.is(Schema.TemplateLiteral([Schema.String, Schema.Literal('.prisma')])),
  { message: 'must be a .prisma file' },
)

const PathSchema = Schema.String.check(
  Schema.isPattern(/./u, { message: 'must be a file or directory path' }),
)

/**
 * Where the components of one kind are written: a `.ts` file, or a directory, which stands
 * for its `index.ts`. `split: true` writes a file per component into the directory, and an
 * `index.ts` that exports them all. Each member pins `split`, so the failure reported is the
 * one inside the matching branch.
 */
const TargetSchema = Schema.Union([
  Schema.Struct({
    split: Schema.Literal(true),
    output: Schema.String.check(
      Schema.isPattern(/^(?!.*\.ts$).+/u, { message: 'must be a directory, not a .ts file' }),
    ),
    exportTypes: Schema.optionalKey(Schema.Boolean),
  }),
  Schema.Struct({
    split: Schema.optionalKey(Schema.Literal(false)),
    output: PathSchema,
    exportTypes: Schema.optionalKey(Schema.Boolean),
  }),
])

/**
 * The tables Void's Better Auth owns. Void generates them into `.void/better-auth-schema.ts` and
 * hands them out as `@auth-schema`, so `db/schema.ts` must not declare them again: a model
 * mapped to one is left out, and a foreign key to it references the table Void exports.
 */
const DbAuthSchema = Schema.Struct({
  /**
   * The Better Auth options of the project's auth config, as far as they decide the tables:
   * `plugins`, and a `modelName` that renames a table. Without them the tables are Better Auth's
   * own (`user`, `session`, `account`, `verification`).
   */
  options: Schema.optionalKey(
    Schema.declare<BetterAuthOptions>(
      (value): value is BetterAuthOptions => typeof value === 'object' && value !== null,
      {
        message: 'must be the Better Auth options',
      },
    ),
  ),
  /**
   * Also write the models of Better Auth (`User`, `Session`, ...) into the Prisma schema, so the
   * project's own models can relate to them (default `true`). `false` leaves the Prisma schema
   * as it is: the models mapped to the auth tables are then written by hand.
   */
  models: Schema.optionalKey(Schema.Boolean),
  /** What `db/schema.ts` imports the tables from (default `'@auth-schema'`). */
  module: Schema.optionalKey(
    Schema.String.check(
      Schema.isPattern(/./u, { message: "must be a module specifier such as '@auth-schema'" }),
    ),
  ),
  /**
   * SQL table name to the name it is exported under (`{ user: 'userTable' }`). These are added
   * to the tables of `options`.
   */
  tables: Schema.optionalKey(
    Schema.Record(
      Schema.String,
      Schema.String.check(
        Schema.isPattern(/^[A-Za-z_$][\w$]*$/u, { message: 'must be an exported name' }),
      ),
    ),
  ),
})

const ThemeSchema = Schema.Literals(['light', 'dark'])

const WireStyleSchema = Schema.Literals(['curved', 'orthogonal'])

const ErOutputSchema = Schema.String.check(
  Schema.isPattern(/\.(?:md|dbml|svg|png)$/u, {
    message: 'must be a .md | .dbml | .svg | .png file',
  }),
)

/** The ER diagram of the Prisma schema, written by hekireki's `erDiagram` (hekireki 0.65.0). */
const DbErSchema = Schema.Struct({
  /**
   * The file, or the files, one per format: Mermaid in Markdown (`.md`), DBML (`.dbml`), or a
   * drawing (`.svg`, `.png`).
   */
  output: Schema.Union([ErOutputSchema, Schema.Array(ErOutputSchema)]),
  /** The colours of a drawing (default `'light'`). */
  theme: Schema.optionalKey(ThemeSchema),
  /** How the wires of a drawing run (default `'curved'`). */
  wireStyle: Schema.optionalKey(WireStyleSchema),
})

/** The docs of the Prisma schema, written by hekireki's `schemaDocs` (hekireki 0.65.0). */
const DbDocsSchema = Schema.Struct({
  /** The directory `README.md`, `er.svg` and `tables/<Model>.svg` are written into. */
  output: PathSchema,
  /** The colours of the drawings (default `'light'`). */
  theme: Schema.optionalKey(ThemeSchema),
  /** How the wires of the drawings run (default `'curved'`). */
  wireStyle: Schema.optionalKey(WireStyleSchema),
  /** The library the queries are written in (default `'prisma'`). */
  client: Schema.optionalKey(Schema.Literals(['prisma', 'drizzle', 'kysely'])),
})

const DbSchema = Schema.Struct({
  /** The Prisma schema the tables are written from. */
  input: PrismaInputSchema,
  /** Void's schema file (default `'db/schema.ts'`). */
  output: Schema.optionalKey(
    Schema.String.check(Schema.isPattern(/\.ts$/u, { message: 'must be a .ts file' })),
  ),
  /** Also write each table's `relations`, which `db.query` reads `with` from. */
  relation: Schema.optionalKey(Schema.Boolean),
  /** `true` is Better Auth's own tables; an object says which options and plugins add to them. */
  auth: Schema.optionalKey(Schema.Union([Schema.Boolean, DbAuthSchema])),
  /** Also write the ER diagram of the Prisma schema, the auth tables among them. */
  er: Schema.optionalKey(DbErSchema),
  /** Also write the docs of the Prisma schema, the auth tables among them. */
  docs: Schema.optionalKey(DbDocsSchema),
})

/**
 * The hooks of one library, written into one module over the `fetch` of the client Void ships
 * for its framework. The types are the routes' own, which `void prepare` writes into
 * `.void/routes.d.ts`.
 */
const HooksSchema = Schema.Struct({
  /** The file the hooks are written to. */
  output: Schema.String.check(Schema.isPattern(/\.ts$/u, { message: 'must be a .ts file' })),
})

const ConfigSchema = Schema.Struct({
  /**
   * `.yaml`, `.yml`, `.json`, `.tsp`, or the http(s) URL of an OpenAPI document, which the
   * routes are written from. A config names an `input`, a `db` block, or both.
   */
  input: Schema.optionalKey(InputSchema),
  /** Writes Void's `db/schema.ts` from a Prisma schema. Needs `hekireki` installed. */
  db: Schema.optionalKey(DbSchema),
  /** The validation library of the generated schemas (default `'zod'`). */
  schema: Schema.optionalKey(Schema.Literals(SCHEMA_LIBRARIES)),
  /** Void's routes directory (default `'routes'`; `'src/routes'` with `sourceDir: 'src'`). */
  output: Schema.optionalKey(PathSchema),
  /** A prefix for every route: `'/api'` writes `/pets` to `routes/api/pets.ts`. */
  basePath: Schema.optionalKey(
    Schema.String.check(Schema.isPattern(/^\//u, { message: "must start with '/'" })),
  ),
  /**
   * The import prefix that stands for `src/` (`'@/'` with tsconfig `paths`, `'#/'` with
   * package.json `imports`). A route file imports the components under `src/` through it;
   * without it, and for components outside `src/`, the import is relative.
   */
  pathAlias: Schema.optionalKey(
    Schema.String.check(
      Schema.isPattern(/./u, { message: "must be an import prefix such as '@/'" }),
    ),
  ),
  /**
   * Where the components of the document are written. Without a block of a kind, every kind
   * shares one module: `output`, or `src/components/index.ts`. With one, each kind that has a
   * block is written where it says (the schemas to `src/components/index.ts` unless they have
   * one), and a kind with no block is not written.
   */
  components: Schema.optionalKey(
    Schema.Struct({
      output: Schema.optionalKey(PathSchema),
      schemas: Schema.optionalKey(TargetSchema),
      parameters: Schema.optionalKey(TargetSchema),
      headers: Schema.optionalKey(TargetSchema),
      securitySchemes: Schema.optionalKey(TargetSchema),
      requestBodies: Schema.optionalKey(TargetSchema),
      responses: Schema.optionalKey(TargetSchema),
      examples: Schema.optionalKey(TargetSchema),
      links: Schema.optionalKey(TargetSchema),
      callbacks: Schema.optionalKey(TargetSchema),
      pathItems: Schema.optionalKey(TargetSchema),
      mediaTypes: Schema.optionalKey(TargetSchema),
    }),
  ),
  /** `useSWR` and `useSWRMutation` hooks, over `void/client/react`. */
  swr: Schema.optionalKey(HooksSchema),
  /** `@tanstack/react-query` hooks, over `void/client/react`. */
  'tanstack-query': Schema.optionalKey(HooksSchema),
  /** `@tanstack/vue-query` hooks, over `void/client/vue`. */
  'vue-query': Schema.optionalKey(HooksSchema),
  /** `@tanstack/svelte-query` hooks, over `void/client/svelte`. */
  'svelte-query': Schema.optionalKey(HooksSchema),
  /** `@tanstack/solid-query` hooks, over `void/client/solid`. */
  'solid-query': Schema.optionalKey(HooksSchema),
  /** oxfmt options for the generated code. */
  format: Schema.optionalKey(
    Schema.declare<FormatConfig>(
      (value): value is FormatConfig =>
        typeof value === 'object' && value !== null && !Array.isArray(value),
      { message: 'must be an oxfmt FormatConfig object' },
    ),
  ),
})

export type VoidCreatorConfig = typeof ConfigSchema.Type

export type ComponentsTarget = typeof TargetSchema.Type

export type DbConfig = typeof DbSchema.Type

export class ConfigError extends Data.TaggedError('ConfigError')<{
  readonly message: string
  /** The config file is not there, as opposed to being there and wrong. */
  readonly notFound?: boolean
}> {}

const decodeConfig = Schema.decodeUnknownEffect(ConfigSchema, { onExcessProperty: 'error' })
const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1()

/**
 * Validates an already-loaded config object. The first issue is reported as
 * `<a.b.c>: <message>`: a config is written by hand, so naming the field matters more than
 * listing every consequence of it.
 */
export function parseConfig(config: unknown) {
  return Effect.gen(function* () {
    const decoded = yield* decodeConfig(config).pipe(
      Effect.mapError((error) => {
        const issue = formatIssue(error.issue).issues[0]
        if (issue === undefined) return new ConfigError({ message: 'Invalid config' })
        const path = (issue.path ?? [])
          .map((segment) => String(typeof segment === 'object' ? segment.key : segment))
          .join('.')
        const prefix = path === '' ? '' : `${path}: `
        return new ConfigError({ message: `Invalid config: ${prefix}${issue.message}` })
      }),
    )
    if (decoded.input === undefined && decoded.db === undefined) {
      return yield* new ConfigError({
        message: 'Invalid config: name an `input` document, a `db` block, or both',
      })
    }
    const hooks = HOOK_LIBRARIES.find((library) => decoded[library] !== undefined)
    if (decoded.input === undefined && hooks !== undefined) {
      return yield* new ConfigError({
        message: `Invalid config: ${hooks}: the hooks are written from an \`input\` document`,
      })
    }
    return decoded
  })
}

// A module specifier is imported once per process, so a reload of the same config file
// would get the copy from before the edit. The counter makes each reload a new specifier.
let reloadCount = 0

/**
 * Loads and validates a config file, resolved against the current directory. `reload`
 * re-reads a config that has already been imported (the Vite plugin after an edit).
 */
export function readConfig(configPath: string = DEFAULT_CONFIG_FILE, reload = false) {
  return Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const abs = resolve(process.cwd(), configPath)
    const found = yield* fs.exists(abs).pipe(Effect.orElseSucceed(() => false))
    if (!found) {
      return yield* new ConfigError({
        message: `Config not found: ${abs}\nCreate ${DEFAULT_CONFIG_FILE} in the current directory, or name a document: void-creator openapi.yaml`,
        notFound: true,
      })
    }
    const href = pathToFileURL(abs).href
    const specifier = reload ? `${href}?reload=${String((reloadCount += 1))}` : href
    const mod: unknown = yield* Effect.tryPromise({
      try: () => import(/* @vite-ignore */ specifier),
      catch: (error) =>
        new ConfigError({ message: error instanceof Error ? error.message : String(error) }),
    })
    if (
      typeof mod !== 'object' ||
      mod === null ||
      !('default' in mod) ||
      mod.default === undefined
    ) {
      return yield* new ConfigError({
        message: `Config must export default object from ${abs}\nDid you forget \`export default defineConfig({ ... })\`?`,
      })
    }
    return yield* parseConfig(mod.default)
  })
}

export function defineConfig(config: typeof ConfigSchema.Encoded) {
  return config
}
