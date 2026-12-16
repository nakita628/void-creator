# void-creator docs

void-creator writes the parts of a [Void](https://void.cloud/) project that follow from a
document you already have: the routes and the hooks that call them from an OpenAPI / TypeSpec
document, and the database
schema, its ER diagram and its docs from a Prisma schema.

| Guide                                 | What it covers                                                             |
| ------------------------------------- | -------------------------------------------------------------------------- |
| [Getting started](getting-started.md) | Install, the first run, and what is written where                          |
| [Command line](cli.md)                | `void-creator` with a document, with flags, and with a config file         |
| [Config reference](config.md)         | Every option of `void-creator.config.ts`                                   |
| [Routes](routes.md)                   | OpenAPI / TypeSpec to `defineHandler` route files and components           |
| [Hooks](hooks.md)                     | SWR and TanStack Query hooks over Void's typed `fetch`                     |
| [Database](database.md)               | Prisma schema to Void's `db/schema.ts`                                     |
| [Auth](auth.md)                       | Better Auth tables: what is left out, what is written into Prisma, plugins |
| [ER diagram and docs](er-and-docs.md) | Mermaid, DBML, SVG, PNG and the schema's docs                              |
| [Vite plugin](vite-plugin.md)         | Regenerating while the dev server runs                                     |

Two example projects are in the repository:
[examples/petstore](https://github.com/nakita628/void-creator/tree/main/examples/petstore)
(routes and hooks from OpenAPI) and
[examples/blog](https://github.com/nakita628/void-creator/tree/main/examples/blog)
(database, auth, ER diagram and docs from Prisma).
