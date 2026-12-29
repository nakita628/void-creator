import path from 'node:path'

import type { ComponentAdapter, OpenAPI } from 'oas-truth'
import { makeSchemaDeclarations } from 'oas-truth'

import type { ComponentsTarget, VoidCreatorConfig } from '../config/index.js'
import { COMPONENTS_KINDS } from '../config/index.js'
import { COMPONENT_KINDS, makeComponentCode } from '../generator/components.js'
import { withImports } from '../helper/imports.js'

const DEFAULT_OUTPUT = 'src/components/index.ts'

type Target = {
  /** A `.ts` file, or the directory of a split target. */
  readonly output: string
  readonly split: boolean
  readonly exportTypes: boolean
}

/** A directory stands for its `index.ts`. */
function toFile(output: string) {
  return output.endsWith('.ts') ? output : path.join(output, 'index.ts')
}

function toTarget(target: ComponentsTarget): Target {
  const split = target.split ?? false
  return {
    // `./src/schemas` and `src/schemas/` are the directory of the files that are joined to them.
    output: split ? path.dirname(path.join(target.output, 'index.ts')) : toFile(target.output),
    split,
    exportTypes: target.exportTypes ?? false,
  }
}

/** The module a target is imported from: its file, or the `index.ts` of its directory. */
function moduleOf(target: Target) {
  return target.split ? path.join(target.output, 'index.ts') : target.output
}

/** The specifier one generated file imports another by: relative, without `.ts` or `/index`. */
export function toSpecifier(from: string, to: string) {
  const relative = path
    .relative(path.dirname(from), to.replace(/\.ts$/u, ''))
    .split(path.sep)
    .join('/')
    .replace(/(?:^|\/)index$/u, '')
  if (relative === '') return '.'
  return relative.startsWith('.') ? relative : `./${relative}`
}

/**
 * The specifier of a module under `src/` through the path alias that stands for it
 * (`src/components/index.ts` is `@/components`); `undefined` for a module anywhere else.
 */
export function toAliasSpecifier(pathAlias: string, to: string) {
  const relative = path.relative('src', to).split(path.sep).join('/')
  if (relative.startsWith('..') || path.isAbsolute(relative)) return undefined
  const prefix = pathAlias.endsWith('/') ? pathAlias : `${pathAlias}/`
  return `${prefix}${relative.replace(/\.ts$/u, '').replace(/(?:^|\/)index$/u, '')}`
}

type ComponentFile = {
  readonly path: string
  readonly code: string
  /** The option of the config that says where the file is: `components.schemas`. */
  readonly option: string
}

/**
 * The entries with a file name each in a split target. `index.ts` is the module that exports
 * them, so the component `Index` is in `index2.ts`, or the next that no component has.
 */
function besideIndex<T extends { readonly fileName: string }>(entries: readonly T[]) {
  const taken = new Set(entries.map((entry) => entry.fileName))
  const free = (count: number): string =>
    taken.has(`index${String(count)}`) ? free(count + 1) : `index${String(count)}`
  return entries.map((entry) =>
    entry.fileName === 'index' ? { ...entry, fileName: free(2) } : entry,
  )
}

/**
 * A split target gets one file per entry plus an `index.ts` that exports them all; otherwise
 * the entries share the target file. `module` turns the code of an entry into a module.
 */
function placeEntries(
  kind: (typeof COMPONENTS_KINDS)[number],
  target: Target,
  entries: readonly { readonly fileName: string; readonly code: string }[],
  module: (code: string, file: string) => string,
): readonly ComponentFile[] {
  if (entries.length === 0) return []
  const option = `components.${kind}`
  if (!target.split) {
    const code = entries.map((entry) => entry.code).join('\n\n')
    return [{ path: target.output, code: module(code, target.output), option }]
  }
  const files = entries.map((entry) => {
    const file = path.join(target.output, `${entry.fileName}.ts`)
    return { path: file, code: module(entry.code, file), option }
  })
  const barrel = entries
    .map((entry) => entry.fileName)
    .toSorted()
    .map((fileName) => `export * from './${fileName}'`)
    .join('\n')
  return [...files, { path: path.join(target.output, 'index.ts'), code: `${barrel}\n`, option }]
}

/**
 * The component modules of the document, and the module route files import the schemas from.
 *
 * Two modes, as takibi-hono's. Aggregate: no kind has a block, and every kind shares one
 * module, `components.output` or `src/components/index.ts`, the types of the schemas exported.
 * Per kind: a kind with a block is written where it says, the schemas to
 * `src/components/index.ts` unless they have one, and a kind with no block is not written.
 */
export function makeComponentFiles(
  openapi: OpenAPI,
  config: VoidCreatorConfig,
  adapter: ComponentAdapter,
): {
  readonly files: readonly ComponentFile[]
  readonly schemas: { readonly names: readonly string[]; readonly module: string }
} {
  const components = openapi.components ?? {}
  const configured = COMPONENTS_KINDS.filter((kind) => config.components?.[kind] !== undefined)
  const isAggregate = configured.length === 0
  const schemasTarget = isAggregate
    ? {
        output: toFile(config.components?.output ?? 'src/components'),
        split: false,
        exportTypes: true,
      }
    : toTarget(config.components?.schemas ?? { output: DEFAULT_OUTPUT })
  const declarations = besideIndex(
    makeSchemaDeclarations(components.schemas ?? {}, adapter, {
      exportTypes: schemasTarget.exportTypes,
      typeAlias: 'key',
    }),
  )
  const schemaNames = declarations.map((declaration) => declaration.varName)
  const libraryLines = (code: string) => [
    ...declarations.map((declaration) => declaration.importLine),
    adapter.renderImport({ code }),
  ]
  const schemas = { names: schemaNames, module: moduleOf(schemasTarget) }

  if (isAggregate) {
    const parts = [
      ...declarations.map((declaration) => declaration.code),
      ...COMPONENT_KINDS.flatMap((kind) =>
        makeComponentCode(kind, components, adapter, {
          exportTypes: false,
          readonly: false,
          split: false,
        }).map((entry) => entry.code),
      ),
    ]
    if (parts.length === 0) return { files: [], schemas }
    const code = parts.join('\n\n')
    return {
      files: [
        {
          path: schemasTarget.output,
          code: withImports(code, libraryLines(code)),
          option: 'components',
        },
      ],
      schemas,
    }
  }

  const schemasFrom = (file: string, declaration: (typeof declarations)[number]) =>
    schemasTarget.split && path.dirname(file) === schemasTarget.output
      ? `./${declaration.fileName}`
      : toSpecifier(file, moduleOf(schemasTarget))
  const schemaLines = (file: string) =>
    declarations
      // A split schema file does not import the schema it declares.
      .filter(
        (declaration) =>
          !schemasTarget.split ||
          path.join(schemasTarget.output, `${declaration.fileName}.ts`) !== file,
      )
      .map(
        (declaration) =>
          `import { ${declaration.varName} } from '${schemasFrom(file, declaration)}'`,
      )
  const schemaFiles = placeEntries('schemas', schemasTarget, declarations, (code, file) =>
    // Split schema files import each other by file name; a single file declares them all.
    withImports(code, [...libraryLines(code), ...(schemasTarget.split ? schemaLines(file) : [])]),
  )
  const componentFiles = COMPONENT_KINDS.flatMap((kind) => {
    const block = config.components?.[kind]
    if (block === undefined) return []
    const target = toTarget(block)
    return placeEntries(
      kind,
      target,
      besideIndex(makeComponentCode(kind, components, adapter, { ...target, readonly: false })),
      (code, file) => withImports(code, [...libraryLines(code), ...schemaLines(file)]),
    )
  })
  return { files: [...schemaFiles, ...componentFiles], schemas }
}
