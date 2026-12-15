import * as z from 'zod'

export const NewPetSchema = z.object({ name: z.string().min(1), tag: z.string().exactOptional() })

export type NewPet = z.infer<typeof NewPetSchema>
