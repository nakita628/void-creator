import { describe, expect, it } from 'vite-plus/test'

import type { GeneratedRoute } from '../generator/route.js'
import { mergeRouteFile, renderRouteFile } from './index.js'

const stub = "async (c) => {\n  return c.json({ message: 'Not Implemented' }, 501)\n}"

const get: GeneratedRoute = {
  method: 'GET',
  hasInput: false,
  head: 'defineHandler',
  stub,
}

const post: GeneratedRoute = {
  method: 'POST',
  hasInput: true,
  head: 'defineHandler.withValidator({ body: NewPetSchema })',
  stub,
}

const imports =
  "import { defineHandler } from 'void'\nimport { NewPetSchema } from '../src/schemas'"

describe('renderRouteFile', () => {
  it('writes the imports and a stub per route', () => {
    expect(renderRouteFile("import { defineHandler } from 'void'", [get])).toBe(
      `import { defineHandler } from 'void'

export const GET = defineHandler(async (c) => {
  return c.json({ message: 'Not Implemented' }, 501)
})
`,
    )
  })
})

describe('mergeRouteFile', () => {
  it('is the new file again when nothing was written by hand', () => {
    const fresh = renderRouteFile(imports, [get, post])
    expect(
      mergeRouteFile(fresh, imports, [get, post], {
        from: '../src/schemas',
        spellings: ['../src/schemas'],
      }),
    ).toBe(fresh)
  })

  it('keeps handlers, middleware, helpers, comments and imports, and rewrites validators', () => {
    const existing = `import { defineHandler } from 'void'
import { db } from 'void/db'
import { OldSchema, PetSchema } from '../src/schemas'

const auth = async () => {}

/**
 * An old comment
 */
export const POST = defineHandler.withValidator({ body: OldSchema })(auth, async (c, { body }) => {
  return PetSchema.parse(await db.insert(body))
})

export const DELETE = defineHandler(async () => null)
`
    expect(
      mergeRouteFile(existing, imports, [get, post], {
        from: '../src/schemas',
        spellings: ['../src/schemas'],
      }),
    ).toBe(
      `import { defineHandler } from 'void'
import { NewPetSchema, PetSchema } from '../src/schemas'
import { db } from 'void/db'


const auth = async () => {}

/**
 * An old comment
 */
export const POST = defineHandler.withValidator({ body: NewPetSchema })(auth, async (c, { body }) => {
  return PetSchema.parse(await db.insert(body))
})

export const GET = defineHandler(async (c) => {
  return c.json({ message: 'Not Implemented' }, 501)
})
`,
    )
  })

  it.each([
    ['satisfies', '', '', '', ' satisfies object'],
    ['as', '', '', '', ' as unknown as Handler'],
    ['a type assertion', '', '<Handler>', '', ''],
    ['parentheses', '', '(', '', ')'],
    ['parentheses and satisfies', '', '((', '', ')!) satisfies object'],
    ['a type annotation', ': Handler', '', '', ''],
    ['type arguments', '', '', '<Promise<Pet>>', ''],
  ])(
    'rewrites the validators of a route with %s, and keeps it',
    (_, annotation, before, types, after) => {
      const file = (schema: string) => `import { defineHandler } from 'void'
import { ${schema} } from '../src/schemas'

export const POST${annotation} = ${before}defineHandler.withValidator({ body: ${schema} })${types}(async (c, { body }) => c.json(body))${after}
`
      const merged = [file('OldSchema'), file('NewPetSchema')].map((existing) =>
        mergeRouteFile(existing, imports, [post], {
          from: '../src/schemas',
          spellings: ['../src/schemas'],
        }),
      )
      expect(merged).toStrictEqual([file('NewPetSchema'), file('NewPetSchema')])
    },
  )

  it('leaves a route exported in another form as it is', () => {
    const existing = `import { defineHandler } from 'void'
import { list } from '../src/pets'

export const GET = list

export async function POST() {
  return new Response(null, { status: 201 })
}
`
    expect(
      mergeRouteFile(existing, imports, [get, post], {
        from: '../src/schemas',
        spellings: ['../src/schemas'],
      }),
    ).toBe(
      `import { list } from '../src/pets'

export const GET = list

export async function POST() {
  return new Response(null, { status: 201 })
}
`,
    )
  })

  it.each([
    ['a namespace of another name', "import * as local from 'zod'\n", 'local'],
    ['a named import of the same name', "import { z } from 'zod'\n", 'z'],
    ['a default import of the same name', "import z from 'zod'\n", 'z'],
  ])('keeps what a handler reads through %s of the library', (_, line, name) => {
    const handler = `export const GET = defineHandler(async (c) => c.text(${name}.string().parse('kept')))`
    const existing = `import { defineHandler } from 'void'\n${line}\n${handler}\n`
    const generated = "import { defineHandler } from 'void'\nimport * as z from 'zod'"
    const body = { ...post, head: 'defineHandler.withValidator({ body: z.string() })' }
    const components = { from: '../src/schemas', spellings: ['../src/schemas'] }
    const merged = mergeRouteFile(existing, generated, [get, body], components)
    expect(merged).toBe(
      `${generated}
${name === 'z' ? '' : line}
${handler}

export const POST = defineHandler.withValidator({ body: z.string() })(${stub})
`,
    )
    expect(mergeRouteFile(merged ?? '', generated, [get, body], components)).toBe(merged)
  })

  describe('a route whose validators change', () => {
    const components = { from: '../src/schemas', spellings: ['../src/schemas'] }
    const line = "import { defineHandler } from 'void'"
    const plain = `${line}\n\nexport const GET = defineHandler(${stub})\n`
    const toStub = (input: string) => stub.replace('(c)', `(c, { ${input} })`)
    const validated = (input: string): GeneratedRoute => ({
      ...get,
      hasInput: true,
      head: `defineHandler.withValidator({ ${input} })`,
      stub: toStub(input),
    })

    it.each(['query', 'body', 'params, query', 'params, query, body'])(
      'gets the stub of its new validators, from %s to none and back',
      (input) => {
        const before = renderRouteFile(line, [validated(input)])
        expect(mergeRouteFile(before, line, [get], components)).toBe(plain)
        expect(mergeRouteFile(plain, line, [validated(input)], components)).toBe(before)
      },
    )

    it('gets its stub again where an earlier version left the input of a validator', () => {
      const broken = plain.replace(stub, toStub('query'))
      expect(mergeRouteFile(broken, line, [get], components)).toBe(plain)
    })

    it('stays without the input its user took out, until it is written for other validators', () => {
      const trimmed = renderRouteFile(line, [{ ...validated('query'), stub }])
      expect(mergeRouteFile(trimmed, line, [validated('query')], components)).toBe(trimmed)
      expect(mergeRouteFile(trimmed, line, [get], components)).toBe(plain)
    })

    it('reads a stub in any formatting', () => {
      const formatted = `${line};

export const GET = defineHandler.withValidator({ query })(async (c, {query}) => {
    return c.json({ message: "Not Implemented", }, 501);
});
`
      expect(mergeRouteFile(formatted, line, [get], components)).toBe(
        `${line}\n\nexport const GET = defineHandler(${stub});\n`,
      )
    })

    it.each([
      ['another body', 'async (c, { query }) => {\n  return c.json(query)\n}'],
      ['another message', toStub('query').replace('Not Implemented', 'Coming soon')],
      ['a comment', toStub('query').replace('{\n', '{\n  // TODO: list the items\n')],
    ])('keeps a handler with %s', (_, handler) => {
      const existing = `${line}\n\nexport const GET = defineHandler.withValidator({ query })(${handler})\n`
      expect(mergeRouteFile(existing, line, [get], components)).toBe(
        `${line}\n\nexport const GET = defineHandler(${handler})\n`,
      )
    })
  })

  it('is undefined for a file that does not parse', () => {
    expect(
      mergeRouteFile('export const GET = (', imports, [get], {
        from: '../src/schemas',
        spellings: [],
      }),
    ).toBeUndefined()
  })
})
