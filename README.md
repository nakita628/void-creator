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

## Database

A `db` block writes Void's `db/schema.ts` from a Prisma schema, with
[hekireki](https://github.com/nakita628/hekireki) 0.63.0 or later (`npm install -D hekireki`). A
config names an `input`, a `db` block, or both.

```ts
export default defineConfig({
  input: 'openapi.yaml',
  db: {
    input: 'prisma/schema.prisma',
    output: 'db/schema.ts', // the default
    relation: true, // each table's `relations`, for `db.query`
    auth: true,
  },
})
```

`relation: true` imports `relations` from `drizzle-orm`, so the project installs it beside Void
(`npm install drizzle-orm`). [examples/blog](https://github.com/nakita628/void-creator/tree/main/examples/blog)
is a project with a `db` block.

Void owns the Better Auth tables: it generates them into `.void/better-auth-schema.ts`, exports
them as `@auth-schema`, and they are not to be declared again in `db/schema.ts`. With
`auth: true`, void-creator leaves out every model whose table is one of them, and points a
foreign key to one at the table Void exports. The tables come from `getAuthTables` of
`better-auth/db`, the function Void generates its auth schema with, so `void prepare` does not
have to run first. void-creator depends on better-auth for it; there is nothing to install.

```ts
// db/schema.ts
import { userTable } from '@auth-schema'

export const post = sqliteTable(
  'post',
  { id: text('id').notNull(), authorId: text('author_id').notNull() },
  (table) => [
    primaryKey({ columns: [table.id] }),
    foreignKey({
      name: 'post_author_id_fkey',
      columns: [table.authorId],
      foreignColumns: [userTable.id],
    }).onDelete('cascade'),
  ],
)
```

`auth: true` is Better Auth's own tables: `user`, `session`, `account` and `verification`. An
object takes the Better Auth options of the auth config, as far as they decide the tables: the
`plugins`, which add theirs, and a `modelName` that renames one. `tables` adds tables by hand, as
the SQL table name and the name it is exported under.

```ts
import { organization } from 'better-auth/plugins'

auth: {
  options: {
    user: { modelName: 'users' },
    plugins: [organization()],
  },
  module: '@auth-schema', // the default
  tables: { audit_log: 'auditTable' },
}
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
