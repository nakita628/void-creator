import { defineConfig } from 'void-creator/config'

export default defineConfig({
  input: 'openapi.yaml',
  schema: 'zod',
  basePath: '/api',
  components: {
    schemas: { output: 'src/components/schemas', split: true, exportTypes: true },
  },
})
