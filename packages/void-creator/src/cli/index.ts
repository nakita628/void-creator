import { Console, Effect, Option } from 'effect'
import { Argument, CliError, Command, Flag } from 'effect/cli'

import manifest from '../../package.json' with { type: 'json' }
import { DEFAULT_CONFIG_FILE, parseConfig, readConfig, SCHEMA_LIBRARIES } from '../config/index.js'

const COMMAND_NAME = 'void-creator'

/** What `void-creator` accepts. */
const commandLine = {
  input: Argument.String('input').pipe(
    Argument.withDescription(
      'OpenAPI (.yaml, .yml, .json, http(s) URL) or TypeSpec (.tsp) document to generate from, without a config file',
    ),
    Argument.withMetavar('input.{yaml,yml,json,tsp}'),
    Argument.optional,
  ),
  output: Flag.String('output').pipe(
    Flag.withAlias('o'),
    Flag.withDescription('Routes directory (default: routes)'),
    Flag.withMetavar('dir'),
    Flag.optional,
  ),
  schema: Flag.Literals('schema', SCHEMA_LIBRARIES).pipe(
    Flag.withAlias('s'),
    Flag.withDescription('Schema library (default: zod)'),
    Flag.optional,
  ),
  basePath: Flag.String('base-path').pipe(
    Flag.withDescription('A prefix for every route, such as /api'),
    Flag.withMetavar('path'),
    Flag.optional,
  ),
  pathAlias: Flag.String('path-alias').pipe(
    Flag.withDescription('The import prefix that stands for src/, such as @/'),
    Flag.withMetavar('prefix'),
    Flag.optional,
  ),
  components: Flag.String('components').pipe(
    Flag.withDescription(
      'File or directory the components are written to (default: src/components/index.ts)',
    ),
    Flag.withMetavar('path'),
    Flag.optional,
  ),
  config: Flag.File('config', { mustExist: true }).pipe(
    Flag.withAlias('c'),
    Flag.withDescription(`Config file to run (default: ./${DEFAULT_CONFIG_FILE})`),
    Flag.withMetavar('file'),
    Flag.optional,
  ),
} as const

type Args = Command.Command.Config.Infer<typeof commandLine>

/** The usage block with one sentence on what was wrong with the command line. */
function usageError(message: string) {
  return new CliError.ShowHelp({
    commandPath: [COMMAND_NAME],
    errors: [new CliError.UserError({ cause: new Error(message), userMessage: message })],
  })
}

/** The config a command line without a config file stands for. */
function configOf(args: Args, input: string) {
  const output = Option.getOrUndefined(args.output)
  const schema = Option.getOrUndefined(args.schema)
  const basePath = Option.getOrUndefined(args.basePath)
  const pathAlias = Option.getOrUndefined(args.pathAlias)
  const components = Option.getOrUndefined(args.components)
  return parseConfig({
    input,
    ...(output !== undefined && { output }),
    ...(schema !== undefined && { schema }),
    ...(basePath !== undefined && { basePath }),
    ...(pathAlias !== undefined && { pathAlias }),
    ...(components !== undefined && { components: { output: components } }),
  })
}

/**
 * Runs the document named on the command line, or the config file.
 *
 * The generator pulls in the OpenAPI parser, oxc-parser and oxfmt. `--help`, `--version` and
 * every rejected command line must not pay for that, so it is loaded here rather than at
 * module scope.
 */
function generate(args: Args) {
  return Effect.gen(function* () {
    const configPath = Option.getOrUndefined(args.config)
    const input = Option.getOrUndefined(args.input)
    const hasFlags = [
      args.output,
      args.schema,
      args.basePath,
      args.pathAlias,
      args.components,
    ].some(Option.isSome)
    if (configPath !== undefined && (input !== undefined || hasFlags)) {
      return yield* usageError(
        '--config cannot be combined with <input> or the other flags: a config file names its own input and outputs.',
      )
    }
    if (input === undefined && hasFlags) {
      return yield* usageError(
        'The flags need an <input> document. Without one, void-creator runs a config file.',
      )
    }
    const config =
      input === undefined
        ? yield* readConfig(configPath).pipe(
            Effect.mapError((error) =>
              configPath === undefined && error.notFound === true
                ? usageError(error.message)
                : error,
            ),
          )
        : yield* configOf(args, input)
    const { voidCreator } = yield* Effect.promise(() => import('../core/index.js'))
    const written = yield* voidCreator(config)
    yield* Effect.forEach(written, (file) => Console.log(`  ${file}`))
    const sources = [
      ...(config.db === undefined ? [] : [config.db.input]),
      ...(config.input === undefined ? [] : [`${config.input} (${config.schema ?? 'zod'})`]),
    ]
    return yield* Console.log(
      `🌌 void-creator: ${sources.join(', ')} → ${String(written.length)} files ✅`,
    )
  }).pipe(
    Effect.mapError((error) =>
      CliError.isCliError(error)
        ? error
        : new CliError.UserError({ cause: error, userMessage: error.message }),
    ),
  )
}

const cli = Command.make(COMMAND_NAME, commandLine, generate).pipe(
  Command.withDescription('Generate Void routes from an OpenAPI or TypeSpec document'),
  Command.withExamples([
    {
      command: COMMAND_NAME,
      description: `Run the config in ./${DEFAULT_CONFIG_FILE}`,
    },
    {
      command: `${COMMAND_NAME} openapi.yaml --base-path /api`,
      description: 'Write src/components/index.ts and a route file per path under routes/api',
    },
    {
      command: `${COMMAND_NAME} openapi.yaml -o src/routes --schema valibot`,
      description: 'Another routes directory and schema library',
    },
  ]),
)

/** Runs `void-creator` on the arguments of the process. */
export function voidCreatorCli() {
  return Command.run(cli, { version: manifest.version })
}
