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
  ])('names the field of %j', async (config, message) => {
    await expect(messageOf(config)).resolves.toBe(message)
  })
})
