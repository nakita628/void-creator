# Command line

```
void-creator [input] [flags]
```

## With a document

Names an OpenAPI (`.yaml`, `.yml`, `.json`, or an http(s) URL) or TypeSpec (`.tsp`) document, and
writes its routes without a config file.

```bash
npx void-creator openapi.yaml --base-path /api --path-alias @/
```

| Flag             | Meaning                                                | Default                   |
| ---------------- | ------------------------------------------------------ | ------------------------- |
| `-o`, `--output` | Routes directory                                       | `routes`                  |
| `-s`, `--schema` | Schema library: `zod`, `valibot` or `arktype`          | `zod`                     |
| `--base-path`    | A prefix for every route, such as `/api`               | none                      |
| `--path-alias`   | The import prefix that stands for `src/`, such as `@/` | relative imports          |
| `--components`   | File or directory the components are written to        | `src/components/index.ts` |

The flags need a document: they stand for the same options of a config. The `db` block has no
flags, so the database features are run from a config file.

## With a config file

```bash
npx void-creator                       # ./void-creator.config.ts
npx void-creator --config other.config.ts
```

`-c`, `--config` names the config file to run. It cannot be combined with a document or the other
flags: a config file names its own input and outputs.

## Output

The files written are listed, then one line of summary:

```
  prisma/schema.prisma
  db/schema.ts
  docs/er.md
🌌 void-creator: prisma/schema.prisma → 3 files ✅
```

A config that is wrong is reported by the option that is wrong, for example
`Invalid config: db.input: must be a .prisma file`.
