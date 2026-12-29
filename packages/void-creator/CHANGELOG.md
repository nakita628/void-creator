# void-creator

## 0.4.2

### Patch Changes

- 32c90fb: Write an untouched `501 Not Implemented` handler again when the validators of its route change. One whose route lost its last parameter or its body still took `{ query }`, which did not type-check and threw when it was called. A file an earlier version left so is repaired by the next run.

## 0.4.1

### Patch Changes

- 09d0ef5: Keep every import of a module that a handler uses when a route file is written again. When a new validator needed `import * as z from 'zod'`, a handler that read the library through a namespace of another name (`import * as local from 'zod'`) lost its import, and one that imported `{ z }` or a default `z` got a second declaration of `z`. An import that is only spread (`{ ...local }`) was dropped too.

  A handler that gives the name of a generated import to something else of that module (`import { coerce as z } from 'zod'`) has both imports, which do not load together: rename yours. For a component (`import { OldPetSchema as PetSchema }`), the validator was checking against yours.

## 0.4.0

### Minor Changes

- ebbe52e: Read an external file wherever a document split over files uses it. Where one was used again, a parameter or a request body lost its validator, a path item had no route file, and a schema was a constant nothing declares, so the route or the components did not load. A schema that is used again is a component now, named after its place (`PathsPetsPostRequestBodyContentApplicationJsonSchema`), and so is a part of a component that a `$ref` names, which was `z.unknown()`. A route may answer 400 where it checked nothing.

  The run stops before writing anything when a path, a parameter, a request body, a media type of these or a schema is a `$ref` that leads back to itself.

## 0.3.1

### Patch Changes

- fbd0007: Stop before writing anything when two outputs of the config are one file: the hooks of two libraries, hooks and the components or the `db` schema, or two kinds of `components`. Each is written whole, so the file held only the one written last, and the run reported success. The error names the options and the file.

  With `split: true`, a component named `Index` was written over by the `index.ts` that exports the others. It is in `index2.ts` now. And schemas split into a directory written as `./src/schemas` or `src/schemas/` import each other by file, as in `src/schemas`. They imported each other from the `index.ts`, and one that is only a `$ref` to another was `undefined` when it was read.

## 0.3.0

### Minor Changes

- 38b3a09: Stop before writing anything when a request body has a form (`multipart/form-data` or `application/x-www-form-urlencoded`) beside JSON of another schema. Void checks both against one schema, and the route took the one of the JSON: a valid form was refused, or lost its fields. The error names the operation and the media types. Give them one schema, or a path each. A body with only a form still has no `body` validator.

  A media type is read through its `$ref` wherever that leads, so JSON that shares a file of its own with another media type no longer loses its validator, and one left empty in YAML no longer fails the run.

## 0.2.7

### Patch Changes

- baae007: Stop before writing anything when an infinite hook of a paginated operation has the name of a hook of another operation. A paginated `GET /foo` beside a `GET /foo-infinite` wrote a module that exported `getGetFooInfiniteQueryKey` twice. The error names the export and both operations.

## 0.2.6

### Patch Changes

- 8464e8c: Read the lists of `dependentRequired` in any order when the JSON media types of a request body are compared. Two schemas that required the same properties in another order were reported as different, and nothing was written.

## 0.2.5

### Patch Changes

- 9f64216: Read a query or path parameter whose schema is a `$ref` to an integer, a number or a boolean. The route checked the text of the request against the component, which is declared for a JSON value, so every request got a 400. The schema the `$ref` names is now written in its place, with the keywords beside it and the members of an `allOf` where these are one schema, and the component stays as it is.

## 0.2.4

### Patch Changes

- afedeef: Stop before writing anything when the JSON media types of a request body have different schemas. Void checks a JSON body against one schema, whatever its Content-Type, and the route took the one of the first media type: a request of the other was checked against the wrong schema, and lost the fields that schema does not have. The error names the operation and the media types.

## 0.2.3

### Patch Changes

- d9cba4c: Rewrite the validators of a route that has a type check around it. After `defineHandler.withValidator({...})(...) satisfies Handler` (or `as`, or parentheses), the validators stayed what they were when the document changed. They are now written from the document, and the type stays, a type annotation of the export (`export const GET: Handler = ...`) and the type arguments of the call included. Such a route is now also removed when its path loses the operation, as any other `defineHandler` is.

## 0.2.2

### Patch Changes

- bc2bb63: Stop before writing anything when the components, the hooks or the `db` schema would be written to a file of a route. With `-o src`, a `/components` path has the file of the default `src/components/index.ts`: each run replaced the handler written there with the components and a stub. The error names the file and the path. The routes are also checked before the `db` schema is written, so a run that stops there leaves every file as it was.

## 0.2.1

### Patch Changes

- 6a1227e: Write the code extensions of a schema into the generated schemas: `x-transform`, `x-pipe` and `x-check` for valibot, `x-refine`, `x-transform`, `x-pipe`, `x-codec` and `x-preprocess` for zod, and `x-narrow`, `x-morph` and `x-pipe` for arktype. oas-truth below 0.19 read none of them, so they were left out. void-creator now depends on `oas-truth` `^0.19.0`.

## 0.2.0

### Minor Changes

- 3ffa5c2: Add a `db` block to the config, which writes Void's `db/schema.ts` from a Prisma schema with hekireki. `db.auth` leaves out the Better Auth tables Void owns and references them through `@auth-schema`; the tables come from `getAuthTables` of `better-auth/db`, for the options and plugins given in `db.auth.options`. The Prisma models of those tables are written into the Prisma schema with `generatePrismaSchema` of Better Auth's CLI, so the project's models relate to `User` without declaring it by hand. `db.er` and `db.docs` write the ER diagram and the docs of the Prisma schema with `erDiagram` and `schemaDocs` of hekireki 0.65.0. `input` is now optional: a config names an `input`, a `db` block, or both.
- fcf7b15: Write the hooks that call the routes, one module per library: `swr` and `tanstack-query` over `void/client/react`, `vue-query` over `void/client/vue`, `svelte-query` over `void/client/svelte`, and `solid-query` over `void/client/solid`. Each block of the config names the `.ts` file its hooks are written to. A `GET` is a query, with the infinite hooks too when the operation declares `x-pagination: true` and takes an input; every other method is a mutation. The types are the ones Void infers into `RouteMap`, so a hook follows its handler.

### Patch Changes

- 7250759: Rewrite the relative imports of a route file that moves between `routes/health.ts` and `routes/health/index.ts`, which it does when its path gains or loses a path below it. They were kept as written, so `'../src/status.js'` named another file from the new directory, or none. `import`, `export … from`, `import()` of a string and `import('…')` types are rewritten; packages and aliases are left as they are.
- ef6deed: Stop when two paths of the document are one route file, as `/pets` and `/pets/index` are both `routes/pets/index.ts`, and `/` and `/index` both `routes/index.ts`. They were written to that file one over the other, which could replace a handler. The error names both paths and the file, and nothing is written.
- 0097270: Leave a route file to its own path when a new path would take it as the file it moved from. With `/search` at `routes/search/index.ts`, adding `/search/index` beside `/search/index/status` read that file as an earlier `routes/search/index/index.ts`, moved its handlers into the new route, and removed it. The new path now gets a stub and `/search` keeps what was written.

## 0.1.0

### Minor Changes

- bc7d288: Generate Void routes and component schemas from an OpenAPI document, through the `void-creator` CLI or the Vite plugin.
