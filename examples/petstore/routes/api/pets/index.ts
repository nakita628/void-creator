import { defineHandler } from 'void'
import * as z from 'zod'
import { NewPetSchema } from '../../../src/components/schemas'

export const GET = defineHandler.withValidator({
  query: z.object({
    limit: z
      .preprocess(
        (val) =>
          typeof val === 'string' && /^-?(?:0|[1-9]\d*)$/.test(val) ? globalThis.Number(val) : val,
        z.number().int().min(1).max(100),
      )
      .exactOptional(),
    tag: z.string().exactOptional(),
  }),
})(async (c, { query }) => {
  return c.json({ message: 'Not Implemented' }, 501)
})

export const POST = defineHandler.withValidator({ body: NewPetSchema })(async (c, { body }) => {
  return c.json({ message: 'Not Implemented' }, 501)
})
