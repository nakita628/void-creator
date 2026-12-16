import { defineConfig } from 'void-creator/config'

import auth from './auth.ts'

export default defineConfig({
  db: {
    input: 'prisma/schema.prisma',
    relation: true,
    auth: { options: auth },
    er: { output: ['docs/er.md', 'docs/er.svg'] },
    docs: { output: 'docs/schema', client: 'drizzle' },
  },
})
