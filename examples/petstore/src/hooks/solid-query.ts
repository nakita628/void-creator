import {
  createQuery,
  createInfiniteQuery,
  createMutation,
  queryOptions,
  infiniteQueryOptions,
  mutationOptions,
} from '@tanstack/solid-query'
import type {
  UndefinedInitialDataOptions,
  UndefinedInitialDataInfiniteOptions,
  CreateMutationOptions,
  QueryFunctionContext,
  GetNextPageParamFunction,
  InfiniteData,
  DefaultError,
  QueryClient,
} from '@tanstack/solid-query'
import { fetch } from 'void/client/solid'
import type { RouteMap } from 'void/routes'

/** The options of Void's `fetch` that are the request's, not the route's. */
export type RequestOptions = Pick<
  NonNullable<Parameters<typeof fetch>[1]>,
  'headers' | 'baseURL' | 'retry' | 'timeout'
>

export function getGetPetsQueryKey(args: RouteMap['/api/pets']['GET']['input']) {
  return ['/api/pets', args] as const
}

export function getGetPetsQueryOptions<
  TData = RouteMap['/api/pets']['GET']['output'],
  TError = DefaultError,
>(args: RouteMap['/api/pets']['GET']['input'], options?: RequestOptions) {
  return queryOptions<
    RouteMap['/api/pets']['GET']['output'],
    TError,
    TData,
    ReturnType<typeof getGetPetsQueryKey>
  >({
    queryKey: getGetPetsQueryKey(args),
    queryFn({ signal }) {
      return fetch('/api/pets', { ...options, ...args, signal })
    },
  })
}

export function createGetPets<
  TData = RouteMap['/api/pets']['GET']['output'],
  TError = DefaultError,
>(
  args: () => RouteMap['/api/pets']['GET']['input'],
  options?: () => {
    query?: Omit<
      ReturnType<
        UndefinedInitialDataOptions<
          RouteMap['/api/pets']['GET']['output'],
          TError,
          TData,
          ReturnType<typeof getGetPetsQueryKey>
        >
      >,
      'queryKey' | 'queryFn'
    >
    options?: RequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: requestOptions } = options?.() ?? {}
    return { ...getGetPetsQueryOptions<TData, TError>(args(), requestOptions), ...query }
  }, queryClient)
}

export function getGetPetsInfiniteQueryKey(args: RouteMap['/api/pets']['GET']['input']) {
  return ['/api/pets', 'infinite', args] as const
}

export function getGetPetsInfiniteQueryOptions<
  TData = InfiniteData<RouteMap['/api/pets']['GET']['output']>,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: RouteMap['/api/pets']['GET']['input'],
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: GetNextPageParamFunction<TPageParam, RouteMap['/api/pets']['GET']['output']>
    getRequestArgs: (
      args: RouteMap['/api/pets']['GET']['input'],
      pageParam: unknown,
    ) => RouteMap['/api/pets']['GET']['input']
  },
  options?: RequestOptions,
) {
  return infiniteQueryOptions<
    RouteMap['/api/pets']['GET']['output'],
    TError,
    TData,
    ReturnType<typeof getGetPetsInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetPetsInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetPetsInfiniteQueryKey>, TPageParam>) {
      return fetch('/api/pets', {
        ...options,
        ...pagination.getRequestArgs(args, pageParam),
        signal,
      })
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function createInfiniteGetPets<
  TData = InfiniteData<RouteMap['/api/pets']['GET']['output']>,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: () => RouteMap['/api/pets']['GET']['input'],
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: GetNextPageParamFunction<TPageParam, RouteMap['/api/pets']['GET']['output']>
    getRequestArgs: (
      args: RouteMap['/api/pets']['GET']['input'],
      pageParam: unknown,
    ) => RouteMap['/api/pets']['GET']['input']
  },
  options?: () => {
    query?: Omit<
      ReturnType<
        UndefinedInitialDataInfiniteOptions<
          RouteMap['/api/pets']['GET']['output'],
          TError,
          TData,
          ReturnType<typeof getGetPetsInfiniteQueryKey>,
          TPageParam
        >
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: RequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createInfiniteQuery(() => {
    const { query, options: requestOptions } = options?.() ?? {}
    return {
      ...getGetPetsInfiniteQueryOptions<TData, TError, TPageParam>(
        args(),
        pagination,
        requestOptions,
      ),
      ...query,
    }
  }, queryClient)
}

export function getPostPetsMutationKey() {
  return ['/api/pets', 'POST'] as const
}

export function getPostPetsMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: RequestOptions,
) {
  return mutationOptions<
    RouteMap['/api/pets']['POST']['output'],
    TError,
    RouteMap['/api/pets']['POST']['input'],
    TOnMutateResult
  >({
    mutationKey: getPostPetsMutationKey(),
    async mutationFn(args: RouteMap['/api/pets']['POST']['input']) {
      return fetch('/api/pets', { ...options, ...args, method: 'POST' })
    },
  })
}

export function createPostPets<TError = DefaultError, TOnMutateResult = unknown>(
  options?: () => {
    mutation?: Omit<
      ReturnType<
        CreateMutationOptions<
          RouteMap['/api/pets']['POST']['output'],
          TError,
          RouteMap['/api/pets']['POST']['input'],
          TOnMutateResult
        >
      >,
      'mutationFn'
    >
    options?: RequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createMutation(() => {
    const { mutation, options: requestOptions } = options?.() ?? {}
    const defaults = getPostPetsMutationOptions<TError, TOnMutateResult>(requestOptions)
    return { ...mutation, ...defaults, mutationKey: mutation?.mutationKey ?? defaults.mutationKey }
  }, queryClient)
}

export function getGetPetsPetIdQueryKey(args: RouteMap['/api/pets/[petId]']['GET']['input']) {
  return ['/api/pets/[petId]', args] as const
}

export function getGetPetsPetIdQueryOptions<
  TData = RouteMap['/api/pets/[petId]']['GET']['output'],
  TError = DefaultError,
>(args: RouteMap['/api/pets/[petId]']['GET']['input'], options?: RequestOptions) {
  return queryOptions<
    RouteMap['/api/pets/[petId]']['GET']['output'],
    TError,
    TData,
    ReturnType<typeof getGetPetsPetIdQueryKey>
  >({
    queryKey: getGetPetsPetIdQueryKey(args),
    queryFn({ signal }) {
      return fetch('/api/pets/[petId]', { ...options, ...args, signal })
    },
  })
}

export function createGetPetsPetId<
  TData = RouteMap['/api/pets/[petId]']['GET']['output'],
  TError = DefaultError,
>(
  args: () => RouteMap['/api/pets/[petId]']['GET']['input'],
  options?: () => {
    query?: Omit<
      ReturnType<
        UndefinedInitialDataOptions<
          RouteMap['/api/pets/[petId]']['GET']['output'],
          TError,
          TData,
          ReturnType<typeof getGetPetsPetIdQueryKey>
        >
      >,
      'queryKey' | 'queryFn'
    >
    options?: RequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: requestOptions } = options?.() ?? {}
    return { ...getGetPetsPetIdQueryOptions<TData, TError>(args(), requestOptions), ...query }
  }, queryClient)
}

export function getPutPetsPetIdMutationKey() {
  return ['/api/pets/[petId]', 'PUT'] as const
}

export function getPutPetsPetIdMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: RequestOptions,
) {
  return mutationOptions<
    RouteMap['/api/pets/[petId]']['PUT']['output'],
    TError,
    RouteMap['/api/pets/[petId]']['PUT']['input'],
    TOnMutateResult
  >({
    mutationKey: getPutPetsPetIdMutationKey(),
    async mutationFn(args: RouteMap['/api/pets/[petId]']['PUT']['input']) {
      return fetch('/api/pets/[petId]', { ...options, ...args, method: 'PUT' })
    },
  })
}

export function createPutPetsPetId<TError = DefaultError, TOnMutateResult = unknown>(
  options?: () => {
    mutation?: Omit<
      ReturnType<
        CreateMutationOptions<
          RouteMap['/api/pets/[petId]']['PUT']['output'],
          TError,
          RouteMap['/api/pets/[petId]']['PUT']['input'],
          TOnMutateResult
        >
      >,
      'mutationFn'
    >
    options?: RequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createMutation(() => {
    const { mutation, options: requestOptions } = options?.() ?? {}
    const defaults = getPutPetsPetIdMutationOptions<TError, TOnMutateResult>(requestOptions)
    return { ...mutation, ...defaults, mutationKey: mutation?.mutationKey ?? defaults.mutationKey }
  }, queryClient)
}

export function getDeletePetsPetIdMutationKey() {
  return ['/api/pets/[petId]', 'DELETE'] as const
}

export function getDeletePetsPetIdMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: RequestOptions,
) {
  return mutationOptions<
    RouteMap['/api/pets/[petId]']['DELETE']['output'],
    TError,
    RouteMap['/api/pets/[petId]']['DELETE']['input'],
    TOnMutateResult
  >({
    mutationKey: getDeletePetsPetIdMutationKey(),
    async mutationFn(args: RouteMap['/api/pets/[petId]']['DELETE']['input']) {
      return fetch('/api/pets/[petId]', { ...options, ...args, method: 'DELETE' })
    },
  })
}

export function createDeletePetsPetId<TError = DefaultError, TOnMutateResult = unknown>(
  options?: () => {
    mutation?: Omit<
      ReturnType<
        CreateMutationOptions<
          RouteMap['/api/pets/[petId]']['DELETE']['output'],
          TError,
          RouteMap['/api/pets/[petId]']['DELETE']['input'],
          TOnMutateResult
        >
      >,
      'mutationFn'
    >
    options?: RequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createMutation(() => {
    const { mutation, options: requestOptions } = options?.() ?? {}
    const defaults = getDeletePetsPetIdMutationOptions<TError, TOnMutateResult>(requestOptions)
    return { ...mutation, ...defaults, mutationKey: mutation?.mutationKey ?? defaults.mutationKey }
  }, queryClient)
}

export function getGetHealthQueryKey() {
  return ['/api/health'] as const
}

export function getGetHealthQueryOptions<
  TData = RouteMap['/api/health']['GET']['output'],
  TError = DefaultError,
>(options?: RequestOptions) {
  return queryOptions<
    RouteMap['/api/health']['GET']['output'],
    TError,
    TData,
    ReturnType<typeof getGetHealthQueryKey>
  >({
    queryKey: getGetHealthQueryKey(),
    queryFn({ signal }) {
      return fetch('/api/health', { ...options, signal })
    },
  })
}

export function createGetHealth<
  TData = RouteMap['/api/health']['GET']['output'],
  TError = DefaultError,
>(
  options?: () => {
    query?: Omit<
      ReturnType<
        UndefinedInitialDataOptions<
          RouteMap['/api/health']['GET']['output'],
          TError,
          TData,
          ReturnType<typeof getGetHealthQueryKey>
        >
      >,
      'queryKey' | 'queryFn'
    >
    options?: RequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: requestOptions } = options?.() ?? {}
    return { ...getGetHealthQueryOptions<TData, TError>(requestOptions), ...query }
  }, queryClient)
}
