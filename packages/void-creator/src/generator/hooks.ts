import type { Method } from '../helper/routes.js'

/**
 * The libraries hooks are written for, each over the `fetch` of the client Void ships for its
 * framework: `void/client/react`, `void/client/vue`, `void/client/svelte`, `void/client/solid`.
 */
export type HookLibrary = 'swr' | 'tanstack-query' | 'vue-query' | 'svelte-query' | 'solid-query'

/** One operation of the document as the hooks see it. */
export type HookOperation = {
  /** The method and the path as one name: `GetPetsPetId`. */
  readonly name: string
  /** The path as the document writes it: `/pets/{petId}`. */
  readonly path: string
  /** The key of the route in Void's `RouteMap`: `/api/pets/[petId]`. */
  readonly pattern: string
  readonly method: Method
  /** The route validates `params`, `query` or `body`, so its `fetch` takes them. */
  readonly hasInput: boolean
  /** The operation declares `x-pagination: true`: it also gets the infinite hooks. */
  readonly paginated: boolean
}

/** An operation with the texts every hook of it repeats. */
type Shape = {
  readonly name: string
  /** The pattern as a string literal. */
  readonly path: string
  readonly method: Method
  /** The type of what the route takes, or `undefined` when it takes nothing. */
  readonly input: string | undefined
  /** The type of what the route answers. */
  readonly output: string
  readonly paginated: boolean
}

/** How one adapter of TanStack Query spells its hooks. */
type Flavor = {
  readonly prefix: 'use' | 'create'
  /** Solid and Svelte read the arguments and the options through accessors, to track them. */
  readonly thunk: boolean
  /** Vue takes the arguments as refs, and has no typed `queryOptions` for them. */
  readonly vue: boolean
  /** `useSuspenseQuery` and `useSuspenseInfiniteQuery` are React's alone. */
  readonly suspense: boolean
  readonly query: string
  readonly infinite: string
  readonly mutation: string
  readonly queryType: string
  readonly infiniteType: string
  readonly mutationType: string
  /** The options type as an object: Solid's are accessors, Vue's a union with a ref. */
  readonly unwrap: (type: string, slot: 'query' | 'mutation') => string
}

const FLAVORS: { readonly [K in Exclude<HookLibrary, 'swr'>]: Flavor } = {
  'tanstack-query': {
    prefix: 'use',
    thunk: false,
    vue: false,
    suspense: true,
    query: 'useQuery',
    infinite: 'useInfiniteQuery',
    mutation: 'useMutation',
    queryType: 'UseQueryOptions',
    infiniteType: 'UseInfiniteQueryOptions',
    mutationType: 'UseMutationOptions',
    unwrap: (type) => type,
  },
  'vue-query': {
    prefix: 'use',
    thunk: false,
    vue: true,
    suspense: false,
    query: 'useQuery',
    infinite: 'useInfiniteQuery',
    mutation: 'useMutation',
    queryType: 'UseQueryOptions',
    infiniteType: 'UseInfiniteQueryOptions',
    mutationType: 'UseMutationOptions',
    unwrap: (type, slot) =>
      `Extract<${type}, ${slot === 'query' ? '{ queryKey: unknown }' : '{ mutationFn?: unknown }'}>`,
  },
  'svelte-query': {
    prefix: 'create',
    thunk: true,
    vue: false,
    suspense: false,
    query: 'createQuery',
    infinite: 'createInfiniteQuery',
    mutation: 'createMutation',
    queryType: 'CreateQueryOptions',
    infiniteType: 'CreateInfiniteQueryOptions',
    mutationType: 'CreateMutationOptions',
    unwrap: (type) => type,
  },
  'solid-query': {
    prefix: 'create',
    thunk: true,
    vue: false,
    suspense: false,
    query: 'createQuery',
    infinite: 'createInfiniteQuery',
    mutation: 'createMutation',
    // `createQuery` has no catch-all overload, only the pair that differs in `initialData`.
    queryType: 'UndefinedInitialDataOptions',
    infiniteType: 'UndefinedInitialDataInfiniteOptions',
    mutationType: 'CreateMutationOptions',
    unwrap: (type) => `ReturnType<${type}>`,
  },
}

/** The module of Void's client and of the library, and the names a file may import from them. */
const MODULES: {
  readonly [K in HookLibrary]: {
    readonly client: string
    readonly imports: readonly {
      readonly from: string
      readonly default?: string
      readonly values?: readonly string[]
      readonly types?: readonly string[]
    }[]
  }
} = {
  swr: {
    client: 'void/client/react',
    imports: [
      { from: 'swr', default: 'useSWR', types: ['Key', 'SWRConfiguration', 'BareFetcher'] },
      { from: 'swr/immutable', default: 'useSWRImmutable' },
      { from: 'swr/infinite', default: 'useSWRInfinite', types: ['SWRInfiniteConfiguration'] },
      { from: 'swr/mutation', default: 'useSWRMutation', types: ['SWRMutationConfiguration'] },
    ],
  },
  'tanstack-query': {
    client: 'void/client/react',
    imports: [
      {
        from: '@tanstack/react-query',
        values: [
          'useQuery',
          'useSuspenseQuery',
          'useInfiniteQuery',
          'useSuspenseInfiniteQuery',
          'useMutation',
          'queryOptions',
          'infiniteQueryOptions',
          'mutationOptions',
        ],
        types: [
          'UseQueryOptions',
          'UseSuspenseQueryOptions',
          'UseInfiniteQueryOptions',
          'UseSuspenseInfiniteQueryOptions',
          'UseMutationOptions',
          'QueryFunctionContext',
          'GetNextPageParamFunction',
          'InfiniteData',
          'DefaultError',
          'QueryClient',
        ],
      },
    ],
  },
  'vue-query': {
    client: 'void/client/vue',
    imports: [
      {
        from: '@tanstack/vue-query',
        values: ['useQuery', 'useInfiniteQuery', 'useMutation', 'mutationOptions'],
        types: [
          'UseQueryOptions',
          'UseInfiniteQueryOptions',
          'UseMutationOptions',
          'QueryFunctionContext',
          'GetNextPageParamFunction',
          'InfiniteData',
          'DefaultError',
          'QueryClient',
        ],
      },
      { from: 'vue', values: ['computed', 'toValue'], types: ['MaybeRefOrGetter'] },
    ],
  },
  'svelte-query': {
    client: 'void/client/svelte',
    imports: [
      {
        from: '@tanstack/svelte-query',
        values: [
          'createQuery',
          'createInfiniteQuery',
          'createMutation',
          'queryOptions',
          'infiniteQueryOptions',
          'mutationOptions',
        ],
        types: [
          'CreateQueryOptions',
          'CreateInfiniteQueryOptions',
          'CreateMutationOptions',
          'QueryFunctionContext',
          'GetNextPageParamFunction',
          'InfiniteData',
          'DefaultError',
          'QueryClient',
        ],
      },
    ],
  },
  'solid-query': {
    client: 'void/client/solid',
    imports: [
      {
        from: '@tanstack/solid-query',
        values: [
          'createQuery',
          'createInfiniteQuery',
          'createMutation',
          'queryOptions',
          'infiniteQueryOptions',
          'mutationOptions',
        ],
        types: [
          'UndefinedInitialDataOptions',
          'UndefinedInitialDataInfiniteOptions',
          'CreateMutationOptions',
          'QueryFunctionContext',
          'GetNextPageParamFunction',
          'InfiniteData',
          'DefaultError',
          'QueryClient',
        ],
      },
    ],
  },
}

/**
 * The one type a file declares. Void names no type for the options of its `fetch`, so they are
 * read off `fetch` itself: the ones that are the request's, not the route's.
 */
const REQUEST_OPTIONS = `/** The options of Void's \`fetch\` that are the request's, not the route's. */
export type RequestOptions = Pick<
  NonNullable<Parameters<typeof fetch>[1]>,
  'headers' | 'baseURL' | 'retry' | 'timeout'
>`

function isUsed(name: string, code: string) {
  return new RegExp(`\\b${name}\\b`, 'u').test(code)
}

/** The call of Void's `fetch`: the request options, then the input, which they must not replace. */
function request(shape: Shape, options: string, input: string | undefined, signal: boolean) {
  const fields = [
    `...${options}`,
    ...(input === undefined ? [] : [`...${input}`]),
    ...(shape.method === 'GET' ? [] : [`method: '${shape.method}'`]),
    ...(signal ? ['signal'] : []),
  ]
  return `fetch(${shape.path}, { ${fields.join(', ')} })`
}

function makeSwrQuery(shape: Shape) {
  const { name, input, output } = shape
  const args = input === undefined ? '' : `args: ${input}, `
  const key = `get${name}Key(${input === undefined ? '' : 'args'})`
  const hook = (hookName: string, swr: string) => `export function ${hookName}<TError = unknown>(
  ${args}options?: {
    swr?: SWRConfiguration<${output}, TError, BareFetcher<${output}>> & { swrKey?: Key; enabled?: boolean }
    options?: RequestOptions
  },
) {
  const { swr, options: requestOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...config } = swr ?? {}
  const swrKey = enabled === false ? null : (customKey ?? ${key})
  return {
    swrKey,
    ...${swr}<${output}, TError>(
      swrKey,
      async () => ${request(shape, 'requestOptions', input === undefined ? undefined : 'args', false)},
      config,
    ),
  }
}`
  return [
    `export function get${name}Key(${input === undefined ? '' : `args: ${input}`}) {
  return [${shape.path}${input === undefined ? '' : ', args'}] as const
}`,
    hook(`use${name}`, 'useSWR'),
    hook(`useImmutable${name}`, 'useSWRImmutable'),
  ]
}

function makeSwrInfinite(shape: Shape, input: string) {
  const { name, output } = shape
  const key = `readonly [...ReturnType<typeof get${name}InfiniteKey>, number]`
  return [
    `export function get${name}InfiniteKey(args: ${input}) {
  return [${shape.path}, 'infinite', args] as const
}`,
    `export function useInfinite${name}<TError = unknown>(
  args: ${input},
  options: {
    swr?: SWRInfiniteConfiguration<${output}, TError> & {
      swrKey?: (index: number, previousPageData: ${output} | null) => ${key} | null
      enabled?: boolean
    }
    options?: RequestOptions
    pagination: { getRequestArgs: (args: ${input}, index: number) => ${input} }
  },
) {
  const { swr, options: requestOptions, pagination } = options
  const { swrKey: customKey, enabled, ...config } = swr ?? {}
  const keyLoader =
    enabled === false
      ? () => null
      : (customKey ?? ((index: number) => [...get${name}InfiniteKey(args), index] as const))
  return useSWRInfinite(
    keyLoader,
    async ([, , , index]: ${key}) =>
      ${request(shape, 'requestOptions', 'pagination.getRequestArgs(args, index)', false)},
    config,
  )
}`,
  ]
}

function makeSwrMutation(shape: Shape) {
  const { name, input, output } = shape
  const extra = input === undefined ? '' : `, Key, ${input}`
  const fetcher =
    input === undefined
      ? `async () => ${request(shape, 'requestOptions', undefined, false)}`
      : `async (_: Key, { arg }: { arg: ${input} }) => ${request(shape, 'requestOptions', 'arg', false)}`
  return [
    `export function get${name}MutationKey() {
  return [${shape.path}, '${shape.method}'] as const
}`,
    `export function use${name}<TError = unknown>(options?: {
  mutation?: SWRMutationConfiguration<${output} | undefined, TError${extra}> & { swrKey?: Key }
  options?: RequestOptions
}) {
  const { mutation, options: requestOptions } = options ?? {}
  const { swrKey: customKey, ...config } = mutation ?? {}
  const swrKey = customKey ?? get${name}MutationKey()
  return {
    swrKey,
    ...useSWRMutation(swrKey, ${fetcher}, config),
  }
}`,
  ]
}

/** A hook of TanStack Query: what it takes, and the options it hands the library. */
type Hook = {
  readonly name: string
  readonly generics: string
  /** The parameters before `options`. */
  readonly parameters: readonly string[]
  readonly slot: 'query' | 'mutation'
  readonly slotType: string
  /** The options are not optional: Vue's infinite query takes its paging through them. */
  readonly required?: boolean
  readonly call: string
  /** Statements between reading `options` and the result. */
  readonly statements?: readonly string[]
  /** The expression of the options, over the slot and `requestOptions`. */
  readonly result: string
}

function makeHook(flavor: Flavor, hook: Hook) {
  const optional = hook.required === true ? '' : '?'
  const type = `{ ${hook.slot}${optional}: ${hook.slotType}; options?: RequestOptions }`
  const read = (source: string) =>
    `const { ${hook.slot}, options: requestOptions } = ${source}${hook.required === true ? '' : ' ?? {}'}`
  if (flavor.thunk) {
    const body = [read('options?.()'), ...(hook.statements ?? []), `return ${hook.result}`]
    return `export function ${hook.name}<${hook.generics}>(
  ${[...hook.parameters, `options?: () => ${type}`, 'queryClient?: () => QueryClient'].join(', ')}
) {
  return ${hook.call}(() => {
    ${body.join('\n')}
  }, queryClient)
}`
  }
  const body = [
    read('options'),
    ...(hook.statements ?? []),
    `return ${hook.call}(${hook.result}, queryClient)`,
  ]
  return `export function ${hook.name}<${hook.generics}>(
  ${[...hook.parameters, `options${optional}: ${type}`, 'queryClient?: QueryClient'].join(', ')}
) {
  ${body.join('\n')}
}`
}

/** `args`, as a hook of the flavor takes it and as it reads it. */
function makeArgs(flavor: Flavor, input: string | undefined) {
  if (input === undefined) return { parameters: [], value: '', helper: '', read: undefined }
  if (flavor.vue) {
    return {
      parameters: [`args: MaybeRefOrGetter<${input}>`],
      value: 'args, ',
      helper: `args: MaybeRefOrGetter<${input}>`,
      read: 'toValue(args)',
    }
  }
  return {
    parameters: [`args: ${flavor.thunk ? '() => ' : ''}${input}`],
    value: flavor.thunk ? 'args(), ' : 'args, ',
    helper: `args: ${input}`,
    read: 'args',
  }
}

function makeTanstackQuery(flavor: Flavor, shape: Shape) {
  const { name, input, output } = shape
  const args = makeArgs(flavor, input)
  const key = `ReturnType<typeof get${name}QueryKey>`
  const keyCall = `get${name}QueryKey(${input === undefined ? '' : 'args'})`
  const fetcher = request(shape, 'options', args.read, true)
  const parameters = [args.helper, 'options?: RequestOptions'].filter((text) => text !== '')
  const keyFn = `export function get${name}QueryKey(${args.helper}) {
  return [${shape.path}${args.read === undefined ? '' : `, ${args.read}`}] as const
}`
  const omit = (type: string) => `Omit<${flavor.unwrap(type, 'query')}, 'queryKey' | 'queryFn'>`
  if (flavor.vue) {
    return [
      keyFn,
      `export function get${name}QueryOptions(${parameters.join(', ')}) {
  return {
    queryKey: ${input === undefined ? keyCall : `computed(() => ${keyCall})`},
    queryFn({ signal }: QueryFunctionContext) {
      return ${fetcher}
    },
  }
}`,
      makeHook(flavor, {
        name: `use${name}`,
        generics: `TData = ${output}, TError = DefaultError`,
        parameters: args.parameters,
        slot: 'query',
        slotType: omit(`${flavor.queryType}<${output}, TError, TData, ${output}, ${key}>`),
        call: `${flavor.query}<${output}, TError, TData, ${key}>`,
        statements: [`const defaults = get${name}QueryOptions(${args.value}requestOptions)`],
        // A getter, which Vue Query reads in a computed: an option of a reactive object is
        // followed, where a spread here would copy it once.
        result: '() => ({ ...query, ...defaults })',
      }),
    ]
  }
  const hook = (hookName: string, call: string, type: string) =>
    makeHook(flavor, {
      name: hookName,
      generics: `TData = ${output}, TError = DefaultError`,
      parameters: args.parameters,
      slot: 'query',
      slotType: omit(`${type}<${output}, TError, TData, ${key}>`),
      call,
      result: `{ ...get${name}QueryOptions<TData, TError>(${args.value}requestOptions), ...query }`,
    })
  return [
    keyFn,
    `export function get${name}QueryOptions<TData = ${output}, TError = DefaultError>(${parameters.join(', ')}) {
  return queryOptions<${output}, TError, TData, ${key}>({
    queryKey: ${keyCall},
    queryFn({ signal }) {
      return ${fetcher}
    },
  })
}`,
    hook(`${flavor.prefix}${name}`, flavor.query, flavor.queryType),
    ...(flavor.suspense
      ? [hook(`useSuspense${name}`, 'useSuspenseQuery', 'UseSuspenseQueryOptions')]
      : []),
  ]
}

function makeTanstackInfinite(flavor: Flavor, shape: Shape, input: string) {
  const { name, output } = shape
  const args = makeArgs(flavor, input)
  const key = `ReturnType<typeof get${name}InfiniteQueryKey>`
  const generics = `TData = InfiniteData<${output}>, TError = DefaultError, TPageParam = unknown`
  const fetcher = request(
    shape,
    'options',
    `pagination.getRequestArgs(${String(args.read)}, pageParam)`,
    true,
  )
  const keyFn = `export function get${name}InfiniteQueryKey(${args.helper}) {
  return [${shape.path}, 'infinite', ${String(args.read)}] as const
}`
  if (flavor.vue) {
    const pagination = `pagination: { getRequestArgs: (args: ${input}, pageParam: unknown) => ${input} }`
    return [
      keyFn,
      `export function get${name}InfiniteQueryOptions<TPageParam = unknown>(
  ${args.helper},
  ${pagination},
  options?: RequestOptions,
) {
  return {
    queryKey: computed(() => get${name}InfiniteQueryKey(args)),
    queryFn({ pageParam, signal }: QueryFunctionContext<readonly unknown[], TPageParam>) {
      return ${fetcher}
    },
  }
}`,
      makeHook(flavor, {
        name: `useInfinite${name}`,
        generics,
        parameters: [...args.parameters, pagination],
        slot: 'query',
        slotType: `Omit<${flavor.unwrap(`${flavor.infiniteType}<${output}, TError, TData, ${key}, TPageParam>`, 'query')}, 'queryKey' | 'queryFn'>`,
        required: true,
        call: flavor.infinite,
        statements: [
          `const defaults = get${name}InfiniteQueryOptions<TPageParam>(args, pagination, requestOptions)`,
        ],
        result: '() => ({ ...query, ...defaults })',
      }),
    ]
  }
  const pagination = `pagination: {
    initialPageParam: TPageParam
    getNextPageParam: GetNextPageParamFunction<TPageParam, ${output}>
    getRequestArgs: (args: ${input}, pageParam: unknown) => ${input}
  }`
  const hook = (hookName: string, call: string, type: string) =>
    makeHook(flavor, {
      name: hookName,
      generics,
      parameters: [...args.parameters, pagination],
      slot: 'query',
      slotType: `Omit<${flavor.unwrap(`${type}<${output}, TError, TData, ${key}, TPageParam>`, 'query')}, 'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'>`,
      call,
      result: `{ ...get${name}InfiniteQueryOptions<TData, TError, TPageParam>(${args.value}pagination, requestOptions), ...query }`,
    })
  return [
    keyFn,
    `export function get${name}InfiniteQueryOptions<${generics}>(
  ${args.helper},
  ${pagination},
  options?: RequestOptions,
) {
  return infiniteQueryOptions<${output}, TError, TData, ${key}, TPageParam>({
    queryKey: get${name}InfiniteQueryKey(args),
    queryFn({ pageParam, signal }: QueryFunctionContext<${key}, TPageParam>) {
      return ${fetcher}
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}`,
    hook(`${flavor.prefix}Infinite${name}`, flavor.infinite, flavor.infiniteType),
    ...(flavor.suspense
      ? [
          hook(
            `useSuspenseInfinite${name}`,
            'useSuspenseInfiniteQuery',
            'UseSuspenseInfiniteQueryOptions',
          ),
        ]
      : []),
  ]
}

function makeTanstackMutation(flavor: Flavor, shape: Shape) {
  const { name, input, output } = shape
  const generics = 'TError = DefaultError, TOnMutateResult = unknown'
  const types = `${output}, TError, ${input ?? 'void'}, TOnMutateResult`
  return [
    `export function get${name}MutationKey() {
  return [${shape.path}, '${shape.method}'] as const
}`,
    `export function get${name}MutationOptions<${generics}>(options?: RequestOptions) {
  return mutationOptions<${types}>({
    mutationKey: get${name}MutationKey(),
    async mutationFn(${input === undefined ? '' : `args: ${input}`}) {
      return ${request(shape, 'options', input === undefined ? undefined : 'args', false)}
    },
  })
}`,
    makeHook(flavor, {
      name: `${flavor.prefix}${name}`,
      generics,
      parameters: [],
      slot: 'mutation',
      slotType: `Omit<${flavor.unwrap(`${flavor.mutationType}<${types}>`, 'mutation')}, 'mutationFn'>`,
      call: flavor.mutation,
      statements: [
        `const defaults = get${name}MutationOptions<TError, TOnMutateResult>(requestOptions)`,
      ],
      result: `${flavor.vue ? '() => (' : ''}{ ...mutation, ...defaults, mutationKey: mutation?.mutationKey ?? defaults.mutationKey }${flavor.vue ? ')' : ''}`,
    }),
  ]
}

function makeShape(operation: HookOperation): Shape {
  const path = JSON.stringify(operation.pattern)
  const route = `RouteMap[${path}]['${operation.method}']`
  return {
    name: operation.name,
    path,
    method: operation.method,
    input: operation.hasInput ? `${route}['input']` : undefined,
    output: `${route}['output']`,
    paginated: operation.paginated,
  }
}

/** The declarations of one operation: its keys, and its hooks. */
function makeOperation(library: HookLibrary, operation: HookOperation) {
  const shape = makeShape(operation)
  const infinite = shape.paginated ? shape.input : undefined
  if (library === 'swr') {
    return shape.method === 'GET'
      ? [
          ...makeSwrQuery(shape),
          ...(infinite === undefined ? [] : makeSwrInfinite(shape, infinite)),
        ]
      : makeSwrMutation(shape)
  }
  const flavor = FLAVORS[library]
  return shape.method === 'GET'
    ? [
        ...makeTanstackQuery(flavor, shape),
        ...(infinite === undefined ? [] : makeTanstackInfinite(flavor, shape, infinite)),
      ]
    : makeTanstackMutation(flavor, shape)
}

/**
 * The functions that two operations would both export from the module of one of the libraries,
 * with the operations. Operations of different names can: the infinite helpers of a paginated
 * `GetPets` are named as the helpers of `GetPetsInfinite`.
 */
export function findExportConflicts(
  libraries: readonly HookLibrary[],
  operations: readonly HookOperation[],
) {
  const conflicts = libraries.flatMap((library) => {
    const owners = new Map<string, readonly HookOperation[]>()
    for (const operation of operations) {
      for (const declaration of makeOperation(library, operation)) {
        const name = /^export function (\w+)/u.exec(declaration)?.[1]
        if (name !== undefined) owners.set(name, [...(owners.get(name) ?? []), operation])
      }
    }
    return [...owners].filter(([, sharing]) => sharing.length > 1)
  })
  // The adapters of TanStack Query name their helpers alike, so each conflict is reported once.
  return [...new Map(conflicts)].map(([name, sharing]) => ({ name, operations: sharing }))
}

/**
 * The hooks of a library for the operations of the document, as one module. A `GET` is a query,
 * and an infinite one too when it is paginated and takes an input to page through; every other
 * method is a mutation. The types are read off Void's own: the `input` and `output` of the route
 * in `RouteMap`, so a hook follows its handler, not the document.
 */
export function makeHooks(library: HookLibrary, operations: readonly HookOperation[]) {
  const body = operations.flatMap((operation) => makeOperation(library, operation)).join('\n\n')
  const { client, imports } = MODULES[library]
  const lines = imports.flatMap((module) => {
    const values = (module.values ?? []).filter((name) => isUsed(name, body))
    const types = (module.types ?? []).filter((name) => isUsed(name, body))
    return [
      module.default !== undefined && isUsed(module.default, body)
        ? `import ${module.default} from '${module.from}'`
        : undefined,
      values.length > 0 ? `import { ${values.join(', ')} } from '${module.from}'` : undefined,
      types.length > 0 ? `import type { ${types.join(', ')} } from '${module.from}'` : undefined,
    ].filter((line) => line !== undefined)
  })
  return [
    [
      ...lines,
      `import { fetch } from '${client}'`,
      "import type { RouteMap } from 'void/routes'",
    ].join('\n'),
    REQUEST_OPTIONS,
    body,
  ].join('\n\n')
}
