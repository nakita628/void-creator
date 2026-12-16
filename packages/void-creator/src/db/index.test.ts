import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import * as NodeFileSystem from '@effect/platform-node/NodeFileSystem'
import { organization } from 'better-auth/plugins'
import type { FileSystem } from 'effect'
import { Effect } from 'effect'
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'

import type { DbConfig } from '../config/index.js'
import type { ErDiagramOptions, SchemaDocsOptions, VoidSchemaOptions } from './index.js'
import {
  loadErDiagram,
  loadSchemaDocs,
  loadVoidSchema,
  makeDbSchema,
  makeDocs,
  makeErDiagrams,
  writeAuthModels,
} from './index.js'

/** The options the generator was called with, or the message of the failure. */
function run(db: DbConfig) {
  const calls: VoidSchemaOptions[] = []
  return Effect.runPromise(
    makeDbSchema(db, (options) => {
      calls.push(options)
      return 'code'
    }).pipe(
      Effect.match({ onFailure: (error) => error.message, onSuccess: () => calls }),
      Effect.provide(NodeFileSystem.layer),
    ),
  )
}

const AUTH_TABLES = {
  user: 'userTable',
  session: 'sessionTable',
  account: 'accountTable',
  verification: 'verificationTable',
}

describe('makeDbSchema', () => {
  it('passes the schema alone without auth', async () => {
    await expect(run({ input: 'schema.prisma' })).resolves.toStrictEqual([
      { schema: 'schema.prisma' },
    ])
    await expect(
      run({ input: 'schema.prisma', relation: true, auth: false }),
    ).resolves.toStrictEqual([{ schema: 'schema.prisma', relation: true }])
  })

  it("takes Better Auth's own tables", async () => {
    await expect(run({ input: 'schema.prisma', auth: true })).resolves.toStrictEqual([
      { schema: 'schema.prisma', external: { module: '@auth-schema', tables: AUTH_TABLES } },
    ])
  })

  it('names a table after its key, whatever it is renamed to', async () => {
    await expect(
      run({
        input: 'schema.prisma',
        auth: {
          options: {
            user: { modelName: 'users' },
            plugins: [organization({ schema: { organization: { modelName: 'workspace' } } })],
          },
        },
      }),
    ).resolves.toStrictEqual([
      {
        schema: 'schema.prisma',
        external: {
          module: '@auth-schema',
          tables: {
            users: 'userTable',
            session: 'sessionTable',
            account: 'accountTable',
            verification: 'verificationTable',
            workspace: 'organizationTable',
            member: 'memberTable',
            invitation: 'invitationTable',
          },
        },
      },
    ])
  })

  it('adds the tables of the config to the ones of the options', async () => {
    await expect(
      run({
        input: 'schema.prisma',
        auth: { module: '#auth', tables: { audit_log: 'auditTable' } },
      }),
    ).resolves.toStrictEqual([
      {
        schema: 'schema.prisma',
        external: { module: '#auth', tables: { ...AUTH_TABLES, audit_log: 'auditTable' } },
      },
    ])
  })

  it('names the Prisma schema of a failure', async () => {
    await expect(
      Effect.runPromise(
        makeDbSchema({ input: 'schema.prisma' }, () => {
          throw new Error('Unsupported provider: mongodb')
        }).pipe(
          Effect.match({ onFailure: (error) => error.message, onSuccess: () => 'ok' }),
          Effect.provide(NodeFileSystem.layer),
        ),
      ),
    ).resolves.toBe('schema.prisma: Unsupported provider: mongodb')
  })
})

const PRISMA = `datasource db {
  provider = "sqlite"
}

model User {
  id    String @id
  posts Post[]

  @@map("user")
}

model Post {
  id       String @id
  authorId String
  author   User   @relation(fields: [authorId], references: [id])
}
`

/** Whether the Prisma schema was written, or the message of the failure. */
function writeModels(db: DbConfig) {
  return Effect.runPromise(
    writeAuthModels(db).pipe(
      Effect.match({ onFailure: (error) => error.message, onSuccess: (written) => written }),
      Effect.provide(NodeFileSystem.layer),
    ),
  )
}

/** The names of the models of the Prisma schema. */
function modelsOf(file: string) {
  return [...fs.readFileSync(file, 'utf8').matchAll(/^model (?<name>\w+)/gmu)].map(
    (match) => match.groups?.name,
  )
}

describe('writeAuthModels', () => {
  const origin = process.cwd()
  let dir: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'void-creator-auth-models-'))
    process.chdir(dir)
  })

  afterEach(() => {
    process.chdir(origin)
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('leaves the Prisma schema alone without auth', async () => {
    fs.writeFileSync('schema.prisma', PRISMA)
    await expect(writeModels({ input: 'schema.prisma' })).resolves.toBe(false)
    await expect(writeModels({ input: 'schema.prisma', auth: { models: false } })).resolves.toBe(
      false,
    )
    expect(fs.readFileSync('schema.prisma', 'utf8')).toBe(PRISMA)
  })

  it('adds the models of Better Auth to the ones of the project', async () => {
    fs.writeFileSync('schema.prisma', PRISMA)
    await expect(writeModels({ input: 'schema.prisma', auth: true })).resolves.toBe(true)
    expect(modelsOf('schema.prisma')).toStrictEqual([
      'User',
      'Post',
      'Session',
      'Account',
      'Verification',
    ])
    // The model that was there keeps its own fields and gets the ones of Better Auth.
    expect(/^model User \{[^}]*\}/mu.exec(fs.readFileSync('schema.prisma', 'utf8'))?.[0]).toBe(
      `model User {
  id    String @id
  posts Post[]

  name          String
  email         String
  emailVerified Boolean   @default(false)
  image         String?
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  sessions      Session[]
  accounts      Account[]

  @@map("user")
  @@unique([email])
}`,
    )
  })

  it('writes nothing once the models are there', async () => {
    fs.writeFileSync('schema.prisma', PRISMA)
    await writeModels({ input: 'schema.prisma', auth: true })
    const written = fs.readFileSync('schema.prisma', 'utf8')
    await expect(writeModels({ input: 'schema.prisma', auth: true })).resolves.toBe(false)
    expect(fs.readFileSync('schema.prisma', 'utf8')).toBe(written)
  })

  it('adds the models of the plugins, under the names of the options', async () => {
    fs.writeFileSync('schema.prisma', PRISMA)
    await writeModels({
      input: 'schema.prisma',
      auth: {
        options: {
          plugins: [organization({ schema: { organization: { modelName: 'workspace' } } })],
        },
      },
    })
    expect(modelsOf('schema.prisma')).toStrictEqual([
      'User',
      'Post',
      'Session',
      'Account',
      'Verification',
      'Workspace',
      'Member',
      'Invitation',
    ])
  })

  it('starts a Prisma schema that is not there', async () => {
    await expect(writeModels({ input: 'prisma/schema.prisma', auth: true })).resolves.toBe(true)
    expect(modelsOf('prisma/schema.prisma')).toStrictEqual([
      'User',
      'Session',
      'Account',
      'Verification',
    ])
  })

  it('names a provider Better Auth has no models for', async () => {
    fs.writeFileSync('schema.prisma', PRISMA.replace('sqlite', 'oracle'))
    await expect(writeModels({ input: 'schema.prisma', auth: true })).resolves.toBe(
      'schema.prisma: the datasource provider "oracle" is not one Better Auth writes models for',
    )
  })
})

/** The files made and the options the generator was called with, or the message of the failure. */
function runEr(db: DbConfig) {
  const calls: ErDiagramOptions[] = []
  return Effect.runPromise(
    makeErDiagrams(db, (options) => {
      calls.push(options)
      return options.format === 'png' ? new Uint8Array([1, 2]) : `er.${options.format}`
    }).pipe(
      Effect.match({
        onFailure: (error) => error.message,
        onSuccess: (files) => ({ files, calls }),
      }),
    ),
  )
}

describe('makeErDiagrams', () => {
  it('makes nothing without an er block', async () => {
    await expect(runEr({ input: 'schema.prisma' })).resolves.toStrictEqual({ files: [], calls: [] })
  })

  it('makes one diagram, in the format of its extension', async () => {
    await expect(
      runEr({ input: 'schema.prisma', er: { output: 'docs/er.md' } }),
    ).resolves.toStrictEqual({
      files: [{ path: 'docs/er.md', content: 'er.md' }],
      calls: [{ schema: 'schema.prisma', format: 'md' }],
    })
  })

  it('gives the theme and the wires to the drawings alone', async () => {
    await expect(
      runEr({
        input: 'schema.prisma',
        er: {
          output: ['er.dbml', 'er.svg', 'er.png'],
          theme: 'dark',
          wireStyle: 'orthogonal',
        },
      }),
    ).resolves.toStrictEqual({
      files: [
        { path: 'er.dbml', content: 'er.dbml' },
        { path: 'er.svg', content: 'er.svg' },
        { path: 'er.png', content: new Uint8Array([1, 2]) },
      ],
      calls: [
        { schema: 'schema.prisma', format: 'dbml' },
        { schema: 'schema.prisma', format: 'svg', theme: 'dark', wireStyle: 'orthogonal' },
        { schema: 'schema.prisma', format: 'png', theme: 'dark', wireStyle: 'orthogonal' },
      ],
    })
  })

  it('names the Prisma schema of a failure', async () => {
    await expect(
      Effect.runPromise(
        makeErDiagrams({ input: 'schema.prisma', er: { output: 'er.md' } }, () => {
          throw new Error('Schema not found')
        }).pipe(Effect.match({ onFailure: (error) => error.message, onSuccess: () => 'ok' })),
      ),
    ).resolves.toBe('schema.prisma: Schema not found')
  })
})

/** The files made and the options the generator was called with. */
function runDocs(db: DbConfig) {
  const calls: SchemaDocsOptions[] = []
  return Effect.runPromise(
    makeDocs(db, (options) => {
      calls.push(options)
      return [
        { path: 'README.md', content: '# Schema' },
        { path: 'tables/User.svg', content: '<svg />' },
      ]
    }).pipe(Effect.map((files) => ({ files, calls }))),
  )
}

describe('makeDocs', () => {
  it('makes nothing without a docs block', async () => {
    await expect(runDocs({ input: 'schema.prisma' })).resolves.toStrictEqual({
      files: [],
      calls: [],
    })
  })

  it('puts the files under the directory', async () => {
    await expect(
      runDocs({ input: 'schema.prisma', docs: { output: 'docs/schema' } }),
    ).resolves.toStrictEqual({
      files: [
        { path: path.join('docs/schema', 'README.md'), content: '# Schema' },
        { path: path.join('docs/schema', 'tables/User.svg'), content: '<svg />' },
      ],
      calls: [{ schema: 'schema.prisma' }],
    })
  })

  it('passes the options of the block', async () => {
    const { calls } = await runDocs({
      input: 'schema.prisma',
      docs: { output: 'docs', theme: 'dark', wireStyle: 'orthogonal', client: 'drizzle' },
    })
    expect(calls).toStrictEqual([
      { schema: 'schema.prisma', theme: 'dark', wireStyle: 'orthogonal', client: 'drizzle' },
    ])
  })
})

/** A package in the `node_modules` of `root`, with the manifest and the entry given. */
function installPackage(root: string, name: string, manifest: object, entry?: string) {
  const dir = path.join(root, 'node_modules', name)
  fs.mkdirSync(path.join(dir, 'dist'), { recursive: true })
  fs.writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({ name, type: 'module', ...manifest }),
  )
  if (entry !== undefined) fs.writeFileSync(path.join(dir, 'dist/entry.js'), entry)
}

/** A `hekireki` in the project's `node_modules`, with the manifest and the entry given. */
function install(manifest: object, entry?: string) {
  installPackage('.', 'hekireki', manifest, entry)
}

/** What the loaded generator returns for a schema, or the message of the failure. */
function load() {
  return Effect.runPromise(
    Effect.gen(function* () {
      const voidSchema = yield* loadVoidSchema()
      return yield* Effect.promise(async () => voidSchema({ schema: 'schema.prisma' }))
    }).pipe(
      Effect.match({ onFailure: (error) => error.message, onSuccess: (code) => code }),
      Effect.provide(NodeFileSystem.layer),
    ),
  )
}

describe('loadVoidSchema', () => {
  const origin = process.cwd()
  let dir: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'void-creator-hekireki-'))
    process.chdir(dir)
  })

  afterEach(() => {
    process.chdir(origin)
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('loads the generator of the project', async () => {
    install(
      {
        exports: {
          './void': { import: './dist/entry.js' },
          './package.json': './package.json',
        },
      },
      'export const voidSchema = ({ schema }) => `// ${schema}`',
    )
    await expect(load()).resolves.toBe('// schema.prisma')
  })

  it('says to install hekireki when it is not there', async () => {
    await expect(load()).resolves.toBe(
      "The db block needs hekireki, which writes Void's schema from a Prisma schema, and it is not installed. Install it: npm install -D hekireki",
    )
  })

  it('says to update a hekireki from before the generator was exported', async () => {
    install({ exports: { '.': './dist/index.js', './package.json': './package.json' } })
    await expect(load()).resolves.toBe(
      'The hekireki installed has no `voidSchema` (hekireki/void, from 0.63.0). Update it: npm install -D hekireki@latest',
    )
  })
})

/** The name of what was loaded, or the message of the failure. */
function nameOf<E extends { readonly message: string }>(
  loaded: Effect.Effect<{ readonly name: string }, E, FileSystem.FileSystem>,
) {
  return Effect.runPromise(
    loaded.pipe(
      Effect.match({ onFailure: (error) => error.message, onSuccess: (fn) => fn.name }),
      Effect.provide(NodeFileSystem.layer),
    ),
  )
}

describe('loadErDiagram and loadSchemaDocs', () => {
  const origin = process.cwd()
  let dir: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'void-creator-hekireki-er-'))
    process.chdir(dir)
  })

  afterEach(() => {
    process.chdir(origin)
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('loads the generators of the project', async () => {
    install(
      { exports: { './er': { import: './dist/entry.js' }, './docs': './dist/entry.js' } },
      'export function erDiagram() {}\nexport function schemaDocs() {}',
    )
    await expect(nameOf(loadErDiagram())).resolves.toBe('erDiagram')
    await expect(nameOf(loadSchemaDocs())).resolves.toBe('schemaDocs')
  })

  it('says to update a hekireki from before the generators were exported', async () => {
    install({ exports: { './void': { import: './dist/entry.js' } } })
    await expect(nameOf(loadErDiagram())).resolves.toBe(
      'The hekireki installed has no `erDiagram` (hekireki/er, from 0.65.0). Update it: npm install -D hekireki@latest',
    )
    await expect(nameOf(loadSchemaDocs())).resolves.toBe(
      'The hekireki installed has no `schemaDocs` (hekireki/docs, from 0.65.0). Update it: npm install -D hekireki@latest',
    )
  })
})
