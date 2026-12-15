import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import * as NodeFileSystem from '@effect/platform-node/NodeFileSystem'
import { organization } from 'better-auth/plugins'
import { Effect } from 'effect'
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'

import type { DbConfig } from '../config/index.js'
import type { VoidSchemaOptions } from './index.js'
import { loadVoidSchema, makeDbSchema } from './index.js'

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
