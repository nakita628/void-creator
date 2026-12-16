import { defineConfig } from 'void-creator/config'

export default defineConfig({
  input: 'openapi.yaml',
  schema: 'zod',
  basePath: '/api',
  components: {
    schemas: { output: 'src/components/schemas', split: true, exportTypes: true },
  },
  swr: { output: 'src/hooks/swr.ts' },
  'tanstack-query': { output: 'src/hooks/tanstack-query.ts' },
  'vue-query': { output: 'src/hooks/vue-query.ts' },
  'svelte-query': { output: 'src/hooks/svelte-query.ts' },
  'solid-query': { output: 'src/hooks/solid-query.ts' },
})
