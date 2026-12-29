import type { OpenAPI } from 'oas-truth'
import { isRecord } from 'oas-truth'
import { describe, expect, it } from 'vite-plus/test'

import { hoistSchemas } from './hoist.js'

const BODY = '#/paths/~1a/post/requestBody/content/application~1json/schema'
const NAME = 'PathsAPostRequestBodyContentApplicationJson'

/** The bundled document may have a `$ref` to any place, which the type of a document leaves out. */
function isOpenAPI(value: unknown): value is OpenAPI {
  return isRecord(value)
}

/** The document with its schemas hoisted. */
function hoist(document: unknown) {
  if (!isOpenAPI(document)) throw new Error('not a document')
  return hoistSchemas(document)
}

/** A document whose `POST /a` has a JSON body of `body`, with `schemas` as its components. */
function makeDocument(body: object, schemas: object) {
  return {
    openapi: '3.1.0',
    info: { title: 'Test', version: '1.0.0' },
    paths: {
      '/a': {
        post: { requestBody: { content: { 'application/json': { schema: body } } }, responses: {} },
      },
    },
    components: { schemas },
  }
}

const pet = { type: 'object', properties: { id: { type: 'integer' } } }

/** A member of a discriminator, told by its `kind`. */
const cat = { type: 'object', properties: { kind: { const: 'cat' } } }

/** A member of a discriminator, with a property that is what `ref` leads to. */
function withFriend(ref: string) {
  return {
    type: 'object',
    properties: { kind: { const: 'cat' }, friend: { $ref: ref } },
  }
}

describe('hoistSchemas', () => {
  it('leaves a document whose $refs are to components', () => {
    const openapi = makeDocument({ $ref: '#/components/schemas/a~1b' }, { 'a/b': pet })
    expect(hoist(openapi)).toStrictEqual(openapi)
  })

  it('moves the schema of a body, under a name no component has', () => {
    const { paths, components } = hoist(
      makeDocument(pet, { Pet: { $ref: BODY }, [NAME]: { type: 'string' } }),
    )
    expect(paths).toStrictEqual(makeDocument({ $ref: `#/components/schemas/${NAME}2` }, {}).paths)
    expect(components?.schemas).toStrictEqual({
      Pet: { $ref: `#/components/schemas/${NAME}2` },
      [NAME]: { type: 'string' },
      [`${NAME}2`]: pet,
    })
  })

  it('leaves a part of a schema where it is, and follows a $ref to a $ref', () => {
    const { paths, components } = hoist(
      makeDocument(
        { type: 'object', properties: { own: pet, other: { $ref: '#/components/schemas/Pet' } } },
        {
          Pet: pet,
          A: { $ref: `${BODY}/properties/own` },
          B: { $ref: `${BODY}/properties/other` },
        },
      ),
    )
    const name = `${NAME}SchemaPropertiesOwn`
    expect(paths?.['/a']?.post?.requestBody).toStrictEqual({
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: { own: pet, other: { $ref: '#/components/schemas/Pet' } },
          },
        },
      },
    })
    expect(components?.schemas).toStrictEqual({
      Pet: pet,
      A: { $ref: `#/components/schemas/${name}` },
      B: { $ref: '#/components/schemas/Pet' },
      [name]: pet,
    })
  })

  it('declares a boolean schema as an object', () => {
    const { components } = hoist({
      ...makeDocument({ $ref: '#/$defs/any' }, { None: { $ref: '#/$defs/none' } }),
      $defs: {
        any: true,
        none: false,
      },
    })
    expect(components?.schemas).toStrictEqual({
      None: { $ref: '#/components/schemas/DefsNone' },
      DefsAny: {},
      DefsNone: { not: {} },
    })
  })

  const oneOf = [{ $ref: BODY }, { $ref: '#/components/schemas/Dog' }]
  const dog = oneOf[1]
  const discriminator = { propertyName: 'kind' }

  it('writes a member of a discriminator in place, unless the mapping names it', () => {
    const mapping = { cat: BODY, dog: '#/components/schemas/Dog' }
    const { components } = hoist(
      makeDocument(cat, {
        Dog: pet,
        Mapped: { oneOf, discriminator: { ...discriminator, mapping } },
        Unmapped: { oneOf, discriminator },
      }),
    )
    const ref = `#/components/schemas/${NAME}`
    expect(components?.schemas).toStrictEqual({
      Dog: pet,
      Mapped: {
        oneOf: [{ $ref: ref }, dog],
        discriminator: { ...discriminator, mapping: { ...mapping, cat: ref } },
      },
      Unmapped: { oneOf: [cat, dog], discriminator },
      [NAME]: cat,
    })
  })

  it('leaves out a discriminator that tells no member apart', () => {
    const { components } = hoist(
      makeDocument(pet, {
        Dog: pet,
        Shared: { oneOf, discriminator },
        Inline: { oneOf: [pet, dog], discriminator },
        Component: { oneOf: [dog], discriminator },
      }),
    )
    expect(components?.schemas).toStrictEqual({
      Dog: pet,
      Shared: { oneOf: [{ $ref: `#/components/schemas/${NAME}` }, dog] },
      Inline: { oneOf: [pet, dog] },
      Component: { oneOf: [dog], discriminator },
      [NAME]: pet,
    })
  })

  it('writes a member that leads back to the discriminator once', () => {
    const { components } = hoist(
      makeDocument(withFriend('#/components/schemas/Dogs/items'), {
        Dogs: { type: 'array', items: { oneOf: [{ $ref: BODY }], discriminator } },
      }),
    )
    const items = 'ComponentsSchemasDogsItems'
    const written = { oneOf: [withFriend(`#/components/schemas/${items}`)], discriminator }
    expect(components?.schemas).toStrictEqual({
      Dogs: { type: 'array', items: written },
      [items]: written,
    })
  })

  it('keeps the schema of a parameter, and writes it where it is used again', () => {
    const ref = { $ref: '#/paths/~1a/parameters/0/schema' }
    const { paths, components } = hoist({
      paths: {
        '/a': { parameters: [{ name: 'a', in: 'query', schema: { type: 'array', items: pet } }] },
        '/b': { parameters: [{ name: 'a', in: 'query', schema: ref }] },
      },
    })
    expect(paths?.['/b']).toStrictEqual(paths?.['/a'])
    expect(components).toBeUndefined()
  })
})
