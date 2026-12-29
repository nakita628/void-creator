import path from 'node:path'

import { isRecord } from 'oas-truth'
import { parseSync } from 'oxc-parser'

/** An import statement, reduced to what merging two of one module needs. */
export type ImportEntry = {
  readonly from: string
  readonly defaultName: string | undefined
  readonly namespace: string | undefined
  readonly named: readonly { readonly imported: string; readonly local: string }[]
}

export function parse(code: string) {
  // oxlint-disable-next-line node/no-sync -- parses a string in memory; nothing is read or awaited
  const { program, comments, errors } = parseSync('module.ts', code, {
    lang: 'ts',
    sourceType: 'module',
  })
  return { body: program.body, comments, errors }
}

export type Statement = ReturnType<typeof parse>['body'][number]

/** A value import as an entry; `undefined` for any other statement, `import type` included. */
export function toImportEntry(statement: Statement): ImportEntry | undefined {
  if (statement.type !== 'ImportDeclaration' || statement.importKind === 'type') return undefined
  const names = statement.specifiers.map((specifier) => {
    if (specifier.type === 'ImportDefaultSpecifier') {
      return { kind: 'default', local: specifier.local.name, imported: 'default' } as const
    }
    if (specifier.type === 'ImportNamespaceSpecifier') {
      return { kind: 'namespace', local: specifier.local.name, imported: '*' } as const
    }
    const imported =
      specifier.imported.type === 'Identifier' ? specifier.imported.name : specifier.imported.value
    const prefix = specifier.importKind === 'type' ? 'type ' : ''
    return { kind: 'named', local: specifier.local.name, imported: `${prefix}${imported}` } as const
  })
  return {
    from: statement.source.value,
    defaultName: names.find((name) => name.kind === 'default')?.local,
    namespace: names.find((name) => name.kind === 'namespace')?.local,
    named: names.filter((name) => name.kind === 'named'),
  }
}

/** The value imports of a block of import lines. */
export function toImportEntries(importLines: string) {
  return parse(importLines).body.flatMap((statement) => {
    const entry = toImportEntry(statement)
    return entry === undefined ? [] : [entry]
  })
}

/** Whether the code names an identifier: as a word of its own, spread or not, and not a property. */
export function isReferenced(name: string, code: string) {
  const escaped = name.replaceAll(/[$]/gu, '\\$&')
  return new RegExp(`(?<![\\w$]|(?<!\\.\\.)\\.)${escaped}(?![\\w$])`, 'u').test(code)
}

function renderImport(entry: ImportEntry) {
  const named = entry.named.map(({ imported, local }) =>
    imported === local || imported === `type ${local}` ? imported : `${imported} as ${local}`,
  )
  // A namespace cannot share a statement with named imports.
  const head = [
    entry.defaultName,
    entry.namespace === undefined ? undefined : `* as ${entry.namespace}`,
  ]
    .filter((part) => part !== undefined)
    .join(', ')
  const lines = [
    head === '' ? undefined : `import ${head} from '${entry.from}'`,
    named.length === 0 ? undefined : `import { ${named.join(', ')} } from '${entry.from}'`,
  ]
  return lines.filter((line) => line !== undefined).join('\n')
}

type ImportedName = {
  readonly kind: 'default' | 'namespace' | 'named'
  readonly imported: string
  readonly local: string
}

function toImportedNames({ defaultName, namespace, named }: ImportEntry): readonly ImportedName[] {
  return [
    ...(defaultName === undefined
      ? []
      : [{ kind: 'default', imported: 'default', local: defaultName } as const]),
    ...(namespace === undefined
      ? []
      : [{ kind: 'namespace', imported: '*', local: namespace } as const]),
    ...named.map((name) => ({ kind: 'named', ...name }) as const),
  ]
}

/**
 * Whether two imports of one module that declare one name are the same thing: they import the
 * same export, or neither renames what it imports. The `z` of `* as z`, `{ z }` and a default `z`
 * is the library, and that of `{ coerce as z }` is not.
 */
function isSameImport(a: ImportedName, b: ImportedName) {
  const [first = '', second = ''] = [a, b].map(({ imported }) => imported.replace(/^type /u, ''))
  const own = new Set(['*', 'default', a.local])
  return a.local === b.local && (first === second || (own.has(first) && own.has(second)))
}

/**
 * Import lines, a module at a time: every `required` entry, and of the `candidates` what the
 * code names. The modules of `required` come first, each in the order it is first seen. What
 * two entries of a module import is imported once, as the first of them does. Two that give one
 * name to different things both stay: the module then fails to load, where dropping one would
 * hand its code the other.
 */
export function makeImports(
  required: readonly ImportEntry[],
  candidates: readonly ImportEntry[],
  code: string,
) {
  const referenced = candidates.map((entry) => ({
    from: entry.from,
    defaultName:
      entry.defaultName !== undefined && isReferenced(entry.defaultName, code)
        ? entry.defaultName
        : undefined,
    namespace:
      entry.namespace !== undefined && isReferenced(entry.namespace, code)
        ? entry.namespace
        : undefined,
    named: entry.named.filter(({ local }) => isReferenced(local, code)),
  }))
  const all = [...required, ...referenced]
  return [...new Set(all.map((entry) => entry.from))]
    .flatMap((from) => {
      const names = all.filter((entry) => entry.from === from).flatMap(toImportedNames)
      const kept = names.filter(
        (name, index) => names.findIndex((other) => isSameImport(other, name)) === index,
      )
      const defaults = kept.filter((name) => name.kind === 'default')
      const namespaces = kept.filter((name) => name.kind === 'namespace')
      const named = kept.filter((name) => name.kind === 'named')
      // A statement has one default and one namespace: each more of them is a statement of its own.
      return Array.from(
        { length: Math.max(defaults.length, namespaces.length, 1) },
        (_, index): ImportEntry => ({
          from,
          defaultName: defaults[index]?.local,
          namespace: namespaces[index]?.local,
          named: index === 0 ? named : [],
        }),
      ).map(renderImport)
    })
    .filter((line) => line !== '')
    .join('\n')
}

/** The code below the imports of what it names among the candidate import lines. */
export function withImports(code: string, candidateLines: readonly string[]) {
  const imports = makeImports([], toImportEntries(candidateLines.join('\n')), code)
  return imports === '' ? code : `${imports}\n\n${code}`
}

/** The code without its comments: a generated module carries none. */
export function stripComments(code: string) {
  return parse(code)
    .comments.toSorted((a, b) => b.start - a.start)
    .reduce((text, comment) => `${text.slice(0, comment.start)}${text.slice(comment.end)}`, code)
}

/** The node types that name a module: `import`, `export … from`, `import()` and `import('…')` types. */
const MODULE_REQUESTS: ReadonlySet<unknown> = new Set([
  'ImportDeclaration',
  'ExportNamedDeclaration',
  'ExportAllDeclaration',
  'ImportExpression',
  'TSImportType',
])

type Span = { readonly start: number; readonly end: number; readonly value: string }

function toSpan(node: unknown): Span | undefined {
  if (!isRecord(node)) return undefined
  // An `import('…')` type holds its string in a literal type.
  if (node.type === 'TSLiteralType') return toSpan(node.literal)
  const { start, end, value } = node
  return node.type === 'Literal' &&
    typeof value === 'string' &&
    typeof start === 'number' &&
    typeof end === 'number'
    ? { start, end, value }
    : undefined
}

/** The string literals of the tree that name a module, wherever they are nested. */
function collectModuleRequests(node: unknown): readonly Span[] {
  if (Array.isArray(node)) return node.flatMap(collectModuleRequests)
  if (!isRecord(node)) return []
  const own = MODULE_REQUESTS.has(node.type) ? toSpan(node.source ?? node.argument) : undefined
  const nested = Object.values(node).flatMap(collectModuleRequests)
  return own === undefined ? nested : [own, ...nested]
}

/** The segments of a normalized path, without the `.` that stands for the directory itself. */
function segmentsOf(file: string) {
  return file.split('/').filter((segment) => segment !== '.' && segment !== '')
}

function isRelative(specifier: string) {
  return /^\.\.?(?:\/|$)/u.test(specifier)
}

/**
 * A relative specifier written in a module of `fromDir`, as a module of `toDir` names the same
 * file: `../src/status.js` of `routes` is `../../src/status.js` of `routes/health`. Both
 * directories are relative to one root, with `/` between their segments.
 */
export function rebaseSpecifier(specifier: string, fromDir: string, toDir: string) {
  // The file the specifier names, from the root the directories are relative to: it may lie
  // above that root, which leaves `..` at its start.
  const target = segmentsOf(path.posix.normalize(path.posix.join(fromDir, specifier)))
  const to = segmentsOf(path.posix.normalize(toDir))
  const shared = to.findIndex((segment, index) => segment !== target[index])
  const common = shared === -1 ? to.length : shared
  const rebased = [...to.slice(common).map(() => '..'), ...target.slice(common)].join('/')
  const closed = specifier.endsWith('/') && rebased !== '' ? `${rebased}/` : rebased
  return closed === '' ? '.' : isRelative(closed) ? closed : `./${closed}`
}

/**
 * The code of a module that moves from `fromDir` to `toDir`, its relative imports naming the
 * files they named before: the `import` and `export … from` statements, `import()` of a string
 * and `import('…')` types. A package or an alias is not relative, and is left as it is; so is
 * code that does not parse.
 */
export function rebaseImports(code: string, fromDir: string, toDir: string) {
  const source = parse(code)
  if (source.errors.length > 0) return code
  return collectModuleRequests(source.body)
    .filter(
      (span) =>
        isRelative(span.value) &&
        // The quotes are kept, so the text between them has to be the specifier itself.
        code.slice(span.start + 1, span.end - 1) === span.value,
    )
    .toSorted((a, b) => b.start - a.start)
    .reduce(
      (text, span) =>
        `${text.slice(0, span.start + 1)}${rebaseSpecifier(span.value, fromDir, toDir)}${text.slice(span.end - 1)}`,
      code,
    )
}
