# void-creator

Generates [Void](https://void.cloud/) routes from an OpenAPI / TypeSpec document.

```bash
npm install -D void-creator
npx void-creator openapi.yaml --base-path /api --path-alias @/
```

## defineHandler

Every operation is a `defineHandler` from `void`, exported under its method from the route file
of its path (`/pets/{petId}` is `routes/pets/[petId].ts`). The path and query parameters and the
JSON body the document declares become the `params`, `query` and `body` of `withValidator`;
Void answers 400 before the handler runs when one of them does not match.

```ts
// routes/api/pets/index.ts
import { defineHandler } from 'void'

import { NewPetSchema } from '@/components'

export const POST = defineHandler.withValidator({ body: NewPetSchema })(async (c, { body }) => {
  return c.json({ id: 1, ...body }, 200)
})
```

void-creator writes the validators and a handler that answers `501 Not Implemented`; the handler
above is written by hand. Run void-creator again after the document changes: the validators are
rewritten, and the handlers you wrote are kept.

## Config

`npx void-creator` runs `./void-creator.config.ts`.

```ts
import { defineConfig } from 'void-creator/config'

export default defineConfig({
  input: 'openapi.yaml', // .yaml, .yml, .json, .tsp, or an http(s) URL
  schema: 'zod', // 'zod' | 'valibot' | 'arktype'
  output: 'routes',
  basePath: '/api',
  pathAlias: '@/', // stands for src/ (tsconfig paths); relative imports without it
  // Default: every component in src/components/index.ts.
  components: {
    schemas: { output: 'src/components/schemas', split: true, exportTypes: true },
    responses: { output: 'src/components/responses.ts' },
  },
})
```

## Vite plugin

```ts
import { voidCreatorVite } from 'void-creator/vite-plugin'

export default defineConfig({
  plugins: [voidCreatorVite(), voidPlugin()],
})
```

## License

Distributed under the MIT License. See [LICENSE](https://github.com/nakita628/void-creator?tab=MIT-1-ov-file) for more information.
