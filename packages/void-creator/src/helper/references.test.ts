import type { Schema } from 'oas-truth'
import { describe, expect, it } from 'vite-plus/test'

import { inlineReferences } from './references.js'

const schemas: { readonly [k: string]: Schema } = {
  Count: { type: 'integer', minimum: 1 },
  Alias: { $ref: '#/components/schemas/Count' },
  Size: { type: 'integer', enum: [1, 2] },
  Either: { oneOf: [{ type: 'integer' }, { type: 'string' }] },
  Odd: { type: 'integer', not: { multipleOf: 2 } },
  Even: { type: 'integer', if: { maximum: 4 }, else: { multipleOf: 2 } },
  If: { type: 'integer', if: { maximum: 4 } },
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
      'a oneOf',
      { $ref: '#/components/schemas/Either', description: 'An id' },
      { oneOf: [{ type: 'integer' }, { type: 'string' }], description: 'An id' },
    ],
    [
      'an enum, by the values a bound beside it takes',
      { $ref: '#/components/schemas/Size', maximum: 1 },
      { type: 'integer', enum: [1], maximum: 1 },
    ],
    [
      'an enum, by the values another has',
      { $ref: '#/components/schemas/Size', enum: [2, 3] },
      { type: 'integer', enum: [2] },
    ],
    [
      'a not beside it',
      { ...count, not: { const: 5 } },
      { type: 'integer', minimum: 1, not: { const: 5 } },
    ],
    [
      'a not beside a not, as neither',
      { $ref: '#/components/schemas/Odd', not: { const: 5 } },
      { type: 'integer', not: { anyOf: [{ multipleOf: 2 }, { const: 5 }] } },
    ],
    [
      'a oneOf with a not',
      { allOf: [{ $ref: '#/components/schemas/Either' }, { not: { enum: ['me'] } }] },
      { oneOf: [{ type: 'integer' }, { type: 'string' }], not: { enum: ['me'] } },
    ],
    [
      'an if beside it',
      { allOf: [count, { if: { maximum: 4 }, else: { multipleOf: 2 } }] },
      { type: 'integer', minimum: 1, if: { maximum: 4 }, else: { multipleOf: 2 } },
    ],
    [
      'an else beside the if it is of',
      { $ref: '#/components/schemas/If', if: { maximum: 4 }, else: { multipleOf: 2 } },
      { type: 'integer', if: { maximum: 4 }, else: { multipleOf: 2 } },
    ],
    [
      'an integer in an allOf with a number',
      { allOf: [{ type: 'number', maximum: 5 }, count] },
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
    ['two enums with no value in common', { $ref: '#/components/schemas/Size', enum: [3] }],
    ['a oneOf with a keyword beside it', { $ref: '#/components/schemas/Either', maxLength: 5 }],
    [
      'a oneOf with another schema',
      { allOf: [{ $ref: '#/components/schemas/Either' }, { type: 'string', pattern: '^a' }] },
    ],
    [
      'a oneOf with a not and another keyword',
      { $ref: '#/components/schemas/Either', not: { const: 5 }, maximum: 9 },
    ],
    ['an if beside an if', { $ref: '#/components/schemas/Even', if: { maximum: 3 } }],
    ['an else beside an if not its own', { $ref: '#/components/schemas/If', else: { maximum: 9 } }],
    [
      'a then beside an if not its own',
      JSON.parse('{ "$ref": "#/components/schemas/If", "then": { "maximum": 9 } }'),
    ],
    [
      'the members of a discriminator',
      { oneOf: [{ $ref: '#/components/schemas/Range' }], discriminator: { propertyName: 'kind' } },
    ],
    ['a schema without a $ref', { type: 'integer', allOf: [{ minimum: 1 }] }],
  ])('leaves %s', (_, schema) => {
    expect(inline(schema)).toStrictEqual(schema)
  })
})
