import { defineConfig } from 'void-creator/config'

export default defineConfig({
  db: {
    input: 'prisma/schema.prisma',
    relation: true,
  },
})
