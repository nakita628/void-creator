---
'void-creator': minor
---

Write the hooks that call the routes, one module per library: `swr` and `tanstack-query` over `void/client/react`, `vue-query` over `void/client/vue`, `svelte-query` over `void/client/svelte`, and `solid-query` over `void/client/solid`. Each block of the config names the `.ts` file its hooks are written to. A `GET` is a query, with the infinite hooks too when the operation declares `x-pagination: true` and takes an input; every other method is a mutation. The types are the ones Void infers into `RouteMap`, so a hook follows its handler.
