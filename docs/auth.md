# Auth

Void owns the Better Auth tables. It generates them into `.void/better-auth-schema.ts` from
`auth.ts`, exports them as `@auth-schema`, creates them in the database, and they are not to be
declared again in `db/schema.ts`. Your own tables may reference them.

`db.auth` does that for a schema that comes from Prisma:

```ts
export default defineConfig({
  db: { input: 'prisma/schema.prisma', auth: true },
})
```

## What it does

1. **Writes the Better Auth models into the Prisma schema.** `User`, `Session`, `Account`,
   `Verification` and the models of each plugin, so your own models can relate to them.
2. **Leaves their tables out of `db/schema.ts`.** A model whose table is an auth table is not
   declared.
3. **Points references at Void's tables.** A foreign key or a relation to one names the table
   `@auth-schema` exports.

```prisma
// prisma/schema.prisma: you write Post, void-creator writes User and the rest
model Post {
  id       String @id
  authorId String @map("author_id")
  author   User   @relation(fields: [authorId], references: [id], onDelete: Cascade)

  @@map("post")
}
```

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

## Where the tables come from

Both steps ask Better Auth, with the functions it exports, so nothing about its tables is
written down in void-creator:

| Step                         | Function                                                                                                              |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Which tables are auth tables | `getAuthTables` of `better-auth/db`, which Void itself generates its auth schema with                                 |
| The Prisma models            | `generatePrismaSchema` of Better Auth's CLI (`auth/api`), which is what `auth generate` writes for the Prisma adapter |

void-creator depends on both packages; there is nothing to install, and `void prepare` does not
have to run first.

A model is matched to an auth table by its table name (`@@map("user")`). The name it is
exported under is Void's: Better Auth's key and `Table` (`userTable`, `organizationTable`),
whatever the table is renamed to.

## The Prisma models

A model that is already in the schema keeps its fields and gets the ones it lacks, so a `User`
you wrote with `posts Post[]` keeps that field. A schema that already has every model is not
written again, and a schema that is not there is started, for SQLite (Void's D1).

`auth: { models: false }` leaves the Prisma schema as it is. The models mapped to the auth
tables are then yours to write, as far as your own models reference them.

## Plugins and other options

`auth: true` is Better Auth's own tables: `user`, `session`, `account` and `verification`.
Anything that changes the tables goes into `options`, which is a `BetterAuthOptions`:

```ts
import { organization } from 'better-auth/plugins'

auth: {
  options: {
    user: { modelName: 'users' },
    plugins: [organization()],
  },
}
```

| Option of Better Auth               | Effect                                                 |
| ----------------------------------- | ------------------------------------------------------ |
| `plugins`                           | Their tables are added (`organization`, `member`, ...) |
| `modelName` (`user.modelName`, ...) | The table is matched under its new name                |
| `user.additionalFields`, ...        | The fields are added to the Prisma model               |
| `advanced.database.generateId`      | `'serial'` makes the ids `Int`, `'uuid'` a UUID        |
| `rateLimit.storage: 'database'`     | The `rateLimit` table is added                         |
| `secondaryStorage`                  | `session` and `verification` are no longer tables      |

Every plugin is covered, Better Auth's, another package's or your own: a plugin is an object
with a `schema`, and its tables are read from there.

## One place for the options

What matters is that `options` is what Void's `auth.ts` configures. Pass that file itself, and
a plugin is added in one place:

```ts
// void-creator.config.ts
import { defineConfig } from 'void-creator/config'

import auth from './auth.ts'

export default defineConfig({
  db: { input: 'prisma/schema.prisma', auth: { options: auth } },
})
```

This takes an `auth.ts` that exports an object, `defineAuth({ ... })`. One that exports a
function, `defineAuth(({ defaults }) => ...)`, is not read: give `options` the object it
returns.

## Tables by hand, another module

```ts
auth: {
  module: '@auth-schema', // the default
  tables: { audit_log: 'auditTable' }, // SQL table name: the name it is exported under
}
```

`tables` adds tables to the ones of `options`, for a table another module declares that Better
Auth does not know. `module` is what `db/schema.ts` imports all of them from.

## Things to know

- **`@auth-schema` exists after Void has generated it.** `db/schema.ts` imports it, so
  `void prepare` or the dev server has to run once before the project type-checks on a fresh
  clone. void-creator itself does not need it.
- **The other side of a relation is not written.** `relation: true` writes `postRelations` with
  `author: one(userTable, ...)`; there is no `userRelations` with `posts`, as the table is not
  declared here.
- **Integer ids.** With `generateId: 'serial'` the auth models get `Int` ids. The foreign keys
  of your own models are yours to change to `Int`.
