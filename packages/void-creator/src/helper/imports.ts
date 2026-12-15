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

/** Whether the code names an identifier: as a word of its own, and not as a property. */
export function isReferenced(name: string, code: string) {
  const escaped = name.replaceAll(/[$]/gu, '\\$&')
  return new RegExp(`(?<![\\w$.])${escaped}(?![\\w$])`, 'u').test(code)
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

/**
 * Import lines, a module at a time: every `required` entry, and of the `candidates` what the
 * code names. The modules of `required` come first, each in the order it is first seen.
 */
export function makeImports(
  required: readonly ImportEntry[],
  candidates: readonly ImportEntry[],
  code: string,
) {
  const kept = candidates.map((entry) => ({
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
  const all = [...required, ...kept]
  return [...new Set(all.map((entry) => entry.from))]
    .map((from) => {
      const entries = all.filter((entry) => entry.from === from)
      const named = new Map(
        entries.flatMap((entry) => entry.named).map((name) => [name.local, name] as const),
      )
      return renderImport({
        from,
        defaultName: entries.find((entry) => entry.defaultName !== undefined)?.defaultName,
        namespace: entries.find((entry) => entry.namespace !== undefined)?.namespace,
        named: [...named.values()],
      })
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
