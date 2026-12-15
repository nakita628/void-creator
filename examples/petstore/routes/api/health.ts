import { defineHandler } from 'void'

export const GET = defineHandler(async (c) => {
  return c.json({ message: 'Not Implemented' }, 501)
})
