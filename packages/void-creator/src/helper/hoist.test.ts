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

  // A member with no value of its own is told by the name of its component, which only a
  // component of the document has.
  it('keeps a discriminator whose mapping names the members, and no other', () => {
    const oneOf = [{ $ref: BODY }, { $ref: '#/components/schemas/Dog' }]
    const mapping = { cat: BODY, dog: '#/components/schemas/Dog' }
    const { components } = hoist(
      makeDocument(pet, {
        Dog: pet,
        Mapped: { oneOf, discriminator: { propertyName: 'kind', mapping } },
        Unmapped: { oneOf, discriminator: { propertyName: 'kind' } },
        Component: { oneOf: oneOf.slice(1), discriminator: { propertyName: 'kind' } },
      }),
    )
    const cat = `#/components/schemas/${NAME}`
    const members = [{ $ref: cat }, { $ref: '#/components/schemas/Dog' }]
    expect(components?.schemas).toStrictEqual({
      Dog: pet,
      Mapped: {
        oneOf: members,
        discriminator: { propertyName: 'kind', mapping: { ...mapping, cat } },
      },
      Unmapped: { oneOf: members },
      Component: { oneOf: members.slice(1), discriminator: { propertyName: 'kind' } },
      [NAME]: pet,
    })
  })
})
