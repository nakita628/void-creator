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

A parameter whose schema is a `$ref` to an integer, a number or a boolean is read the same way:
the schema of the component is written in the route, and the component stays as strict as it is
for a JSON value. A `$ref` to a string is the component itself.

Keywords beside the `$ref`, and the other members of an `allOf`, are joined with the schema of the
component. Some do not join, such as a `oneOf`, `anyOf` or `not` with keywords beside it, or two
different `pattern`s. Such a parameter is checked by the component as it is declared, which
refuses the text of a number or a boolean. Write its schema in the parameter instead, each keyword
in the member of the `oneOf` or `anyOf` it is about: keywords beside those are not checked.

## Writing the handlers

The handler void-creator writes answers `501 Not Implemented`. Replace its body with your own,
and leave the validators as they are:

```ts
})(async (c, { params, body }) => {
  return c.json({ id: params.petId, ...body }, 200)
})
```

Run void-creator again after the document changes. The validators are rewritten from the
document, and the handlers you wrote are kept. So is a type you put on a route.
A handler that is still the generated one is written again too, for the input it takes. In one you
wrote, that input is yours to update: when a route loses its last validator, a `{ query }` it
still takes is a type error, and a run-time one.

Prefer `defineHandler(...) satisfies Handler`: with `export const GET: Handler = ...`, Void reads
the input and the output of the route from `Handler`, and the hooks lose the ones of the
validators and the handler.

When a path loses an operation, its `defineHandler` is removed from the route file, with its
handler. The route file of a path the document no longer has is left where it is: remove it
yourself, or Void still serves it.

A route you export in another form (`export function GET`, `export const GET = list`) is all
yours: void-creator leaves it as it is, and its validators are yours to update.

A path that gains a path below it becomes the `index.ts` of its directory: `routes/health.ts`
moves to `routes/health/index.ts` when the document adds `/health/live`, and back when it is
removed. What you wrote moves with it, and its relative imports are rewritten to name the same
files from the new directory (`'../src/status.js'` becomes `'../../src/status.js'`). That covers
`import`, `export … from`, `import()` of a string and `import('…')` types; a path built any other
way (`new URL('./x', import.meta.url)`, `vi.mock('./x')`) is yours to update.

A file moves only from a name no other path has. `/search/index` with a path below it is
`routes/search/index/index.ts`, and `routes/search/index.ts` is the file of `/search`: it stays
where it is, and `/search/index` starts from a stub.

## Components

The components of the document (`components.schemas` and the other kinds) are written as
schemas of the validation library, `zod` unless `schema` says `valibot` or `arktype`. By default
they all go to `src/components/index.ts`; the [`components` option](config.md#components) writes
a kind to a file or a directory of its own, one file per component with `split: true`.

A route file imports the components it uses, relatively, or through `pathAlias` (`'@/'`) for
the ones under `src/`.

In a document split over files, a file used more than once is read as if the document had what it
says in each place. A schema used again is a component too, named after the place that has it in
the bundled document: the one two bodies share is `PathsPetsPostRequestBodyContentApplicationJsonSchema`,
from `POST /pets`. So is a part of a component that a `$ref` names
(`#/components/schemas/Pet/properties/owner`). For a name of your own, put the schema in
`components.schemas`. With Valibot, a property that is a component does not get the `default` of
that component, so a property that shares a file has the `default` in the first place alone.

## Forms

A body with only a form (`multipart/form-data` or `application/x-www-form-urlencoded`) has no
`body` validator. Read it in the handler:

```ts
export const POST = defineHandler(async (c) => {
  const form = await c.req.parseBody({ all: true })
  // A field sent once is its value, and one sent more than once an array of them.
  const photoUrls = [form.photoUrls ?? []].flat()
  return c.json({ name: form.name, photoUrls }, 201)
})
```

For a `body` validator, Void reads a form without `all`, which keeps the last value of a repeated
field: of `photoUrls=a&photoUrls=b`, the handler would get `b` alone.

A form beside a JSON body of the same schema is checked by the validator of the JSON. That one
does not read text as another type, so it answers 400 to a form that has a number or a boolean, or
that sends an array as a repeated field. When the JSON has no schema, the handler reads the form,
as it does a form alone. When the two schemas differ, void-creator stops, as below.

## What has no route file

Void reads one parameter per path segment. A path that puts two in one segment has no route
file, and void-creator stops and names it instead of writing a file Void would not route.

A path with other paths below it is the `index.ts` of its directory: `/pets` is
`routes/pets/index.ts` once the document has `/pets/{petId}`. A literal `/pets/index` would be
that same file, as `/index` is the file of `/`. void-creator stops before writing anything and
names both paths and the file they share.

A path, a parameter, a request body or a schema that is a `$ref` back to itself says nothing to
check, so void-creator stops before writing anything and names it.

The `body` of `withValidator` is one schema, and Void checks JSON and forms against it whatever the
Content-Type. A request body with two JSON media types (`application/json` and
`application/vnd.pet+json`), or with a form beside JSON, has to give them the same schema. When
they differ, void-creator stops before writing anything and names the operation and the media
types. Give them one schema, or a path each. Void reads a body of any other type as JSON, so a
route with a `body` validator answers 400 to XML.

The components, the hooks and the `db` schema are written whole on every run, so none can be a
file of a route.
With `output: 'src'`, a `/components` path has the file of the default `src/components/index.ts`:
void-creator stops before writing anything and names the file and the path. Give the components
another `output`, and if an earlier run wrote them to that file, remove them from it first: what
is in the file of a route is kept as yours.

[examples/petstore](https://github.com/nakita628/void-creator/tree/main/examples/petstore) is a
project generated this way.
