# ER diagram and docs

`er` and `docs` of a `db` block write the ER diagram and the docs of the Prisma schema, with
`erDiagram` of `hekireki/er` and `schemaDocs` of `hekireki/docs` (hekireki 0.65.0 or later).
There is no `generator` block to add to the Prisma schema, and no `prisma generate` to run.

```ts
export default defineConfig({
  db: {
    input: 'prisma/schema.prisma',
    auth: true,
    er: { output: ['docs/er.md', 'docs/er.svg'] },
    docs: { output: 'docs/schema', client: 'drizzle' },
  },
})
```

With [`auth`](auth.md), the Better Auth models are in the Prisma schema by the time it is read,
so the auth tables are drawn and described beside your own.

## ER diagram

`output` is one file, or a list, one per format. The extension is the format:

| Extension | Format                            |
| --------- | --------------------------------- |
| `.md`     | A Mermaid `erDiagram` in Markdown |
| `.dbml`   | DBML                              |
| `.svg`    | A drawing, as text                |
| `.png`    | A drawing, as an image            |

```ts
er: {
  output: ['docs/er.md', 'docs/er.dbml', 'docs/er.svg', 'docs/er.png'],
  theme: 'dark', // 'light' (the default) | 'dark'
  wireStyle: 'orthogonal', // 'curved' (the default) | 'orthogonal'
}
```

`theme` and `wireStyle` are a drawing's. They are given to `.svg` and `.png` and not to `.md`
and `.dbml`, so one block can list all four.

````md
```mermaid
erDiagram
    user ||--o{ post : "(id) - (authorId)"
    post ||--o{ comment : "(id) - (postId)"
    user ||--o{ session : "(id) - (userId)"
    user {
        string id PK
        string email UK
        string name
    }
```
````

```
Table user {
  id String [pk]
  email String [unique, not null]
  name String [not null]
}

Ref post_author_id_fk: post.author_id > user.id [delete: cascade]
```

## Docs

`output` is a directory. Into it go:

| File                 | What it is                                                                              |
| -------------------- | --------------------------------------------------------------------------------------- |
| `README.md`          | Every model: fields, constraints, defaults, indexes, relations, `CREATE TABLE`, queries |
| `er.svg`             | The ER diagram the README opens with                                                    |
| `tables/<Model>.svg` | One diagram per model with a relation, of the model and the models it joins             |

```ts
docs: {
  output: 'docs/schema',
  theme: 'light',
  wireStyle: 'curved',
  client: 'drizzle', // the query examples: 'prisma' (the default) | 'drizzle' | 'kysely'
}
```

## Things to know

- **Unchanged files are left alone**, the PNG included, so a run that changes nothing writes
  nothing.
- **Files are not removed.** After a model is removed, its `tables/<Model>.svg` stays until you
  delete it.
- **The Drizzle query examples name hekireki's tables.** With `client: 'drizzle'` the queries
  are written over the tables `hekireki-drizzle` names (`user`), not over `userTable` of
  `@auth-schema`.
- **An older hekireki is named.** `er` or `docs` with a hekireki from before 0.65.0 stops with
  the version it needs; `db/schema.ts` alone works from 0.63.0.
