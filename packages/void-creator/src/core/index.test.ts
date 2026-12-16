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
})
