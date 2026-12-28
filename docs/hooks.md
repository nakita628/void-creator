# Hooks

void-creator writes the hooks that call your routes, one module per library. A hook calls the
typed `fetch` of the client Void ships for its framework, so it is typed by the route itself:
what the handler validates is what the hook takes, and what the handler returns is its data.

| Block            | Library                  | Client it calls      |
| ---------------- | ------------------------ | -------------------- |
| `swr`            | `swr`                    | `void/client/react`  |
| `tanstack-query` | `@tanstack/react-query`  | `void/client/react`  |
| `vue-query`      | `@tanstack/vue-query`    | `void/client/vue`    |
| `svelte-query`   | `@tanstack/svelte-query` | `void/client/svelte` |
| `solid-query`    | `@tanstack/solid-query`  | `void/client/solid`  |

```ts
import { defineConfig } from 'void-creator/config'

export default defineConfig({
  input: 'openapi.yaml',
  basePath: '/api',
  'tanstack-query': { output: 'src/hooks/tanstack-query.ts' },
})
```

A block names the `.ts` file its hooks are written to. Install the library yourself; a config
may have several blocks.

## The types come from the routes

The generated module declares no type of the document, and none of its own for a route. It
indexes Void's `RouteMap`, which `void prepare` writes into `.void/routes.d.ts` from your route
files:

```ts
RouteMap['/api/pets/[petId]']['PUT']['input'] // params, query, body: the validators of the handler
RouteMap['/api/pets/[petId]']['PUT']['output'] // what the handler returns, as JSON
```

The one type it declares is `RequestOptions`, read off Void's `fetch` itself, because Void
names no type for its options. The paging of an infinite query is typed by the library's
`GetNextPageParamFunction`.

So the module type-checks once `.void/routes.d.ts` is there and your `tsconfig.json` extends
`./.void/tsconfig.json`; before that, `RouteMap` is empty and every route is an error. A handler that still returns the
generated `c.json({ message: 'Not Implemented' }, 501)` has the data type `never`, because Void
does not infer a `Response`: return the value itself (`return pet`) and the hook is typed by it.

## What an operation becomes

Hooks are named by the method and the path of the document, without `basePath`:
`GET /pets/{petId}` is `GetPetsPetId`. Two operations that would share a name stop the run.

A `GET` is a query, every other method a mutation. The input is one object with the keys the
route validates (`params`, `query`, `body`); an operation that validates nothing takes none.

| Library          | `GET /pets/{petId}`                                                                      | `POST /pets`                                                             |
| ---------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `swr`            | `getGetPetsPetIdKey`, `useGetPetsPetId`, `useImmutableGetPetsPetId`                      | `getPostPetsMutationKey`, `usePostPets`                                  |
| `tanstack-query` | `getGetPetsPetIdQueryKey`, `…QueryOptions`, `useGetPetsPetId`, `useSuspenseGetPetsPetId` | `getPostPetsMutationKey`, `getPostPetsMutationOptions`, `usePostPets`    |
| `vue-query`      | `getGetPetsPetIdQueryKey`, `…QueryOptions`, `useGetPetsPetId`                            | the same three                                                           |
| `svelte-query`   | `getGetPetsPetIdQueryKey`, `…QueryOptions`, `createGetPetsPetId`                         | `getPostPetsMutationKey`, `getPostPetsMutationOptions`, `createPostPets` |
| `solid-query`    | `getGetPetsPetIdQueryKey`, `…QueryOptions`, `createGetPetsPetId`                         | the same three                                                           |

```tsx
import { useGetPetsPetId, usePostPets } from './hooks/tanstack-query'

const pet = useGetPetsPetId({ params: { petId: 1 } }, { query: { staleTime: 60_000 } })
const create = usePostPets({ mutation: { onSuccess: (created) => console.log(created) } })
create.mutate({ body: { name: 'Hachi' } })
```

The second argument of a hook holds the options of the library (`query`, `mutation`, or `swr`)
and `options`, the request options of Void's `fetch` (`headers`, `baseURL`, `retry`, `timeout`).
The TanStack hooks take a `QueryClient` last.

Each framework reads the input its own way:

- **Vue** takes a ref or a getter (`useGetPetsPetId(() => ({ params: { petId: id.value } }))`),
  and the query follows it.
- **Svelte** and **Solid** take accessors for the input and for the options
  (`createGetPetsPetId(() => ({ params: { petId: id() } }))`).

A query key starts with the route (`['/api/pets/[petId]', args]`), so
`invalidateQueries({ queryKey: ['/api/pets'] })` reaches every query of that route.

## Infinite queries

An operation that declares `x-pagination: true` and takes an input also gets the infinite
hooks (`useInfiniteGetPets`, `useSuspenseInfiniteGetPets`, `createInfiniteGetPets`, and
`getGetPetsInfiniteQueryOptions`):

```yaml
paths:
  /pets:
    get:
      x-pagination: true
      parameters:
        - { name: cursor, in: query, schema: { type: string } }
```

```ts
const pets = useInfiniteGetPets(
  { query: {} },
  {
    initialPageParam: '',
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    getRequestArgs: (args, cursor) => ({ query: { ...args.query, cursor: String(cursor) } }),
  },
)
```

`getRequestArgs` makes the input of a page from the input of the hook. Vue Query takes
`initialPageParam` and `getNextPageParam` in `options.query`, and only `getRequestArgs` in the
second argument; SWR takes `getRequestArgs(args, index)` in `options.pagination`.

The keys and the options of the infinite hooks of `/pets` have the names of those of a
`GET /pets-infinite`. A document with both stops the run before anything is written, and the
error names the two operations.

## What is not written

- A body that is not JSON has no validator in the route, so the mutation takes no `body`. Call
  `fetch` from `void/client` for it.
- `void/client` has no hooks of its own to wrap: the hooks are those of the library you name.
