import { describe, expect, it } from 'vite-plus/test'

import { isSameSchema } from './schemas.js'

const pet = {
  type: 'object',
  required: ['id', 'name'],
  properties: { id: { type: 'integer' }, name: { type: 'string', enum: ['a', 'b'] } },
}
const document = {
  components: {
    schemas: {
      Pet: pet,
      Alias: { $ref: '#/components/schemas/Pet' },
      'a/b': pet,
      Node: { type: 'object', properties: { next: { $ref: '#/components/schemas/Node' } } },
      Twin: { type: 'object', properties: { next: { $ref: '#/components/schemas/Twin' } } },
      Other: {
        type: 'object',
        properties: { next: { $ref: '#/components/schemas/Other' }, id: { type: 'integer' } },
      },
      Loop: { $ref: '#/components/schemas/Loop' },
    },
  },
}
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` })

describe('isSameSchema', () => {
  it.each([
    ['a reference', ref('Pet'), pet],
    ['an alias, described', { ...ref('Alias'), description: 'A pet' }, pet],
    ['an escaped name', ref('a~1b'), pet],
    ['a nested reference', { type: 'array', items: ref('Pet') }, { type: 'array', items: pet }],
    ['the order of required', { ...pet, required: ['name', 'id'] }, pet],
    [
      'the order of an enum',
      { ...pet, properties: { ...pet.properties, name: { type: 'string', enum: ['b', 'a'] } } },
      pet,
    ],
    [
      'the order of a list of dependentRequired',
      { ...pet, dependentRequired: { id: ['name', 'tag'], name: ['id'] } },
      { ...pet, dependentRequired: { name: ['id'], id: ['tag', 'name'] } },
    ],
    ['what describes a schema', { ...pet, readOnly: true, xml: { name: 'pet' } }, pet],
    ['an allOf of one', { allOf: [ref('Alias')], title: 'Pet' }, pet],
    ['a schema that holds itself', ref('Node'), ref('Twin')],
    ['a reference to itself', ref('Loop'), ref('Loop')],
  ])('is true but for %s', (_, a, b) => {
    expect(isSameSchema(a, b, document)).toBe(true)
    expect(isSameSchema(b, a, document)).toBe(true)
  })

  it.each([
    ['a keyword', { ...pet, required: ['id'] }, pet],
    ['a keyword beside a reference', { ...ref('Pet'), required: ['id'] }, ref('Pet')],
    ['a keyword beside an allOf of one', { allOf: [ref('Pet')], minProperties: 3 }, pet],
    [
      'a name in a list of dependentRequired',
      { ...pet, dependentRequired: { id: ['name'] } },
      { ...pet, dependentRequired: { id: ['name', 'tag'] } },
    ],
    [
      'a property of dependentRequired',
      { ...pet, dependentRequired: { id: ['name'] } },
      { ...pet, dependentRequired: { id: ['name'], name: ['id'] } },
    ],
    [
      'a property named like an annotation',
      { ...pet, properties: { ...pet.properties, title: { type: 'string' } } },
      pet,
    ],
    ['the order of a tuple', { prefixItems: [pet, {}] }, { prefixItems: [{}, pet] }],
    ['a default', { type: 'array', default: [1, 2] }, { type: 'array', default: [2, 1] }],
    ['a schema that holds itself', ref('Node'), ref('Other')],
    ['no schema', undefined, pet],
    ['a reference to nothing', ref('Missing'), pet],
  ])('is false for another: %s', (_, a, b) => {
    expect(isSameSchema(a, b, document)).toBe(false)
    expect(isSameSchema(b, a, document)).toBe(false)
  })
})
