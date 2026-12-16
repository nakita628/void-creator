# Getting started

## Install

```bash
npm install -D void-creator
```

The database features read a Prisma schema with
[hekireki](https://github.com/nakita628/hekireki), which the project installs itself:

```bash
npm install -D hekireki
```

| Feature                                  | Needs                               |
| ---------------------------------------- | ----------------------------------- |
| Routes from OpenAPI / TypeSpec           | nothing else                        |
| `db/schema.ts` from Prisma (`db`)        | hekireki 0.63.0 or later            |
| `relation: true`                         | `drizzle-orm` installed beside Void |
| ER diagram and docs (`db.er`, `db.docs`) | hekireki 0.65.0 or later            |

## Routes, from a document

```bash
npx void-creator openapi.yaml --base-path /api
```

writes a route file per path under `routes/`, and the components of the document into
`src/components/index.ts`. See [Routes](routes.md).

## Everything, from a config file

`npx void-creator` without arguments runs `./void-creator.config.ts`:

```ts
import { defineConfig } from 'void-creator/config'

export default defineConfig({
  // Routes
  input: 'openapi.yaml',
  basePath: '/api',
  // Database
  db: {
    input: 'prisma/schema.prisma',
    relation: true,
    auth: true,
    er: { output: 'docs/er.md' },
    docs: { output: 'docs/schema' },
  },
})
```

A config names an `input`, a `db` block, or both. With the config above, one run writes:

| File                      | From                                               |
| ------------------------- | -------------------------------------------------- |
| `src/components/index.ts` | the components of `openapi.yaml`                   |
| `routes/api/**`           | the paths of `openapi.yaml`                        |
| `prisma/schema.prisma`    | itself, with the Better Auth models added (`auth`) |
| `db/schema.ts`            | the Prisma schema                                  |
| `docs/er.md`              | the Prisma schema (`er`)                           |
| `docs/schema/**`          | the Prisma schema (`docs`)                         |

Every option is in the [config reference](config.md).

## Running it again

void-creator is meant to be run again whenever the document or the Prisma schema changes, by
hand or with the [Vite plugin](vite-plugin.md):

- a route file keeps the handlers you wrote; its validators are rewritten;
- `db/schema.ts`, the ER diagram and the docs are generated files, written over;
- a file whose contents would not change is not written.
