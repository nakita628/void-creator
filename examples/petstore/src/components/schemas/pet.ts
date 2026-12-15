import * as z from 'zod'
import { NewPetSchema } from './newPet'

export const PetSchema = z.intersection(NewPetSchema, z.object({ id: z.int() }))

export type Pet = z.infer<typeof PetSchema>
