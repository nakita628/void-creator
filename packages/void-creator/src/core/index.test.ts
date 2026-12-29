import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import * as NodeFileSystem from '@effect/platform-node/NodeFileSystem'
import { Effect } from 'effect'
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'

import type { VoidCreatorConfig } from '../config/index.js'
import { voidCreator } from './index.js'

const SPEC = {
  openapi: '3.1.0',
  info: { title: 'Test', version: '1.0.0' },
  paths: {
    '/pets': {
      post: {
        summary: 'Create a pet',
        requestBody: {
          content: { 'application/json': { schema: { $ref: '#/components/schemas/NewPet' } } },
        },
        responses: { 201: { description: 'Created' } },
      },
    },
    '/health': { get: { responses: { 200: { description: 'OK' } } } },
  },
  components: {
    schemas: {
      NewPet: { type: 'object', required: ['name'], properties: { name: { type: 'string' } } },
    },
  },
}

function run(config: VoidCreatorConfig) {
  return Effect.runPromise(voidCreator(config).pipe(Effect.provide(NodeFileSystem.layer)))
}

/** The files the relative imports of a module name, from the working directory. */
function resolved(file: string) {
  return [...fs.readFileSync(file, 'utf8').matchAll(/from '(\.[^']*)'/gu)].map(
    ([, specifier = '']) => path.relative('.', path.resolve(path.dirname(file), specifier)),
  )
}

/** The document with one operation, `POST /pets`, that takes a body of `content`. */
function writePost(content: object, components: object = SPEC.components) {
  const paths = { '/pets': { post: { requestBody: { content }, responses: {} } } }
  fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths, components }))
}

describe('voidCreator', () => {
  const origin = process.cwd()
  let dir: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'void-creator-'))
    process.chdir(dir)
    fs.writeFileSync('openapi.json', JSON.stringify(SPEC))
  })

  afterEach(() => {
    process.chdir(origin)
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('writes the schemas and a route file per path', async () => {
    const written = await run({ input: 'openapi.json', basePath: '/api' })
    expect(written).toStrictEqual([
      'src/components/index.ts',
      'routes/api/pets.ts',
      'routes/api/health.ts',
    ])
    expect(fs.readFileSync('src/components/index.ts', 'utf8')).toBe(
      `import * as z from 'zod'

export const NewPetSchema = z.object({ name: z.string() })

export type NewPet = z.infer<typeof NewPetSchema>
`,
    )
    expect(fs.readFileSync('routes/api/pets.ts', 'utf8')).toBe(
      `import { defineHandler } from 'void'
import { NewPetSchema } from '../../src/components'

export const POST = defineHandler.withValidator({ body: NewPetSchema })(async (c, { body }) => {
  return c.json({ message: 'Not Implemented' }, 501)
})
`,
    )
    expect(fs.readFileSync('routes/api/health.ts', 'utf8')).toBe(
      `import { defineHandler } from 'void'

export const GET = defineHandler(async (c) => {
  return c.json({ message: 'Not Implemented' }, 501)
})
`,
    )
  })

  it('keeps a handler on regeneration, and moves it when its path becomes a directory', async () => {
    await run({ input: 'openapi.json' })
    const edited = fs
      .readFileSync('routes/health.ts', 'utf8')
      .replace("c.json({ message: 'Not Implemented' }, 501)", "{ status: 'ok' }")
    fs.writeFileSync('routes/health.ts', edited)
    await run({ input: 'openapi.json' })
    expect(fs.readFileSync('routes/health.ts', 'utf8')).toBe(edited)

    const paths = { ...SPEC.paths, '/health/live': { get: { responses: {} } } }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths }))
    await run({ input: 'openapi.json' })
    expect(fs.existsSync('routes/health.ts')).toBe(false)
    expect(fs.readFileSync('routes/health/index.ts', 'utf8')).toBe(edited)
  })

  it('keeps what a moved route file imports relatively', async () => {
    await run({ input: 'openapi.json' })
    const edited = `import { defineHandler } from 'void'
import { NewPetSchema } from '../src/components'
import { status } from '../src/status.js'

export const GET = defineHandler(async (c) => c.json(NewPetSchema.parse(status())))
`
    fs.writeFileSync('routes/health.ts', edited)
    await run({ input: 'openapi.json' })
    expect(fs.readFileSync('routes/health.ts', 'utf8')).toBe(edited)
    expect(resolved('routes/health.ts')).toStrictEqual(['src/components', 'src/status.js'])

    // The path becomes a directory: the file moves a directory down.
    const paths = { ...SPEC.paths, '/health/live': { get: { responses: {} } } }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths }))
    await run({ input: 'openapi.json' })
    const moved = edited.replaceAll("'../src/", "'../../src/")
    expect(fs.existsSync('routes/health.ts')).toBe(false)
    expect(fs.readFileSync('routes/health/index.ts', 'utf8')).toBe(moved)
    expect(resolved('routes/health/index.ts')).toStrictEqual(['src/components', 'src/status.js'])

    // A file that is where it belongs is not moved again.
    await run({ input: 'openapi.json' })
    expect(fs.readFileSync('routes/health/index.ts', 'utf8')).toBe(moved)

    // The path below is gone: the file moves back up.
    fs.writeFileSync('openapi.json', JSON.stringify(SPEC))
    await run({ input: 'openapi.json' })
    expect(fs.existsSync('routes/health/index.ts')).toBe(false)
    expect(fs.readFileSync('routes/health.ts', 'utf8')).toBe(edited)
    expect(resolved('routes/health.ts')).toStrictEqual(['src/components', 'src/status.js'])
  })

  it.each(['get', 'post'])(
    'leaves a route file to its path when a new %s path has it as its other name',
    async (method) => {
      const responses = { 200: { description: 'OK' } }
      const paths = {
        '/search': { get: { responses } },
        '/search/index/status': { get: { responses } },
      }
      fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths }))
      await run({ input: 'openapi.json' })
      const parent = fs
        .readFileSync('routes/search/index.ts', 'utf8')
        .replace("c.json({ message: 'Not Implemented' }, 501)", "c.json({ owner: 'PARENT' })")
      fs.writeFileSync('routes/search/index.ts', parent)

      // `/search/index` is `search/index/index.ts`, and its other name is the file of `/search`.
      const added = { ...paths, '/search/index': { [method]: { responses } } }
      fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths: added }))
      const child = `import { defineHandler } from 'void'

export const ${method.toUpperCase()} = defineHandler(async (c) => {
  return c.json({ message: 'Not Implemented' }, 501)
})
`
      await run({ input: 'openapi.json' })
      expect(fs.readFileSync('routes/search/index.ts', 'utf8')).toBe(parent)
      expect(fs.readFileSync('routes/search/index/index.ts', 'utf8')).toBe(child)

      await run({ input: 'openapi.json' })
      expect(fs.readFileSync('routes/search/index.ts', 'utf8')).toBe(parent)
      expect(fs.readFileSync('routes/search/index/index.ts', 'utf8')).toBe(child)
    },
  )

  it('moves a route file to its directory when the path below it is a literal index', async () => {
    const responses = { 200: { description: 'OK' } }
    const paths = { '/search': { get: { responses } } }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths }))
    await run({ input: 'openapi.json' })
    const parent = fs
      .readFileSync('routes/search.ts', 'utf8')
      .replace("c.json({ message: 'Not Implemented' }, 501)", "c.json({ owner: 'PARENT' })")
    fs.writeFileSync('routes/search.ts', parent)

    // `/search` moves to `search/index.ts` in the run that first writes `search/index/index.ts`.
    const added = {
      ...paths,
      '/search/index': { get: { responses } },
      '/search/index/status': { get: { responses } },
    }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths: added }))
    await run({ input: 'openapi.json' })
    expect(fs.existsSync('routes/search.ts')).toBe(false)
    expect(fs.readFileSync('routes/search/index.ts', 'utf8')).toBe(parent)
    expect(fs.readFileSync('routes/search/index/index.ts', 'utf8')).toBe(
      `import { defineHandler } from 'void'

export const GET = defineHandler(async (c) => {
  return c.json({ message: 'Not Implemented' }, 501)
})
`,
    )
  })

  it('writes a file per schema, and the other kinds that have a block', async () => {
    const components = {
      schemas: {
        ...SPEC.components.schemas,
        Pet: {
          allOf: [
            { $ref: '#/components/schemas/NewPet' },
            { type: 'object', required: ['id'], properties: { id: { type: 'string' } } },
          ],
        },
      },
      responses: {
        PetCreated: {
          description: 'Created',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Pet' } } },
        },
      },
    }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, components }))
    const written = await run({
      input: 'openapi.json',
      components: {
        schemas: { output: 'src/components/schemas', split: true },
        responses: { output: 'src/components/responses.ts' },
      },
    })
    expect(written).toStrictEqual([
      'src/components/schemas/newPet.ts',
      'src/components/schemas/pet.ts',
      'src/components/schemas/index.ts',
      'src/components/responses.ts',
      'routes/pets.ts',
      'routes/health.ts',
    ])
    expect(fs.readFileSync('src/components/schemas/index.ts', 'utf8')).toBe(
      "export * from './newPet'\nexport * from './pet'\n",
    )
    expect(fs.readFileSync('src/components/schemas/pet.ts', 'utf8')).toBe(
      `import * as z from 'zod'
import { NewPetSchema } from './newPet'

export const PetSchema = z.intersection(NewPetSchema, z.object({ id: z.string() }))
`,
    )
    expect(fs.readFileSync('src/components/responses.ts', 'utf8')).toBe(
      `import { PetSchema } from './schemas'

export const PetCreatedResponse = {
  description: 'Created',
  content: { 'application/json': { schema: PetSchema } },
}
`,
    )
    expect(fs.readFileSync('routes/pets.ts', 'utf8')).toBe(
      `import { defineHandler } from 'void'
import { NewPetSchema } from '../src/components/schemas'

export const POST = defineHandler.withValidator({ body: NewPetSchema })(async (c, { body }) => {
  return c.json({ message: 'Not Implemented' }, 501)
})
`,
    )
  })

  it('writes the code extensions of a schema into it', async () => {
    const schemas = {
      ...SPEC.components.schemas,
      Title: { type: 'string', 'x-transform': 'v.transform((input) => input.trim())' },
    }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, components: { schemas } }))
    await run({ input: 'openapi.json', schema: 'valibot' })
    expect(fs.readFileSync('src/components/index.ts', 'utf8')).toBe(
      `import * as v from 'valibot'

export const NewPetSchema = v.object({ name: v.string() })

export type NewPet = v.InferOutput<typeof NewPetSchema>

export const TitleSchema = v.pipe(
  v.string(),
  v.transform((input) => input.trim()),
)

export type Title = v.InferOutput<typeof TitleSchema>
`,
    )
  })

  it('imports the components through the path alias, on regeneration too', async () => {
    await run({ input: 'openapi.json' })
    const relative = fs.readFileSync('routes/pets.ts', 'utf8')
    await run({ input: 'openapi.json', pathAlias: '@/' })
    expect(fs.readFileSync('routes/pets.ts', 'utf8')).toBe(
      relative.replace("'../src/components'", "'@/components'"),
    )
    await run({ input: 'openapi.json' })
    expect(fs.readFileSync('routes/pets.ts', 'utf8')).toBe(relative)
  })

  it('fails on a path Void has no file for', async () => {
    const paths = { '/range/{from}-{to}': { get: { responses: {} } } }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths }))
    await expect(run({ input: 'openapi.json' })).rejects.toThrow(
      'Void reads one parameter per path segment, so there is no route file for: /range/{from}-{to}',
    )
  })

  it('fails on two paths that are one route file, before anything is written', async () => {
    await run({ input: 'openapi.json' })
    const edited = fs
      .readFileSync('routes/pets.ts', 'utf8')
      .replace("c.json({ message: 'Not Implemented' }, 501)", 'c.json(body, 201)')
    fs.writeFileSync('routes/pets.ts', edited)

    const child = { '/pets/index': { get: { responses: {} } } }
    fs.writeFileSync(
      'openapi.json',
      JSON.stringify({ ...SPEC, paths: { ...SPEC.paths, ...child } }),
    )
    await expect(run({ input: 'openapi.json' })).rejects.toThrow(
      'Void serves one path per route file, so nothing was written: /pets and /pets/index are both routes/pets/index.ts',
    )
    expect(fs.readFileSync('routes/pets.ts', 'utf8')).toBe(edited)
    expect(fs.existsSync('routes/pets/index.ts')).toBe(false)

    const root = { '/': { get: { responses: {} } }, '/index': { post: { responses: {} } } }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths: root }))
    await expect(run({ input: 'openapi.json', basePath: '/api' })).rejects.toThrow(
      '/ and /index are both routes/api/index.ts',
    )
    expect(fs.existsSync('routes/api')).toBe(false)
  })

  it('fails on a route file that is the module of the components, before anything is written', async () => {
    const responses = { 200: { description: 'OK' } }
    const paths = {
      '/components': { get: { responses } },
      '/components/featured': { get: { responses } },
    }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths }))
    // With the components elsewhere, the handler is kept.
    const separate = { components: { output: 'generated/models.ts' } }
    await run({ input: 'openapi.json', output: 'src', ...separate })
    const edited = fs
      .readFileSync('src/components/index.ts', 'utf8')
      .replace(
        "c.json({ message: 'Not Implemented' }, 501)",
        "c.json({ message: 'KEEP_LIST' }, 200)",
      )
    fs.writeFileSync('src/components/index.ts', edited)
    await run({ input: 'openapi.json', output: 'src', ...separate })
    expect(fs.readFileSync('src/components/index.ts', 'utf8')).toBe(edited)

    fs.rmSync('src/components/featured.ts')
    await expect(run({ input: 'openapi.json', output: './src/' })).rejects.toThrow(
      'The components, the hooks and the db schema need files no route has, so nothing was written: src/components/index.ts is a file of /components. Set another output for what is written there, and remove what an earlier run wrote of it from the file.',
    )
    expect(fs.readFileSync('src/components/index.ts', 'utf8')).toBe(edited)
    expect(fs.existsSync('src/components/featured.ts')).toBe(false)
  })

  it('fails on components under the other name of a route file', async () => {
    const paths = { '/components': { get: { responses: {} } } }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths }))
    await expect(run({ input: 'openapi.json', output: 'src' })).rejects.toThrow(
      'src/components/index.ts is a file of /components',
    )
    expect(fs.existsSync('src')).toBe(false)
  })

  it('fails on hooks written to a route file', async () => {
    await expect(
      run({ input: 'openapi.json', swr: { output: './routes/health.ts' } }),
    ).rejects.toThrow('routes/health.ts is a file of /health')
    expect(fs.existsSync('routes')).toBe(false)
  })

  it.each(['zod', 'valibot', 'arktype'] as const)(
    'reads a parameter whose schema is a $ref as text, with %s',
    async (schema) => {
      const schemas = {
        Count: { type: 'integer', minimum: 1 },
        Flag: { type: 'boolean' },
        Name: { type: 'string', minLength: 1 },
      }
      const routeOf = async (count: object, limited: object, flag: object) => {
        const parameters = [
          { name: 'id', in: 'path', required: true, schema: count },
          { name: 'count', in: 'query', required: true, schema: count },
          { name: 'limited', in: 'query', schema: limited },
          { name: 'flag', in: 'query', schema: flag },
          { name: 'name', in: 'query', schema: { $ref: '#/components/schemas/Name' } },
        ]
        const paths = { '/pets/{id}': { get: { parameters, responses: {} } } }
        fs.writeFileSync(
          'openapi.json',
          JSON.stringify({ ...SPEC, paths, components: { schemas } }),
        )
        await run({ input: 'openapi.json', schema })
        return fs.readFileSync('routes/pets/[id].ts', 'utf8')
      }
      const count = { $ref: '#/components/schemas/Count' }
      const limits = { maximum: 5, not: { const: 3 } }
      const route = await routeOf(
        count,
        { ...count, ...limits },
        { allOf: [{ $ref: '#/components/schemas/Flag' }] },
      )
      // A string is read as the component checks it, so its declaration stays.
      expect(/import \{ (.*) \} from '\.\.\/\.\.\/src\/components'/u.exec(route)?.[1]).toBe(
        'NameSchema',
      )
      expect(route).toBe(
        await routeOf(schemas.Count, { ...schemas.Count, ...limits }, schemas.Flag),
      )
    },
  )

  it('reads the text of an array with a not once, with arktype', async () => {
    const colors = {
      type: 'array',
      items: { type: 'string' },
      not: { contains: { const: 'red' } },
    }
    const routeOf = async (schema: object) => {
      const parameters = [{ name: 'colors', in: 'query', schema }]
      const paths = { '/pets': { get: { parameters, responses: {} } } }
      const components = { schemas: { Colors: colors } }
      fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths, components }))
      await run({ input: 'openapi.json', schema: 'arktype' })
      return fs.readFileSync('routes/pets.ts', 'utf8')
    }
    // The one value of `?colors=blue` is made an array, and the `not` is about that array.
    const route = `import { defineHandler } from 'void'
import { type } from 'arktype'

export const GET = defineHandler.withValidator({
  query: type({
    'colors?': type('unknown')
      .pipe((data) => (data === undefined || globalThis.Array.isArray(data) ? data : [data]))
      .to('string[]')
      .narrow(
        (data: unknown) =>
          !type('unknown')
            .narrow(
              (data) =>
                !globalThis.Array.isArray(data) ||
                type('unknown[]')
                  .narrow((data: unknown[]) => data.some((item) => type("'red'").allows(item)))
                  .allows(data),
            )
            .allows(data),
      ),
  }),
})(async (c, { query }) => {
  return c.json({ message: 'Not Implemented' }, 501)
})
`
    await expect(routeOf(colors)).resolves.toBe(route)
    await expect(routeOf({ $ref: '#/components/schemas/Colors' })).resolves.toBe(route)
  })

  it('knows the items of a list by the component they are, with valibot', async () => {
    const schema = {
      type: 'array',
      items: { $ref: '#/components/schemas/Id' },
      maxItems: 9,
      uniqueItems: true,
    }
    const parameters = [{ name: 'ids', in: 'query', required: true, schema }]
    const paths = { '/pets': { get: { parameters, responses: {} } } }
    const components = { schemas: { Id: { type: 'string' } } }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths, components }))
    await run({ input: 'openapi.json', schema: 'valibot' })
    // Without the component, the adapter compares the items as objects.
    expect(fs.readFileSync('routes/pets.ts', 'utf8')).toBe(
      `import { defineHandler } from 'void'
import * as v from 'valibot'
import { IdSchema } from '../src/components'

export const GET = defineHandler.withValidator({
  query: v.object({
    ids: v.pipe(
      v.unknown(),
      v.transform((input) =>
        input === undefined || globalThis.Array.isArray(input) ? input : [input],
      ),
      v.array(IdSchema),
      v.maxLength(9),
      v.check((input) => new globalThis.Set(input).size === input.length),
    ),
  }),
})(async (c, { query }) => {
  return c.json({ message: 'Not Implemented' }, 501)
})
`,
    )
  })

  it('reads a boolean in the place of the schema of a parameter', async () => {
    const parameters = [
      { name: 'any', in: 'query', schema: true },
      { name: 'none', in: 'query', schema: false },
    ]
    const paths = { '/pets': { get: { parameters, responses: {} } } }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths }))
    await run({ input: 'openapi.json', format: { printWidth: 200 } })
    expect(
      /withValidator\((.*)\)\(async/u.exec(fs.readFileSync('routes/pets.ts', 'utf8'))?.[1],
    ).toBe('{ query: z.object({ any: z.any().exactOptional(), none: z.never().exactOptional() }) }')
  })

  it('declares a component as a request and a response read it, and keeps the body of a route', async () => {
    const Pet = {
      type: 'object',
      required: ['id', 'secret'],
      properties: {
        id: { type: 'integer', readOnly: true },
        secret: { type: 'string', writeOnly: true },
      },
    }
    const content = { 'application/json': { schema: { $ref: '#/components/schemas/Pet' } } }
    writePost(content, {
      schemas: { Pet },
      requestBodies: { Pet: { content } },
      responses: { Pet: { description: 'OK', content } },
    })
    await run({ input: 'openapi.json' })
    expect(fs.readFileSync('src/components/index.ts', 'utf8')).toBe(
      `import * as z from 'zod'

export const PetSchema = z.object({
  id: z.int().meta({ readOnly: true }),
  secret: z.string().meta({ writeOnly: true }),
})

export type Pet = z.infer<typeof PetSchema>

export const PetRequestSchema = z.object({
  id: z.int().meta({ readOnly: true }).exactOptional(),
  secret: z.string().meta({ writeOnly: true }),
})

export type PetRequest = z.infer<typeof PetRequestSchema>

export const PetResponseSchema = z.object({
  id: z.int().meta({ readOnly: true }),
  secret: z.string().meta({ writeOnly: true }).exactOptional(),
})

export type PetResponse = z.infer<typeof PetResponseSchema>

export const PetRequestBody = { content: { 'application/json': { schema: PetRequestSchema } } }

export const PetResponse = {
  description: 'OK',
  content: { 'application/json': { schema: PetResponseSchema } },
}
`,
    )
    expect(fs.readFileSync('routes/pets.ts', 'utf8')).toBe(
      `import { defineHandler } from 'void'
import { PetSchema } from '../src/components'

export const POST = defineHandler.withValidator({ body: PetSchema })(async (c, { body }) => {
  return c.json({ message: 'Not Implemented' }, 501)
})
`,
    )
    await expect(
      run({
        input: 'openapi.json',
        components: { schemas: { output: 'src/schemas', split: true } },
      }),
    ).resolves.toStrictEqual([
      'src/schemas/pet.ts',
      'src/schemas/petRequest.ts',
      'src/schemas/petResponse.ts',
      'src/schemas/index.ts',
      'routes/pets.ts',
    ])
  })

  it('fails on JSON media types of one body with different schemas, in either order', async () => {
    const pet = {
      type: 'object',
      required: ['id'],
      properties: { id: { type: 'integer' } },
    }
    const named = {
      type: 'object',
      required: ['id', 'name'],
      properties: { id: { type: 'integer' }, name: { type: 'string' } },
    }
    const json = { 'application/json': { schema: pet } }
    const vendor = { 'application/vnd.pet+json': { schema: named } }
    writePost({ ...json, ...vendor })
    await expect(run({ input: 'openapi.json' })).rejects.toThrow(
      'Void checks JSON and forms against one schema, whatever the Content-Type, so nothing was written. The media types of these request bodies have different schemas: POST /pets (application/json, application/vnd.pet+json). Give them one schema, or a path each.',
    )
    writePost({ ...vendor, ...json })
    await expect(run({ input: 'openapi.json' })).rejects.toThrow(
      'POST /pets (application/vnd.pet+json, application/json)',
    )
    writePost({ 'application/json': {}, ...vendor })
    await expect(run({ input: 'openapi.json' })).rejects.toThrow('POST /pets')
    // `description` is a property here, not what describes the schema.
    const text = { ...pet.properties, description: { type: 'string' } }
    writePost({ ...json, 'application/vnd.pet+json': { schema: { ...pet, properties: text } } })
    await expect(run({ input: 'openapi.json' })).rejects.toThrow('POST /pets')
    const ref = { $ref: '#/components/schemas/Pet' }
    writePost(
      {
        'application/json': { schema: ref },
        'application/vnd.pet+json': { schema: { ...ref, required: ['name'] } },
      },
      { schemas: { Pet: pet } },
    )
    await expect(run({ input: 'openapi.json' })).rejects.toThrow('POST /pets')
    expect(fs.existsSync('src')).toBe(false)
    expect(fs.existsSync('routes')).toBe(false)

    const body = async () => {
      await run({ input: 'openapi.json', format: { printWidth: 200 } })
      return /withValidator\(\{ body: (.*) \}\)\(async/u.exec(
        fs.readFileSync('routes/pets.ts', 'utf8'),
      )?.[1]
    }
    writePost(json)
    await expect(body()).resolves.toBe('z.object({ id: z.int() })')
    writePost(vendor)
    await expect(body()).resolves.toBe('z.object({ id: z.int(), name: z.string() })')
    // One schema under two media types is one validator, by reference or not.
    const described = { id: { type: 'integer', description: 'The id' } }
    writePost({
      ...json,
      'application/vnd.pet+json': {
        schema: { ...pet, description: 'A pet', properties: described },
      },
    })
    await expect(body()).resolves.toBe('z.object({ id: z.int() })')
    writePost({ 'application/vnd.pet+json': { schema: ref }, ...json }, { schemas: { Pet: pet } })
    await expect(body()).resolves.toBe('PetSchema')
    const dependent = (...names: readonly string[]) => ({
      schema: { ...named, required: ['id'], dependentRequired: { id: names } },
    })
    writePost({
      'application/json': dependent('id', 'name'),
      'application/vnd.pet+json': dependent('name', 'id'),
    })
    await expect(run({ input: 'openapi.json' })).resolves.toStrictEqual([
      'src/components/index.ts',
      'routes/pets.ts',
    ])
    writePost({
      'application/json': dependent('name'),
      'application/vnd.pet+json': dependent('name', 'id'),
    })
    await expect(run({ input: 'openapi.json' })).rejects.toThrow('POST /pets')
    // The second use of an external file is bundled as a `$ref` to the first.
    fs.writeFileSync('pet.json', JSON.stringify(pet))
    const external = { schema: { $ref: './pet.json' } }
    writePost({ 'application/json': external, 'application/vnd.pet+json': external })
    await expect(body()).resolves.toBe('z.object({ id: z.int() })')
  })

  it.each(['multipart/form-data', 'Application/X-WWW-Form-Urlencoded; charset=utf-8'])(
    'fails on a JSON body of another schema than the %s beside it, in either order',
    async (mediaType) => {
      const json = { schema: { type: 'object', properties: { id: { type: 'integer' } } } }
      const form = { schema: { type: 'object', properties: { title: { type: 'string' } } } }
      writePost({ 'application/json': json, [mediaType]: form })
      await expect(run({ input: 'openapi.json' })).rejects.toThrow(
        `The media types of these request bodies have different schemas: POST /pets (application/json, ${mediaType}). Give`,
      )
      // Void reads neither JSON nor a form from the XML, so it is not named.
      writePost({ [mediaType]: form, 'application/xml': form, 'application/json': json })
      await expect(run({ input: 'openapi.json' })).rejects.toThrow(
        `POST /pets (${mediaType}, application/json). Give`,
      )
      writePost({ 'application/json': json, [mediaType]: {} })
      await expect(run({ input: 'openapi.json' })).rejects.toThrow('POST /pets')
      writePost({ 'application/json': {}, 'application/hal+json': json, [mediaType]: json })
      await expect(run({ input: 'openapi.json' })).rejects.toThrow(
        `POST /pets (application/json, application/hal+json, ${mediaType}). Give`,
      )
      expect(fs.existsSync('src')).toBe(false)
      expect(fs.existsSync('routes')).toBe(false)

      const headOf = async (content: object, components?: object) => {
        writePost(content, components)
        await run({ input: 'openapi.json' })
        return /export const POST = (.*)\(async/u.exec(
          fs.readFileSync('routes/pets.ts', 'utf8'),
        )?.[1]
      }
      const pet = { schema: { $ref: '#/components/schemas/NewPet' } }
      const inline = { schema: SPEC.components.schemas.NewPet }
      await expect(headOf({ [mediaType]: inline, 'application/json': pet })).resolves.toBe(
        'defineHandler.withValidator({ body: NewPetSchema })',
      )
      const written = 'defineHandler.withValidator({ body: z.object({ name: z.string() }) })'
      const shared = { $ref: '#/components/mediaTypes/Pet' }
      await expect(
        headOf(
          { 'application/json': shared, [mediaType]: shared },
          { mediaTypes: { Pet: inline } },
        ),
      ).resolves.toBe(written)
      // The second use of an external file is bundled as a `$ref` to the first, which is the one
      // of the shorter name: here the form of a body, and then the JSON.
      fs.writeFileSync('pet.json', JSON.stringify(inline))
      const external = { $ref: './pet.json' }
      await expect(headOf({ 'application/json': external, [mediaType]: external })).resolves.toBe(
        written,
      )
      await expect(
        headOf({ [`application/${'a'.repeat(50)}+json`]: external, [mediaType]: external }),
      ).resolves.toBe(written)
      // Without a schema of the JSON there is no validator, and the handler reads the form. A
      // media type left empty in YAML is `null`.
      await expect(headOf({ 'application/json': {}, [mediaType]: form })).resolves.toBe(
        'defineHandler',
      )
      await expect(headOf({ 'application/json': null, [mediaType]: null })).resolves.toBe(
        'defineHandler',
      )
      await expect(headOf({ [mediaType]: form })).resolves.toBe('defineHandler')
    },
  )

  it('checks the routes before the db schema is written, and against its file', async () => {
    fs.mkdirSync('prisma')
    fs.writeFileSync('prisma/schema.prisma', 'model Pet {\n  id Int @id\n}\n')
    const db = { input: 'prisma/schema.prisma', output: 'src/db/schema.ts' } as const
    const paths = { '/db/schema': { get: { responses: {} } } }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths }))
    await expect(run({ input: 'openapi.json', output: 'src', db })).rejects.toThrow(
      'src/db/schema.ts is a file of /db/schema',
    )
    expect(fs.existsSync('src')).toBe(false)

    const conflict = { '/components': { get: { responses: {} } } }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths: conflict }))
    await expect(run({ input: 'openapi.json', output: 'src', db })).rejects.toThrow(
      'src/components/index.ts is a file of /components',
    )
    expect(fs.existsSync('src')).toBe(false)
  })

  it('writes the hooks of a library over the routes Void types', async () => {
    const written = await run({
      input: 'openapi.json',
      basePath: '/api',
      swr: { output: 'src/swr.ts' },
    })
    expect(written).toStrictEqual([
      'src/components/index.ts',
      'routes/api/pets.ts',
      'routes/api/health.ts',
      'src/swr.ts',
    ])
    expect(fs.readFileSync('src/swr.ts', 'utf8')).toBe(
      `import useSWR from 'swr'
import type { Key, SWRConfiguration, BareFetcher } from 'swr'
import useSWRImmutable from 'swr/immutable'
import useSWRMutation from 'swr/mutation'
import type { SWRMutationConfiguration } from 'swr/mutation'
import { fetch } from 'void/client/react'
import type { RouteMap } from 'void/routes'

/** The options of Void's \`fetch\` that are the request's, not the route's. */
export type RequestOptions = Pick<
  NonNullable<Parameters<typeof fetch>[1]>,
  'headers' | 'baseURL' | 'retry' | 'timeout'
>

export function getPostPetsMutationKey() {
  return ['/api/pets', 'POST'] as const
}

export function usePostPets<TError = unknown>(options?: {
  mutation?: SWRMutationConfiguration<
    RouteMap['/api/pets']['POST']['output'] | undefined,
    TError,
    Key,
    RouteMap['/api/pets']['POST']['input']
  > & { swrKey?: Key }
  options?: RequestOptions
}) {
  const { mutation, options: requestOptions } = options ?? {}
  const { swrKey: customKey, ...config } = mutation ?? {}
  const swrKey = customKey ?? getPostPetsMutationKey()
  return {
    swrKey,
    ...useSWRMutation(
      swrKey,
      async (_: Key, { arg }: { arg: RouteMap['/api/pets']['POST']['input'] }) =>
        fetch('/api/pets', { ...requestOptions, ...arg, method: 'POST' }),
      config,
    ),
  }
}

export function getGetHealthKey() {
  return ['/api/health'] as const
}

export function useGetHealth<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    RouteMap['/api/health']['GET']['output'],
    TError,
    BareFetcher<RouteMap['/api/health']['GET']['output']>
  > & { swrKey?: Key; enabled?: boolean }
  options?: RequestOptions
}) {
  const { swr, options: requestOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...config } = swr ?? {}
  const swrKey = enabled === false ? null : (customKey ?? getGetHealthKey())
  return {
    swrKey,
    ...useSWR<RouteMap['/api/health']['GET']['output'], TError>(
      swrKey,
      async () => fetch('/api/health', { ...requestOptions }),
      config,
    ),
  }
}

export function useImmutableGetHealth<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    RouteMap['/api/health']['GET']['output'],
    TError,
    BareFetcher<RouteMap['/api/health']['GET']['output']>
  > & { swrKey?: Key; enabled?: boolean }
  options?: RequestOptions
}) {
  const { swr, options: requestOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...config } = swr ?? {}
  const swrKey = enabled === false ? null : (customKey ?? getGetHealthKey())
  return {
    swrKey,
    ...useSWRImmutable<RouteMap['/api/health']['GET']['output'], TError>(
      swrKey,
      async () => fetch('/api/health', { ...requestOptions }),
      config,
    ),
  }
}
`,
    )
  })

  it('calls the client Void ships for the framework of each library', async () => {
    const outputs = {
      swr: 'src/hooks/swr.ts',
      'tanstack-query': 'src/hooks/tanstack-query.ts',
      'vue-query': 'src/hooks/vue-query.ts',
      'svelte-query': 'src/hooks/svelte-query.ts',
      'solid-query': 'src/hooks/solid-query.ts',
    }
    const written = await run({
      input: 'openapi.json',
      swr: { output: outputs.swr },
      'tanstack-query': { output: outputs['tanstack-query'] },
      'vue-query': { output: outputs['vue-query'] },
      'svelte-query': { output: outputs['svelte-query'] },
      'solid-query': { output: outputs['solid-query'] },
    })
    expect(written.slice(3)).toStrictEqual(Object.values(outputs))
    expect(
      Object.values(outputs).map((file) =>
        [...fs.readFileSync(file, 'utf8').matchAll(/from '([^']*)'/gu)].map(
          ([, specifier]) => specifier,
        ),
      ),
    ).toStrictEqual([
      [
        'swr',
        'swr',
        'swr/immutable',
        'swr/mutation',
        'swr/mutation',
        'void/client/react',
        'void/routes',
      ],
      ['@tanstack/react-query', '@tanstack/react-query', 'void/client/react', 'void/routes'],
      ['@tanstack/vue-query', '@tanstack/vue-query', 'void/client/vue', 'void/routes'],
      ['@tanstack/svelte-query', '@tanstack/svelte-query', 'void/client/svelte', 'void/routes'],
      ['@tanstack/solid-query', '@tanstack/solid-query', 'void/client/solid', 'void/routes'],
    ])
  })

  it('writes the infinite hooks of a paginated operation that takes an input', async () => {
    const parameters = [{ name: 'cursor', in: 'query', schema: { type: 'string' } }]
    const paths = {
      '/pets': { get: { 'x-pagination': true, parameters, responses: {} } },
      '/tags': { get: { 'x-pagination': true, responses: {} } },
      '/owners': { get: { parameters, responses: {} } },
    }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths }))
    await run({ input: 'openapi.json', 'tanstack-query': { output: 'src/query.ts' } })
    expect(
      [...fs.readFileSync('src/query.ts', 'utf8').matchAll(/^export function (\w+)/gmu)].map(
        ([, name]) => name,
      ),
    ).toStrictEqual([
      'getGetPetsQueryKey',
      'getGetPetsQueryOptions',
      'useGetPets',
      'useSuspenseGetPets',
      'getGetPetsInfiniteQueryKey',
      'getGetPetsInfiniteQueryOptions',
      'useInfiniteGetPets',
      'useSuspenseInfiniteGetPets',
      'getGetTagsQueryKey',
      'getGetTagsQueryOptions',
      'useGetTags',
      'useSuspenseGetTags',
      'getGetOwnersQueryKey',
      'getGetOwnersQueryOptions',
      'useGetOwners',
      'useSuspenseGetOwners',
    ])
  })

  it('fails on two operations that are one hook name, before anything is written', async () => {
    const paths = {
      '/pets/{id}': { get: { responses: {} } },
      '/pets/id': { get: { responses: {} } },
    }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths }))
    await expect(run({ input: 'openapi.json', swr: { output: 'src/swr.ts' } })).rejects.toThrow(
      'The hooks are named by method and path, and these are the name of two operations: GetPetsId',
    )
    expect(fs.existsSync('src')).toBe(false)
    expect(fs.existsSync('routes')).toBe(false)
  })

  it('fails on an infinite hook named as a hook of another operation, before anything is written', async () => {
    const parameters = [{ name: 'page', in: 'query', schema: { type: 'integer' } }]
    const paths = {
      '/foo/{id}': { get: { 'x-pagination': true, parameters, responses: {} } },
      '/foo/{id}/infinite': { get: { responses: {} } },
    }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths }))
    const both = '(GET /foo/{id} and GET /foo/{id}/infinite)'
    const message =
      'The infinite hooks of a paginated operation need names no other operation has, so nothing was written. Two operations export each of these: '
    const queries = `getGetFooIdInfiniteQueryKey ${both}; getGetFooIdInfiniteQueryOptions ${both}`
    const swr = { output: 'src/swr.ts' }
    const query = { output: 'src/query.ts' }
    await expect(run({ input: 'openapi.json', swr })).rejects.toThrow(
      `${message}getGetFooIdInfiniteKey ${both}`,
    )
    await Promise.all(
      ['tanstack-query', 'vue-query', 'svelte-query', 'solid-query'].map((library) =>
        expect(run({ input: 'openapi.json', [library]: query })).rejects.toThrow(
          `${message}${queries}`,
        ),
      ),
    )
    await expect(
      run({ input: 'openapi.json', 'tanstack-query': query, 'vue-query': query, swr }),
    ).rejects.toThrow(`${message}getGetFooIdInfiniteKey ${both}; ${queries}`)
    expect(fs.existsSync('src')).toBe(false)
    expect(fs.existsSync('routes')).toBe(false)

    // No infinite hooks are written without hooks, or without `x-pagination`.
    await run({ input: 'openapi.json' })
    const plain = { ...paths, '/foo/{id}': { get: { parameters, responses: {} } } }
    fs.writeFileSync('openapi.json', JSON.stringify({ ...SPEC, paths: plain }))
    await run({ input: 'openapi.json', 'tanstack-query': query, swr })
    expect(fs.existsSync('src/query.ts')).toBe(true)
  })
})
