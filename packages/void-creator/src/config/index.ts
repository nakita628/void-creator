import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import { Data, Effect, FileSystem, Schema, SchemaIssue } from 'effect'
import type { FormatConfig } from 'oxfmt'

export const DEFAULT_CONFIG_FILE = 'void-creator.config.ts'

/** The libraries Void's `withValidator` takes and oas-truth writes: Standard Schema ones. */
export const SCHEMA_LIBRARIES = ['zod', 'valibot', 'arktype'] as const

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

const ConfigSchema = Schema.Struct({
  /** `.yaml`, `.yml`, `.json`, `.tsp`, or the http(s) URL of an OpenAPI document. */
  input: InputSchema,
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
  return decodeConfig(config).pipe(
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
