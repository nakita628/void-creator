import type { Schema } from 'oas-truth'
import { describe, expect, it } from 'vite-plus/test'

import { inlineReferences } from './references.js'

const schemas: { readonly [k: string]: Schema } = {
  Count: { type: 'integer', minimum: 1 },
  Alias: { $ref: '#/components/schemas/Count' },
  Size: { type: 'integer', enum: [1, 2] },
  Name: { type: 'string', minLength: 1 },
  Range: { type: 'object', properties: { from: { $ref: '#/components/schemas/Count' } } },
  Node: {
    type: 'object',
    properties: {
      depth: { type: 'integer' },
      next: { $ref: '#/components/schemas/Node' },
    },
  },
  Loop: { $ref: '#/components/schemas/Loop' },
}
const count: Schema = { $ref: '#/components/schemas/Count' }

function inline(schema: Schema) {
  return inlineReferences(schema, schemas, (component) => component.type === 'string')
}

describe('inlineReferences', () => {
  it.each<readonly [string, Schema, Schema]>([
    ['a $ref', count, { type: 'integer', minimum: 1 }],
    [
      'a $ref to a $ref',
      { $ref: '#/components/schemas/Alias', description: 'How many' },
      { type: 'integer', minimum: 1, description: 'How many' },
    ],
    [
      'a keyword beside it',
      { ...count, minimum: 0, maximum: 5 },
      { type: 'integer', minimum: 1, maximum: 5 },
    ],
    [
      'an allOf around it',
      { allOf: [count, { type: 'integer', maximum: 9 }], maximum: 5 },
      { type: 'integer', minimum: 1, maximum: 5 },
    ],
    [
      'the items of an array',
      { type: 'array', items: count },
      { type: 'array', items: { type: 'integer', minimum: 1 } },
    ],
    [
      'the property of a component',
      { $ref: '#/components/schemas/Range' },
      { type: 'object', properties: { from: { type: 'integer', minimum: 1 } } },
    ],
    [
      'a component once, where it holds itself',
      { $ref: '#/components/schemas/Node' },
      {
        type: 'object',
        properties: { depth: { type: 'integer' }, next: { $ref: '#/components/schemas/Node' } },
      },
    ],
  ])('writes %s as the schema it names', (_, schema, expected) => {
    expect(inline(schema)).toStrictEqual(expected)
  })

  it.each<readonly [string, Schema]>([
    ['a component that is kept', { $ref: '#/components/schemas/Name' }],
    ['a component that is not there', { $ref: '#/components/schemas/Missing' }],
    ['a component that is itself', { $ref: '#/components/schemas/Loop' }],
    ['two enums, which are not one', { $ref: '#/components/schemas/Size', enum: [2, 3] }],
    [
      'the members of a discriminator',
      { oneOf: [{ $ref: '#/components/schemas/Range' }], discriminator: { propertyName: 'kind' } },
    ],
    ['a schema without a $ref', { type: 'integer', allOf: [{ minimum: 1 }] }],
  ])('leaves %s', (_, schema) => {
    expect(inline(schema)).toStrictEqual(schema)
  })
})
