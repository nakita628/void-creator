# Routes

void-creator writes a Void route file per path of an OpenAPI or TypeSpec document.

```bash
npx void-creator openapi.yaml --base-path /api
```

## What a route file is

Every operation is a `defineHandler` from `void`, exported under its method from the route file
of its path: `/pets/{petId}` is `routes/pets/[petId].ts`, and with `basePath: '/api'`,
`routes/api/pets/[petId].ts`.

The path and query parameters and the JSON body the document declares become the `params`,
`query` and `body` of `withValidator`. Void answers 400 before the handler runs when one of them
does not match.

```ts
// routes/api/pets/[petId].ts
import { defineHandler } from 'void'
import * as z from 'zod'

import { NewPetSchema } from '../../../src/components/schemas'

export const PUT = defineHandler.withValidator({
  params: z.object({
    // A path segment is a string, so an integer parameter is read as a number first.
    petId: z.preprocess(
      (val) =>
        typeof val === 'string' && /^-?(?:0|[1-9]\d*)$/.test(val) ? globalThis.Number(val) : val,
      z.number().int(),
    ),
  }),
  body: NewPetSchema,
})(async (c, { params, body }) => {
  return c.json({ message: 'Not Implemented' }, 501)
})
```

## Writing the handlers

The handler void-creator writes answers `501 Not Implemented`. Replace its body with your own,
and leave the validators as they are:

```ts
})(async (c, { params, body }) => {
  return c.json({ id: params.petId, ...body }, 200)
})
```

Run void-creator again after the document changes. The validators are rewritten from the
document, and the handlers you wrote are kept.

## Components

The components of the document (`components.schemas` and the other kinds) are written as
schemas of the validation library, `zod` unless `schema` says `valibot` or `arktype`. By default
they all go to `src/components/index.ts`; the [`components` option](config.md#components) writes
a kind to a file or a directory of its own, one file per component with `split: true`.

A route file imports the components it uses, relatively, or through `pathAlias` (`'@/'`) for
the ones under `src/`.

## What has no route file

Void reads one parameter per path segment. A path that puts two in one segment has no route
file, and void-creator stops and names it instead of writing a file Void would not route.

A path with other paths below it is the `index.ts` of its directory: `/pets` is
`routes/pets/index.ts` once the document has `/pets/{petId}`. A literal `/pets/index` would be
that same file, as `/index` is the file of `/`. void-creator stops before writing anything and
names both paths and the file they share.

[examples/petstore](https://github.com/nakita628/void-creator/tree/main/examples/petstore) is a
project generated this way.
