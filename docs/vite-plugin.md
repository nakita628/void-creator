# Vite plugin

The plugin runs void-creator from Vite, so the generated files follow their sources while the
dev server runs.

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import { voidPlugin } from 'void'
import { voidCreatorVite } from 'void-creator/vite-plugin'

export default defineConfig({
  plugins: [voidCreatorVite(), voidPlugin()],
})
```

List it before `voidPlugin()`, so Void scans the routes that were just written.

## When it runs

- when the dev server or a build starts;
- whenever the OpenAPI / TypeSpec document changes (a document behind a URL is not watched);
- whenever the Prisma schema of the `db` block changes;
- whenever `void-creator.config.ts` changes.

One run happens at a time; a change that comes during a run waits for it. A failure is printed
and the server keeps running.

## Config

Without an argument the plugin runs `./void-creator.config.ts`. A config can also be passed
inline, with the same options:

```ts
voidCreatorVite({
  input: 'openapi.yaml',
  basePath: '/api',
  db: { input: 'prisma/schema.prisma', auth: true },
})
```

## With `auth`

void-creator writes the Better Auth models into the Prisma schema, which the plugin watches.
The run that follows finds every model there and writes nothing, so it settles after one more
run. A file the config imports, such as `auth.ts`, is not watched and is read once per process:
restart the dev server after changing the plugins there.
