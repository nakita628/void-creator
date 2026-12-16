import { Effect } from 'effect'
import { describe, expect, it } from 'vite-plus/test'

import { parseConfig } from './index.js'

function messageOf(config: unknown) {
  return Effect.runPromise(
    parseConfig(config).pipe(
      Effect.match({ onFailure: (error) => error.message, onSuccess: () => 'ok' }),
    ),
  )
}

describe('parseConfig', () => {
  it('accepts a config, and returns it as it is', async () => {
    const config = {
      input: 'openapi.yaml',
      schema: 'valibot',
      output: 'src/routes',
      basePath: '/api',
      pathAlias: '@/',
      components: {
        output: 'src/components',
        schemas: { output: 'src/components/schemas', split: true, exportTypes: true },
        responses: { output: 'src/components/responses.ts' },
      },
      format: { semi: true },
    }
    await expect(Effect.runPromise(parseConfig(config))).resolves.toStrictEqual(config)
  })

  it('accepts a db block, with or without a document', async () => {
    const config = {
      db: {
        input: 'prisma/schema.prisma',
        output: 'db/schema.ts',
        relation: true,
        auth: { options: { plugins: [] }, tables: { user: 'userTable' } },
        er: { output: ['docs/er.md', 'docs/er.svg'], theme: 'dark', wireStyle: 'orthogonal' },
        docs: { output: 'docs/schema', client: 'drizzle' },
      },
    }
    await expect(Effect.runPromise(parseConfig(config))).resolves.toStrictEqual(config)
    await expect(
      messageOf({ input: 'a.yaml', db: { input: 'schema.prisma', auth: true } }),
    ).resolves.toBe('ok')
  })

  it.each([
    [
      { input: 'openapi.txt' },
      'Invalid config: input: must be .yaml | .yml | .json | .tsp, or an http(s) URL',
    ],
    [{ input: 'a.yaml', basePath: 'api' }, "Invalid config: basePath: must start with '/'"],
    [
      { input: 'a.yaml', pathAlias: '' },
      "Invalid config: pathAlias: must be an import prefix such as '@/'",
    ],
    [
      { input: 'a.yaml', components: { schemas: { output: 'src/schemas.ts', split: true } } },
      'Invalid config: components.schemas.output: must be a directory, not a .ts file',
    ],
    [{}, 'Invalid config: name an `input` document, a `db` block, or both'],
    [
      { input: 'a.yaml', swr: { output: 'src/hooks' } },
      'Invalid config: swr.output: must be a .ts file',
    ],
    [
      { db: { input: 'schema.prisma' }, 'vue-query': { output: 'src/hooks.ts' } },
      'Invalid config: vue-query: the hooks are written from an `input` document',
    ],
    [{ db: { input: 'schema.sql' } }, 'Invalid config: db.input: must be a .prisma file'],
    [
      { db: { input: 'schema.prisma', output: 'db' } },
      'Invalid config: db.output: must be a .ts file',
    ],
    [
      { db: { input: 'schema.prisma', auth: { tables: { user: 'user-table' } } } },
      'Invalid config: db.auth.tables.user: must be an exported name',
    ],
  ])('names the field of %j', async (config, message) => {
    await expect(messageOf(config)).resolves.toBe(message)
  })
})
