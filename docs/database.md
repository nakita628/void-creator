# Database

A `db` block writes Void's `db/schema.ts` from a Prisma schema. The Prisma schema is the one
place the tables are described; void-creator does not connect to a database, and Prisma Client
is not used.

```ts
import { defineConfig } from 'void-creator/config'

export default defineConfig({
  db: {
    input: 'prisma/schema.prisma',
    output: 'db/schema.ts', // the default
    relation: true,
  },
})
```

The code is written by [hekireki](https://github.com/nakita628/hekireki) (`voidSchema` of
`hekireki/void`, 0.63.0 or later), which the project installs: `npm install -D hekireki`.
void-creator looks it up in the project's `node_modules`, and says so when it is missing or too
old.

## From a model to a table

```prisma
datasource db {
  provider = "sqlite"
}

model Post {
  id        String   @id
  title     String
  published Boolean  @default(false)
  createdAt DateTime @default(now()) @map("created_at")

  @@map("post")
}
```

```ts
// db/schema.ts
import { integer, primaryKey, sqliteTable, text } from 'void/schema-d1'

export const post = sqliteTable(
  'post',
  {
    id: text('id').notNull(),
    title: text('title').notNull(),
    published: integer('published', { mode: 'boolean' }).notNull().default(false),
    createdAt: utcDateTime('created_at').notNull().$defaultFn(utcNow),
  },
  (table) => [primaryKey({ columns: [table.id] })],
)
```

`utcDateTime` and `utcNow` are helpers hekireki writes above the tables, for a `DateTime` that
is stored and read as UTC. The table is exported under its table name (`@@map`), and the columns under the field names,
mapped to the column names of `@map`. Indexes, unique constraints and foreign keys of the Prisma
schema are written with the table.

## Relations

`relation: true` also writes each table's `relations`, which Void's `db.query` reads `with`
from:

```ts
export const postRelations = relations(post, ({ one, many }) => ({
  author: one(userTable, { fields: [post.authorId], references: [userTable.id] }),
  comments: many(comment),
}))
```

`relations` is imported from `drizzle-orm`, so the project installs it beside Void:
`npm install drizzle-orm`.

## With auth, an ER diagram, docs

The same block takes three more options, each with a guide of its own:

- [`auth`](auth.md) leaves the Better Auth tables to Void and references them through
  `@auth-schema`;
- [`er` and `docs`](er-and-docs.md) write the ER diagram and the docs of the Prisma schema.

[examples/blog](https://github.com/nakita628/void-creator/tree/main/examples/blog) uses all of
them.
