import { useQuery, useInfiniteQuery, useMutation, mutationOptions } from '@tanstack/vue-query'
import type {
  UseQueryOptions,
  UseInfiniteQueryOptions,
  UseMutationOptions,
  QueryFunctionContext,
  InfiniteData,
  DefaultError,
  QueryClient,
} from '@tanstack/vue-query'
import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import { fetch } from 'void/client/vue'
import type { RouteMap } from 'void/routes'

/** The options of Void's `fetch` that are the request's, not the route's. */
export type RequestOptions = Pick<
  NonNullable<Parameters<typeof fetch>[1]>,
  'headers' | 'baseURL' | 'retry' | 'timeout'
>

export function getGetPetsQueryKey(args: MaybeRefOrGetter<RouteMap['/api/pets']['GET']['input']>) {
  return ['/api/pets', toValue(args)] as const
}

export function getGetPetsQueryOptions(
  args: MaybeRefOrGetter<RouteMap['/api/pets']['GET']['input']>,
  options?: RequestOptions,
) {
  return {
    queryKey: computed(() => getGetPetsQueryKey(args)),
    queryFn({ signal }: QueryFunctionContext) {
      return fetch('/api/pets', { ...options, ...toValue(args), signal })
    },
  }
}

export function useGetPets<TData = RouteMap['/api/pets']['GET']['output'], TError = DefaultError>(
  args: MaybeRefOrGetter<RouteMap['/api/pets']['GET']['input']>,
  options?: {
    query?: Omit<
      Extract<
        UseQueryOptions<
          RouteMap['/api/pets']['GET']['output'],
          TError,
          TData,
          RouteMap['/api/pets']['GET']['output'],
          ReturnType<typeof getGetPetsQueryKey>
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: RequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query, options: requestOptions } = options ?? {}
  const defaults = getGetPetsQueryOptions(args, requestOptions)
  return useQuery<
    RouteMap['/api/pets']['GET']['output'],
    TError,
    TData,
    ReturnType<typeof getGetPetsQueryKey>
  >(() => ({ ...query, ...defaults }), queryClient)
}

export function getGetPetsInfiniteQueryKey(
  args: MaybeRefOrGetter<RouteMap['/api/pets']['GET']['input']>,
) {
  return ['/api/pets', 'infinite', toValue(args)] as const
}

export function getGetPetsInfiniteQueryOptions<TPageParam = unknown>(
  args: MaybeRefOrGetter<RouteMap['/api/pets']['GET']['input']>,
  pagination: {
    getRequestArgs: (
      args: RouteMap['/api/pets']['GET']['input'],
      pageParam: unknown,
    ) => RouteMap['/api/pets']['GET']['input']
  },
  options?: RequestOptions,
) {
  return {
    queryKey: computed(() => getGetPetsInfiniteQueryKey(args)),
    queryFn({ pageParam, signal }: QueryFunctionContext<readonly unknown[], TPageParam>) {
      return fetch('/api/pets', {
        ...options,
        ...pagination.getRequestArgs(toValue(args), pageParam),
        signal,
      })
    },
  }
}

export function useInfiniteGetPets<
  TData = InfiniteData<RouteMap['/api/pets']['GET']['output']>,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: MaybeRefOrGetter<RouteMap['/api/pets']['GET']['input']>,
  pagination: {
    getRequestArgs: (
      args: RouteMap['/api/pets']['GET']['input'],
      pageParam: unknown,
    ) => RouteMap['/api/pets']['GET']['input']
  },
  options: {
    query: Omit<
      Extract<
        UseInfiniteQueryOptions<
          RouteMap['/api/pets']['GET']['output'],
          TError,
          TData,
          ReturnType<typeof getGetPetsInfiniteQueryKey>,
          TPageParam
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: RequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query, options: requestOptions } = options
  const defaults = getGetPetsInfiniteQueryOptions<TPageParam>(args, pagination, requestOptions)
  return useInfiniteQuery(() => ({ ...query, ...defaults }), queryClient)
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

export function usePostPets<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      Extract<
        UseMutationOptions<
          RouteMap['/api/pets']['POST']['output'],
          TError,
          RouteMap['/api/pets']['POST']['input'],
          TOnMutateResult
        >,
        { mutationFn?: unknown }
      >,
      'mutationFn'
    >
    options?: RequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation, options: requestOptions } = options ?? {}
  const defaults = getPostPetsMutationOptions<TError, TOnMutateResult>(requestOptions)
  return useMutation(
    () => ({
      ...mutation,
      ...defaults,
      mutationKey: mutation?.mutationKey ?? defaults.mutationKey,
    }),
    queryClient,
  )
}

export function getGetPetsPetIdQueryKey(
  args: MaybeRefOrGetter<RouteMap['/api/pets/[petId]']['GET']['input']>,
) {
  return ['/api/pets/[petId]', toValue(args)] as const
}

export function getGetPetsPetIdQueryOptions(
  args: MaybeRefOrGetter<RouteMap['/api/pets/[petId]']['GET']['input']>,
  options?: RequestOptions,
) {
  return {
    queryKey: computed(() => getGetPetsPetIdQueryKey(args)),
    queryFn({ signal }: QueryFunctionContext) {
      return fetch('/api/pets/[petId]', { ...options, ...toValue(args), signal })
    },
  }
}

export function useGetPetsPetId<
  TData = RouteMap['/api/pets/[petId]']['GET']['output'],
  TError = DefaultError,
>(
  args: MaybeRefOrGetter<RouteMap['/api/pets/[petId]']['GET']['input']>,
  options?: {
    query?: Omit<
      Extract<
        UseQueryOptions<
          RouteMap['/api/pets/[petId]']['GET']['output'],
          TError,
          TData,
          RouteMap['/api/pets/[petId]']['GET']['output'],
          ReturnType<typeof getGetPetsPetIdQueryKey>
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: RequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query, options: requestOptions } = options ?? {}
  const defaults = getGetPetsPetIdQueryOptions(args, requestOptions)
  return useQuery<
    RouteMap['/api/pets/[petId]']['GET']['output'],
    TError,
    TData,
    ReturnType<typeof getGetPetsPetIdQueryKey>
  >(() => ({ ...query, ...defaults }), queryClient)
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

export function usePutPetsPetId<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      Extract<
        UseMutationOptions<
          RouteMap['/api/pets/[petId]']['PUT']['output'],
          TError,
          RouteMap['/api/pets/[petId]']['PUT']['input'],
          TOnMutateResult
        >,
        { mutationFn?: unknown }
      >,
      'mutationFn'
    >
    options?: RequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation, options: requestOptions } = options ?? {}
  const defaults = getPutPetsPetIdMutationOptions<TError, TOnMutateResult>(requestOptions)
  return useMutation(
    () => ({
      ...mutation,
      ...defaults,
      mutationKey: mutation?.mutationKey ?? defaults.mutationKey,
    }),
    queryClient,
  )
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

export function useDeletePetsPetId<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      Extract<
        UseMutationOptions<
          RouteMap['/api/pets/[petId]']['DELETE']['output'],
          TError,
          RouteMap['/api/pets/[petId]']['DELETE']['input'],
          TOnMutateResult
        >,
        { mutationFn?: unknown }
      >,
      'mutationFn'
    >
    options?: RequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation, options: requestOptions } = options ?? {}
  const defaults = getDeletePetsPetIdMutationOptions<TError, TOnMutateResult>(requestOptions)
  return useMutation(
    () => ({
      ...mutation,
      ...defaults,
      mutationKey: mutation?.mutationKey ?? defaults.mutationKey,
    }),
    queryClient,
  )
}

export function getGetHealthQueryKey() {
  return ['/api/health'] as const
}

export function getGetHealthQueryOptions(options?: RequestOptions) {
  return {
    queryKey: getGetHealthQueryKey(),
    queryFn({ signal }: QueryFunctionContext) {
      return fetch('/api/health', { ...options, signal })
    },
  }
}

export function useGetHealth<
  TData = RouteMap['/api/health']['GET']['output'],
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      Extract<
        UseQueryOptions<
          RouteMap['/api/health']['GET']['output'],
          TError,
          TData,
          RouteMap['/api/health']['GET']['output'],
          ReturnType<typeof getGetHealthQueryKey>
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: RequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query, options: requestOptions } = options ?? {}
  const defaults = getGetHealthQueryOptions(requestOptions)
  return useQuery<
    RouteMap['/api/health']['GET']['output'],
    TError,
    TData,
    ReturnType<typeof getGetHealthQueryKey>
  >(() => ({ ...query, ...defaults }), queryClient)
}
