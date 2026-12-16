# void-creator

Generates [Void](https://void.cloud/) routes from an OpenAPI / TypeSpec document, and Void's
database schema from a Prisma schema.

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

The code extensions of a schema are written into the generated schema as they are, so only take
them from a document you trust. They are `x-refine`, `x-transform`, `x-pipe`, `x-codec` and
`x-preprocess` for zod, `x-check`, `x-transform` and `x-pipe` for valibot, and `x-narrow`,
`x-morph` and `x-pipe` for arktype.

## Hooks

A block per library writes the hooks that call the routes, over the typed `fetch` of the client
Void ships for its framework. The types are the routes' own (`RouteMap`), so a hook follows its
handler.

```ts
export default defineConfig({
  input: 'openapi.yaml',
  basePath: '/api',
  swr: { output: 'src/hooks/swr.ts' }, // void/client/react
  'tanstack-query': { output: 'src/hooks/tanstack-query.ts' }, // void/client/react
  'vue-query': { output: 'src/hooks/vue-query.ts' }, // void/client/vue
  'svelte-query': { output: 'src/hooks/svelte-query.ts' }, // void/client/svelte
  'solid-query': { output: 'src/hooks/solid-query.ts' }, // void/client/solid
})
```

```tsx
const pet = useGetPetsPetId({ params: { petId: 1 } })
const create = usePostPets()
create.mutate({ body: { name: 'Hachi' } })
```

See [Hooks](https://github.com/nakita628/void-creator/blob/main/docs/hooks.md).

## Database

A `db` block writes Void's `db/schema.ts` from a Prisma schema, with
[hekireki](https://github.com/nakita628/hekireki) (`npm install -D hekireki`). A config names an
`input`, a `db` block, or both.

```ts
import auth from './auth.ts'

export default defineConfig({
  input: 'openapi.yaml',
  db: {
    input: 'prisma/schema.prisma',
    output: 'db/schema.ts', // the default
    relation: true, // each table's `relations`, for `db.query`
    auth: { options: auth }, // leave the Better Auth tables to Void's `@auth-schema`
    er: { output: ['docs/er.md', 'docs/er.dbml', 'docs/er.svg'] },
    docs: { output: 'docs/schema' },
  },
})
```

- **`auth`** writes the Better Auth models (`User`, `Session`, ...) into the Prisma schema, leaves
  their tables out of `db/schema.ts`, and points a foreign key to one at the table Void exports
  (`userTable` of `@auth-schema`). The tables come from the functions Better Auth exports, for the
  options and plugins of your `auth.ts`. See [Auth](https://github.com/nakita628/void-creator/blob/main/docs/auth.md).
- **`er`** and **`docs`** write the ER diagram (Mermaid, DBML, SVG, PNG) and the docs of the same
  Prisma schema, the auth tables among them. See [ER diagram and docs](https://github.com/nakita628/void-creator/blob/main/docs/er-and-docs.md).

## Docs

| Guide                                                                                          | What it covers                                                 |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| [Getting started](https://github.com/nakita628/void-creator/blob/main/docs/getting-started.md) | Install, the first run, and what is written where              |
| [Command line](https://github.com/nakita628/void-creator/blob/main/docs/cli.md)                | `void-creator` with a document, with flags, with a config file |
| [Config reference](https://github.com/nakita628/void-creator/blob/main/docs/config.md)         | Every option of `void-creator.config.ts`                       |
| [Routes](https://github.com/nakita628/void-creator/blob/main/docs/routes.md)                   | OpenAPI / TypeSpec to `defineHandler` route files              |
| [Hooks](https://github.com/nakita628/void-creator/blob/main/docs/hooks.md)                     | SWR and TanStack Query hooks over Void's typed `fetch`         |
| [Database](https://github.com/nakita628/void-creator/blob/main/docs/database.md)               | Prisma schema to Void's `db/schema.ts`                         |
| [Auth](https://github.com/nakita628/void-creator/blob/main/docs/auth.md)                       | Better Auth tables, Prisma models and plugins                  |
| [ER diagram and docs](https://github.com/nakita628/void-creator/blob/main/docs/er-and-docs.md) | Mermaid, DBML, SVG, PNG and the schema's docs                  |
| [Vite plugin](https://github.com/nakita628/void-creator/blob/main/docs/vite-plugin.md)         | Regenerating while the dev server runs                         |

## Vite plugin

```ts
import { voidCreatorVite } from 'void-creator/vite-plugin'

export default defineConfig({
  plugins: [voidCreatorVite(), voidPlugin()],
})
```

## License

Distributed under the MIT License. See [LICENSE](https://github.com/nakita628/void-creator?tab=MIT-1-ov-file) for more information.
