import { describe, expect, it } from 'vite-plus/test'

import { makeImports, rebaseImports, rebaseSpecifier, toImportEntries } from './imports.js'

describe('makeImports', () => {
  it.each([
    [
      'two namespaces of one module',
      "import * as z from 'zod'\nimport * as local from 'zod'",
      "import * as z from 'zod'\nimport * as local from 'zod'",
    ],
    [
      'two defaults of one module, and its named imports',
      "import a, { x } from 'm'\nimport b, * as ns from 'm'\nimport { y } from 'm'",
      "import a, * as ns from 'm'\nimport { x, y } from 'm'\nimport b from 'm'",
    ],
    [
      'a name imported twice, as it is first',
      "import * as z from 'zod'\nimport { z } from 'zod'\nimport z from 'zod'",
      "import * as z from 'zod'",
    ],
    [
      'no name the code does not use',
      "import * as z from 'zod'\nimport * as unused from 'zod'",
      "import * as z from 'zod'",
    ],
  ])('keeps %s', (_, lines, expected) => {
    const code = '[z, local, a, b, ns, x, y]'
    expect(makeImports([], toImportEntries(lines), code)).toBe(expected)
  })
})

describe('rebaseSpecifier', () => {
  it.each([
    ['../src/status.js', '.', 'health', '../../src/status.js'],
    ['./pets', '.', 'health', '../pets'],
    ['.', '.', 'health', '..'],
    ['./health/checks', '.', 'health', './checks'],
    ['../../src/status.js', 'health', '.', '../src/status.js'],
    ['../pets', 'health', '.', './pets'],
    ['./checks', 'health', '.', './health/checks'],
    ['..', 'health', '.', '.'],
    ['../../../src/db', 'api/pets', 'api/pets/[petId]', '../../../../src/db'],
    ['./.cache/x', 'api', 'api/pets', '../.cache/x'],
  ])('%s of %s is %s of %s', (specifier, fromDir, toDir, expected) => {
    expect(rebaseSpecifier(specifier, fromDir, toDir)).toBe(expected)
    expect(rebaseSpecifier(expected, toDir, fromDir)).toBe(specifier)
  })
})

describe('rebaseImports', () => {
  const code = `import { defineHandler } from 'void'
import { db } from '@/db'
import { status } from '../src/status.js'
import type { Status } from "./types"
import './setup'
export * from './shared'
export { probe } from '../src/probe'

type Lazy = typeof import('../src/lazy')

export const GET = defineHandler(async (c) => {
  const { check } = await import('../src/check.js')
  return c.json({ status: status(), at: '../src/status.js', check: check(db) })
})
`

  it('names the same files from the directory the module moves to', () => {
    expect(rebaseImports(code, '.', 'health')).toBe(`import { defineHandler } from 'void'
import { db } from '@/db'
import { status } from '../../src/status.js'
import type { Status } from "../types"
import '../setup'
export * from '../shared'
export { probe } from '../../src/probe'

type Lazy = typeof import('../../src/lazy')

export const GET = defineHandler(async (c) => {
  const { check } = await import('../../src/check.js')
  return c.json({ status: status(), at: '../src/status.js', check: check(db) })
})
`)
  })

  it('is undone by the move back', () => {
    expect(rebaseImports(rebaseImports(code, '.', 'health'), 'health', '.')).toBe(code)
  })

  it('leaves code that does not parse as it is', () => {
    const broken = "import { status } from '../src/status.js'\nexport const GET = ("
    expect(rebaseImports(broken, '.', 'health')).toBe(broken)
  })
})
