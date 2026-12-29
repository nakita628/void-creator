import { isDeepStrictEqual } from 'node:util'

import { isRecord } from 'oas-truth'
import type { Expression } from 'oxc-parser'

import type { GeneratedRoute } from '../generator/route.js'
import { STUBS } from '../generator/route.js'
import type { ImportEntry, Statement } from '../helper/imports.js'
import { makeImports, parse, toImportEntries, toImportEntry } from '../helper/imports.js'

const METHODS: ReadonlySet<string> = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])

function renderRoute(route: GeneratedRoute) {
  return `export const ${route.method} = ${route.head}(${route.stub})`
}

/** The expression inside what is around it for the type checker only, parentheses included. */
function toRuntimeExpression(expression: Expression): Expression {
  return expression.type === 'TSSatisfiesExpression' ||
    expression.type === 'TSAsExpression' ||
    expression.type === 'TSTypeAssertion' ||
    expression.type === 'TSNonNullExpression' ||
    expression.type === 'ParenthesizedExpression'
    ? toRuntimeExpression(expression.expression)
    : expression
}

/** What a node says, without where it is and how its literals are quoted. */
function toShape(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(toShape)
  if (!isRecord(node)) return node
  return Object.fromEntries(
    Object.entries(node)
      .filter(([key]) => key !== 'start' && key !== 'end' && key !== 'raw')
      .map(([key, value]) => [key, toShape(value)]),
  )
}

const STUB_SHAPES = STUBS.map(({ slots, stub }) => ({
  slots,
  shape: toShape(parse(`(${stub})`).body),
}))

/**
 * The slots a stub takes, as void-creator writes it in any formatting; `undefined` for a handler
 * of the user's, which one with a comment in it is.
 */
function toStubSlots(handler: string) {
  const { body, comments } = parse(`(${handler})`)
  if (comments.length > 0) return undefined
  const shape = toShape(body)
  return STUB_SHAPES.find((stub) => isDeepStrictEqual(shape, stub.shape))?.slots
}

/** The slots `defineHandler.withValidator({...})` has validators for; none for `defineHandler`. */
function toValidatorSlots(callee: Expression) {
  const validators = callee.type === 'CallExpression' ? callee.arguments[0] : undefined
  return validators?.type === 'ObjectExpression'
    ? validators.properties.flatMap((property) =>
        property.type === 'Property' && property.key.type === 'Identifier'
          ? [property.key.name]
          : [],
      )
    : []
}

/**
 * Whether a handler is a stub to write again: it takes the input of the validators beside it, as
 * it was written, or input the route no longer has. One its user took the unused input out of
 * is left so.
 */
function isStale(handler: string, callee: Expression, route: GeneratedRoute) {
  const slots = toStubSlots(handler)
  if (slots === undefined) return false
  const current = toStubSlots(route.stub) ?? []
  return (
    isDeepStrictEqual(slots, toValidatorSlots(callee)) ||
    slots.some((slot) => !current.includes(slot))
  )
}

/** The source of a new route file. */
export function renderRouteFile(importLines: string, routes: readonly GeneratedRoute[]) {
  const body = routes.map(renderRoute).join('\n\n')
  return importLines === '' ? `${body}\n` : `${importLines}\n\n${body}\n`
}

/**
 * The methods a statement exports. `call` is the call void-creator writes the validators of,
 * `defineHandler(...)` or `defineHandler.withValidator({...})(...)`, with a type check around it
 * (`satisfies`, `as`) or without; an export in any other form (`export function GET`,
 * `export const GET = handler`, `export { GET }`) has none.
 */
function toRouteExports(statement: Statement) {
  if (statement.type !== 'ExportNamedDeclaration') return []
  const { declaration } = statement
  if (declaration === null) {
    return statement.specifiers.flatMap((specifier) => {
      const name =
        specifier.exported.type === 'Identifier'
          ? specifier.exported.name
          : specifier.exported.value
      return METHODS.has(name) ? [{ method: name, call: undefined }] : []
    })
  }
  if (declaration.type === 'FunctionDeclaration') {
    const name = declaration.id?.name
    return name !== undefined && METHODS.has(name) ? [{ method: name, call: undefined }] : []
  }
  if (declaration.type !== 'VariableDeclaration') return []
  const isSingle = declaration.declarations.length === 1
  return declaration.declarations.flatMap((declarator) => {
    if (declarator.id.type !== 'Identifier' || !METHODS.has(declarator.id.name)) return []
    const init = declarator.init === null ? undefined : toRuntimeExpression(declarator.init)
    if (!isSingle || init?.type !== 'CallExpression') {
      return [{ method: declarator.id.name, call: undefined }]
    }
    const { callee } = init
    const isPlain = callee.type === 'Identifier' && callee.name === 'defineHandler'
    const isValidated =
      callee.type === 'CallExpression' &&
      callee.callee.type === 'MemberExpression' &&
      callee.callee.object.type === 'Identifier' &&
      callee.callee.object.name === 'defineHandler'
    return [{ method: declarator.id.name, call: isPlain || isValidated ? init : undefined }]
  })
}

/**
 * A route file written again from the document, keeping what its user wrote: the handler of
 * every route (with the middleware in front of it), the comments, and everything that is not a
 * route. The validators of a `defineHandler` are written from the document, and so is a stub
 * that takes the input of others; a route that is new gets its stub at the end, and one the document no
 * longer has is removed. A route exported in another form than `defineHandler(...)` is left as
 * it is. `components` names the modules whose imports void-creator writes.
 *
 * `undefined` when the file does not parse: the caller leaves such a file alone.
 */
export function mergeRouteFile(
  existing: string,
  importLines: string,
  routes: readonly GeneratedRoute[],
  components: { readonly from: string; readonly spellings: readonly string[] },
) {
  const source = parse(existing)
  if (source.errors.length > 0) return undefined
  const generatedImports = toImportEntries(importLines)
  // The components are imported by one spelling. Besides the ones the caller knows, an import
  // of a name this run imports from them is one of an earlier config (another `pathAlias`).
  const componentNames = new Set(
    generatedImports
      .filter((entry) => entry.from === components.from)
      .flatMap((entry) => entry.named.map((name) => name.local)),
  )
  const spellings = new Set([
    ...components.spellings,
    ...source.body.flatMap((statement) => {
      const entry = toImportEntry(statement)
      return entry?.named.some((name) => componentNames.has(name.local)) === true
        ? [entry.from]
        : []
    }),
  ])
  const sources = new Set([...spellings, ...generatedImports.map((entry) => entry.from)])
  const existingImports: ImportEntry[] = []
  const found = new Set<string>()
  const edits: { readonly start: number; readonly end: number; readonly text: string }[] = []
  for (const statement of source.body) {
    const entry = toImportEntry(statement)
    if (entry !== undefined && sources.has(entry.from)) {
      // An import of the components by another spelling (relative, or through the path alias
      // of an earlier config) moves to the one this run writes.
      existingImports.push(spellings.has(entry.from) ? { ...entry, from: components.from } : entry)
      edits.push({ start: statement.start, end: statement.end, text: '' })
      continue
    }
    const exports = toRouteExports(statement)
    const [exported, ...more] = exports
    if (exported === undefined) continue
    const route = routes.find((candidate) => candidate.method === exported.method)
    // An export void-creator did not write the form of is its user's: it is left as it is, and
    // its method gets no stub.
    if (exported.call === undefined || more.length > 0) {
      for (const { method } of exports) found.add(method)
      continue
    }
    if (route === undefined) {
      edits.push({ start: statement.start, end: statement.end, text: '' })
      continue
    }
    found.add(route.method)
    const args = exported.call.arguments
    const first = args[0]
    const last = args.at(-1)
    const written =
      first === undefined || last === undefined ? undefined : existing.slice(first.start, last.end)
    // A stub takes the input of the validators it was written with, which may be others now.
    const handler =
      written === undefined || isStale(written, exported.call.callee, route) ? route.stub : written
    // Only the call is written again: the types its user put on it and around it stay.
    const { start, end, typeArguments } = exported.call
    const types =
      typeArguments === null || typeArguments === undefined
        ? ''
        : existing.slice(typeArguments.start, typeArguments.end)
    edits.push({ start, end, text: `${route.head}${types}(${handler})` })
  }
  const edited = edits
    .toSorted((a, b) => b.start - a.start)
    .reduce(
      (code, edit) => `${code.slice(0, edit.start)}${edit.text}${code.slice(edit.end)}`,
      existing,
    )
  const added = routes.filter((route) => !found.has(route.method)).map(renderRoute)
  const body = [edited.trim(), ...added].filter((part) => part !== '').join('\n\n')
  const imports = makeImports([], [...generatedImports, ...existingImports], body)
  if (imports === '') return `${body}\n`
  // What the file imports besides stays one block with the imports written here.
  return `${imports}${body.startsWith('import ') ? '\n' : '\n\n'}${body}\n`
}
