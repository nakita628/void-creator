import type { OpenAPI } from 'oas-truth'
import { describe, expect, it } from 'vite-plus/test'

import { collectRouteFiles, resolveMedia } from './routes.js'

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

  it('reports the paths that are one route file', () => {
    const pets = collectRouteFiles(
      document({
        '/pets': { get: { responses } },
        '/pets/index': { post: { responses } },
        '/owners': { get: { responses } },
      }),
      undefined,
    )
    expect(pets.unsupported).toStrictEqual([])
    expect(pets.collisions).toStrictEqual([{ file: 'pets/index', paths: ['/pets', '/pets/index'] }])

    const root = collectRouteFiles(
      document({ '/': { get: { responses } }, '/index': { post: { responses } } }),
      '/api',
    )
    expect(root.collisions).toStrictEqual([{ file: 'api/index', paths: ['/', '/index'] }])

    const spelled = collectRouteFiles(
      document({ '/pets': { get: { responses } }, '/pets/': { post: { responses } } }),
      undefined,
    )
    expect(spelled.collisions).toStrictEqual([{ file: 'pets', paths: ['/pets', '/pets/'] }])
  })

  it('reports no collision for a path and the paths below it', () => {
    const { collisions } = collectRouteFiles(
      document({
        '/': { get: { responses } },
        '/pets': { get: { responses } },
        '/pets/{petId}': { get: { responses } },
        '/pets/index/{petId}': { get: { responses } },
      }),
      undefined,
    )
    expect(collisions).toStrictEqual([])
  })

  it('names no other file for a route when that file is another route', () => {
    const search = collectRouteFiles(
      document({
        '/search': { get: { responses } },
        '/search/index': { get: { responses } },
        '/search/index/status': { get: { responses } },
      }),
      undefined,
    )
    expect(search.collisions).toStrictEqual([])
    expect(search.files.map((file) => [file.file, file.alternate])).toStrictEqual([
      ['search/index', 'search'],
      ['search/index/index', undefined],
      ['search/index/status', 'search/index/status/index'],
    ])

    const root = collectRouteFiles(
      document({
        '/': { get: { responses } },
        '/index': { get: { responses } },
        '/index/status': { get: { responses } },
      }),
      undefined,
    )
    expect(root.collisions).toStrictEqual([])
    expect(root.files.map((file) => [file.file, file.alternate])).toStrictEqual([
      ['index', undefined],
      ['index/index', undefined],
      ['index/status', 'index/status/index'],
    ])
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

describe('resolveMedia', () => {
  const pet = { schema: { type: 'object' } } as const
  const openapi: OpenAPI = {
    ...document({ '/pets': { post: { requestBody: { content: { 'application/json': pet } } } } }),
    components: {
      mediaTypes: {
        Pet: pet,
        Alias: { $ref: '#/components/mediaTypes/Pet' },
        Loop: { $ref: '#/components/mediaTypes/Loop' },
      },
    },
  }

  it.each([
    ['a media type', pet, pet],
    ['a reference to a component', { $ref: '#/components/mediaTypes/Alias' }, pet],
    [
      'a reference to the body of a path',
      { $ref: '#/paths/~1pets/post/requestBody/content/application~1json' },
      pet,
    ],
    ['a reference to nothing', { $ref: '#/components/mediaTypes/Missing' }, undefined],
    ['a reference to itself', { $ref: '#/components/mediaTypes/Loop' }, undefined],
    ['a media type left empty', null, undefined],
  ])('reads %s', (_, value, media) => {
    expect(resolveMedia(value, openapi)).toStrictEqual(media)
  })
})
