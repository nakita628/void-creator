import type { OpenAPI } from 'oas-truth'
import { describe, expect, it } from 'vite-plus/test'

import { collectRouteFiles } from './routes.js'

const responses = { 200: { description: 'OK' } }

function document(paths: OpenAPI['paths']): OpenAPI {
  return { openapi: '3.1.0', info: { title: 'Test', version: '1.0.0' }, paths }
}

describe('collectRouteFiles', () => {
  it('names a path a file, and a path another continues the index of its directory', () => {
    const { files, unsupported } = collectRouteFiles(
      document({
        '/': { get: { responses } },
        '/pets': { get: { responses }, post: { responses } },
        '/pets/{petId}': { delete: { responses }, get: { responses } },
        '/files/{name}.json': { get: { responses } },
      }),
      '/api',
    )
    expect(unsupported).toStrictEqual([])
    expect(
      files.map((file) => [file.file, file.alternate, file.operations.map((op) => op.method)]),
    ).toStrictEqual([
      ['api/index', 'api', ['GET']],
      ['api/pets/index', 'api/pets', ['GET', 'POST']],
      ['api/pets/[petId]', 'api/pets/[petId]/index', ['GET', 'DELETE']],
      ['api/files/[name].json', 'api/files/[name].json/index', ['GET']],
    ])
  })

  it('names the root index without a base path', () => {
    const { files } = collectRouteFiles(document({ '/': { get: { responses } } }), undefined)
    expect(files.map((file) => [file.file, file.alternate])).toStrictEqual([['index', undefined]])
  })

  it('reports a segment with two parameters, which Void has no file for', () => {
    const { files, unsupported } = collectRouteFiles(
      document({ '/range/{from}-{to}': { get: { responses } } }),
      undefined,
    )
    expect(files).toStrictEqual([])
    expect(unsupported).toStrictEqual(['/range/{from}-{to}'])
  })

  it('merges the parameters of the path and the operation, the operation winning', () => {
    const { files } = collectRouteFiles(
      {
        ...document({
          '/pets/{petId}': {
            parameters: [
              { name: 'petId', in: 'path', required: true, schema: { type: 'string' } },
              { $ref: '#/components/parameters/Limit' },
            ],
            get: {
              parameters: [
                { name: 'petId', in: 'path', required: true, schema: { type: 'integer' } },
              ],
              responses,
            },
          },
        }),
        components: {
          parameters: { Limit: { name: 'limit', in: 'query', schema: { type: 'integer' } } },
        },
      },
      undefined,
    )
    expect(files[0]?.operations[0]?.parameters).toStrictEqual([
      { name: 'petId', in: 'path', required: true, schema: { type: 'integer' } },
      { name: 'limit', in: 'query', schema: { type: 'integer' } },
    ])
  })
})
