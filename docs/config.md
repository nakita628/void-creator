# Config reference

`void-creator.config.ts`, in the directory void-creator runs in:

```ts
import { defineConfig } from 'void-creator/config'

export default defineConfig({
  input: 'openapi.yaml',
  db: { input: 'prisma/schema.prisma' },
})
```

A config names an `input`, a `db` block, or both. An option that is not listed here is an
error, named by its path (`Invalid config: db.auth.tables.user: must be an exported name`).

The components, the hooks and the `db` schema are written whole on every run, so each needs a
file of its own. When two of them are one file, void-creator stops before writing anything and
names the options and the file.

## Routes

| Option       | Type                              | Default                                 | Meaning                                                                        |
| ------------ | --------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------ |
| `input`      | `string`                          | none                                    | The document: `.yaml`, `.yml`, `.json`, `.tsp`, or an http(s) URL              |
| `schema`     | `'zod' \| 'valibot' \| 'arktype'` | `'zod'`                                 | The validation library of the generated schemas                                |
| `output`     | `string`                          | `'routes'`                              | Void's routes directory (`'src/routes'` for a project with `sourceDir: 'src'`) |
| `basePath`   | `string`, starting with `/`       | none                                    | A prefix for every route: `'/api'` writes `/pets` to `routes/api/pets.ts`      |
| `pathAlias`  | `string`                          | relative imports                        | The import prefix that stands for `src/` (`'@/'` with tsconfig `paths`)        |
| `components` | object, below                     | `src/components/index.ts`               | Where the components of the document are written                               |
| `format`     | oxfmt `FormatConfig`              | width 100, single quotes, no semicolons | oxfmt options for the generated code, over those defaults                      |

### `components`

Without a block of a kind, every kind shares one module: `components.output`, or
`src/components/index.ts`. With one, each kind that has a block is written where it says, and a
kind with no block is not written (the schemas still go to `src/components/index.ts` unless they
have a block of their own).

```ts
components: {
  schemas: { output: 'src/components/schemas', split: true, exportTypes: true },
  responses: { output: 'src/components/responses.ts' },
}
```

The kinds are `schemas`, `parameters`, `headers`, `securitySchemes`, `requestBodies`,
`responses`, `examples`, `links`, `callbacks`, `pathItems` and `mediaTypes`. Each takes:

| Option        | Type      | Meaning                                                                                 |
| ------------- | --------- | --------------------------------------------------------------------------------------- |
| `output`      | `string`  | A `.ts` file, or a directory, which stands for its `index.ts`                           |
| `split`       | `boolean` | `true` writes a file per component into the directory, and an `index.ts` exporting them |
| `exportTypes` | `boolean` | Also export the type of each component                                                  |

With `split: true`, no component of the kind can be named `Index`: its file would be the
`index.ts` that exports the others, which stops the run as well.

## Hooks

Each block writes the hooks of one library into one module; see [Hooks](hooks.md). They are
written from the `input` document, so a config with a hooks block names one.

| Option           | Library                  | Client it calls      |
| ---------------- | ------------------------ | -------------------- |
| `swr`            | `swr`                    | `void/client/react`  |
| `tanstack-query` | `@tanstack/react-query`  | `void/client/react`  |
| `vue-query`      | `@tanstack/vue-query`    | `void/client/vue`    |
| `svelte-query`   | `@tanstack/svelte-query` | `void/client/svelte` |
| `solid-query`    | `@tanstack/solid-query`  | `void/client/solid`  |

Each takes:

| Option   | Type                   | Meaning                           |
| -------- | ---------------------- | --------------------------------- |
| `output` | `string`, a `.ts` file | The file the hooks are written to |

```ts
swr: { output: 'src/hooks/swr.ts' },
'tanstack-query': { output: 'src/hooks/tanstack-query.ts' },
```

## `db`

| Option     | Type                       | Default          | Meaning                                                                 |
| ---------- | -------------------------- | ---------------- | ----------------------------------------------------------------------- |
| `input`    | `string`, a `.prisma` file | required         | The Prisma schema everything of the block is written from               |
| `output`   | `string`, a `.ts` file     | `'db/schema.ts'` | Void's schema file                                                      |
| `relation` | `boolean`                  | `false`          | Also write each table's `relations`, which `db.query` reads `with` from |
| `auth`     | `boolean` or object, below | off              | Leave the Better Auth tables to Void; see [Auth](auth.md)               |
| `er`       | object, below              | off              | Write the ER diagram; see [ER diagram and docs](er-and-docs.md)         |
| `docs`     | object, below              | off              | Write the schema's docs; see [ER diagram and docs](er-and-docs.md)      |

### `db.auth`

`true` stands for `{}`.

| Option    | Type                      | Default          | Meaning                                                                                        |
| --------- | ------------------------- | ---------------- | ---------------------------------------------------------------------------------------------- |
| `options` | `BetterAuthOptions`       | `{}`             | The Better Auth options that decide the tables: `plugins`, `modelName`, additional fields, ids |
| `models`  | `boolean`                 | `true`           | Write the Better Auth models into the Prisma schema                                            |
| `module`  | `string`                  | `'@auth-schema'` | What `db/schema.ts` imports the auth tables from                                               |
| `tables`  | `{ [table]: exportName }` | none             | Tables added by hand: SQL table name to the name it is exported under                          |

### `db.er`

| Option      | Type                       | Default    | Meaning                                                     |
| ----------- | -------------------------- | ---------- | ----------------------------------------------------------- |
| `output`    | `string` or `string[]`     | required   | The file, or one per format: `.md`, `.dbml`, `.svg`, `.png` |
| `theme`     | `'light' \| 'dark'`        | `'light'`  | The colours of a drawing (`.svg`, `.png`)                   |
| `wireStyle` | `'curved' \| 'orthogonal'` | `'curved'` | How the wires of a drawing run                              |

### `db.docs`

| Option      | Type                                | Default    | Meaning                                                            |
| ----------- | ----------------------------------- | ---------- | ------------------------------------------------------------------ |
| `output`    | `string`                            | required   | The directory `README.md`, `er.svg` and `tables/` are written into |
| `theme`     | `'light' \| 'dark'`                 | `'light'`  | The colours of the drawings                                        |
| `wireStyle` | `'curved' \| 'orthogonal'`          | `'curved'` | How the wires of the drawings run                                  |
| `client`    | `'prisma' \| 'drizzle' \| 'kysely'` | `'prisma'` | The library the query examples are written in                      |

## A full config

```ts
import { defineConfig } from 'void-creator/config'

import auth from './auth.ts'

export default defineConfig({
  input: 'openapi.yaml',
  schema: 'zod',
  output: 'routes',
  basePath: '/api',
  pathAlias: '@/',
  components: {
    schemas: { output: 'src/components/schemas', split: true, exportTypes: true },
  },
  db: {
    input: 'prisma/schema.prisma',
    output: 'db/schema.ts',
    relation: true,
    auth: { options: auth },
    er: { output: ['docs/er.md', 'docs/er.svg'], wireStyle: 'orthogonal' },
    docs: { output: 'docs/schema', client: 'drizzle' },
  },
})
```
