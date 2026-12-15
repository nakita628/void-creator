import { defineHandler } from 'void'
import * as z from 'zod'
import { NewPetSchema } from '../../../src/components/schemas'

export const GET = defineHandler.withValidator({
  params: z.object({
    petId: z.preprocess(
      (val) =>
        typeof val === 'string' && /^-?(?:0|[1-9]\d*)$/.test(val) ? globalThis.Number(val) : val,
      z.number().int(),
    ),
  }),
})(async (c, { params }) => {
  return c.json({ message: 'Not Implemented' }, 501)
})

export const PUT = defineHandler.withValidator({
  params: z.object({
    petId: z.preprocess(
      (val) =>
        typeof val === 'string' && /^-?(?:0|[1-9]\d*)$/.test(val) ? globalThis.Number(val) : val,
      z.number().int(),
    ),
  }),
  body: NewPetSchema,
})(async (c, { params, body }) => {
  return c.json({ message: 'Not Implemented' }, 501)
})

export const DELETE = defineHandler.withValidator({
  params: z.object({
    petId: z.preprocess(
      (val) =>
        typeof val === 'string' && /^-?(?:0|[1-9]\d*)$/.test(val) ? globalThis.Number(val) : val,
      z.number().int(),
    ),
  }),
})(async (c, { params }) => {
  return c.json({ message: 'Not Implemented' }, 501)
})
