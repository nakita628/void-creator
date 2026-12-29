import { isDeepStrictEqual } from 'node:util'

import { isRecord } from 'oas-truth'

/** The keywords that describe a schema: a validator checks the same without them. */
export const ANNOTATIONS: ReadonlySet<string> = new Set([
  '$comment',
  'title',
  'description',
  'deprecated',
  'readOnly',
  'writeOnly',
  'example',
  'examples',
  'externalDocs',
  'xml',
])

/** The keywords whose value is data, not a schema. */
const DATA: ReadonlySet<string> = new Set(['const', 'default'])

/** The keywords whose value is a list in no order. */
const SETS: ReadonlySet<string> = new Set(['enum', 'required', 'type'])

/** The keywords whose keys are names of the document's, not keywords. */
const NAMED: ReadonlySet<string> = new Set([
  'properties',
  'patternProperties',
  'dependentSchemas',
  'dependentRequired',
  '$defs',
  'mapping',
])

/** The percent-encoding of a part of a `$ref` decoded, or the part as it is when it is malformed. */
function decode(text: string) {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/** The keys that lead to what a local `$ref` names; `undefined` for any other `$ref`. */
export function parsePointer(ref: string): readonly string[] | undefined {
  if (!ref.startsWith('#/')) return undefined
  return ref
    .slice(2)
    .split('/')
    .map((token) => decode(token).replaceAll('~1', '/').replaceAll('~0', '~'))
}

/** What a local `$ref` (`#/components/schemas/Pet`) names in the document. */
export function resolvePointer(ref: string, document: unknown): unknown {
  return parsePointer(ref)?.reduce<unknown>(
    (value, token) =>
      Array.isArray(value)
        ? value[Number(token)]
        : isRecord(value) && Object.hasOwn(value, token)
          ? value[token]
          : undefined,
    document,
  )
}

/** The keywords of a schema that check a value. */
function checksOf(schema: { readonly [k: string]: unknown }) {
  return Object.keys(schema).filter((key) => !ANNOTATIONS.has(key))
}

/**
 * The schema a `$ref` leads to, or the schema itself. A keyword beside the `$ref` checks the
 * value too, so only a `$ref` with none is the schema it names. An `allOf` of one is that one.
 */
function follow(schema: unknown, document: unknown, followed: readonly string[] = []): unknown {
  if (!isRecord(schema)) return schema
  const { allOf } = schema
  if (Array.isArray(allOf) && allOf.length === 1 && checksOf(schema).length === 1) {
    return follow(allOf[0], document, followed)
  }
  if (typeof schema.$ref !== 'string') return schema
  if (checksOf(schema).length > 1 || followed.includes(schema.$ref)) return schema
  const target = resolvePointer(schema.$ref, document)
  return target === undefined ? schema : follow(target, document, [...followed, schema.$ref])
}

/** Whether every value of a keyword, a list or one alone (`type`), is one of another's. */
function isWithin(values: unknown, others: unknown) {
  const candidates: readonly unknown[] = Array.isArray(others) ? others : [others]
  return (Array.isArray(values) ? values : [values]).every((value) =>
    candidates.some((candidate) => isDeepStrictEqual(value, candidate)),
  )
}

/** Whether two values of a keyword hold the same members, in any order. */
function isSameSet(first: unknown, second: unknown) {
  return isWithin(first, second) && isWithin(second, first)
}

/**
 * Whether two schemas of the document check the same: equal but for what describes them, the
 * order of a list that has none, and a `$ref` in the place of the schema it names, at any depth.
 */
export function isSameSchema(first: unknown, second: unknown, document: unknown): boolean {
  // Two schemas that lead back to themselves are the same unless a difference is found on the
  // way, so a pair that is being compared, or has been, is not compared again.
  const compared = new Map<unknown, Set<unknown>>()
  const isSame = (a: unknown, b: unknown): boolean => {
    const left = follow(a, document)
    const right = follow(b, document)
    if (left === right) return true
    if (Array.isArray(left) && Array.isArray(right)) {
      return left.length === right.length && left.every((item, index) => isSame(item, right[index]))
    }
    if (!isRecord(left) || !isRecord(right)) return isDeepStrictEqual(left, right)
    const others = compared.get(left) ?? new Set()
    if (others.has(right)) return true
    compared.set(left, others.add(right))
    return [...new Set([...checksOf(left), ...checksOf(right)])].every((key) => {
      const [own, other] = [left[key], right[key]]
      if (DATA.has(key)) return isDeepStrictEqual(own, other)
      if (SETS.has(key)) return isSameSet(own, other)
      if (NAMED.has(key) && isRecord(own) && isRecord(other)) {
        return [...new Set([...Object.keys(own), ...Object.keys(other)])].every((name) =>
          // The names one property requires are a list in no order, as those of `required`.
          key === 'dependentRequired'
            ? isSameSet(own[name], other[name])
            : isSame(own[name], other[name]),
        )
      }
      return isSame(own, other)
    })
  }
  return isSame(first, second)
}
