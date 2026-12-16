import useSWR from 'swr'
import type { Key, SWRConfiguration, BareFetcher } from 'swr'
import useSWRImmutable from 'swr/immutable'
import useSWRInfinite from 'swr/infinite'
import type { SWRInfiniteConfiguration } from 'swr/infinite'
import useSWRMutation from 'swr/mutation'
import type { SWRMutationConfiguration } from 'swr/mutation'
import { fetch } from 'void/client/react'
import type { RouteMap } from 'void/routes'

/** The options of Void's `fetch` that are the request's, not the route's. */
export type RequestOptions = Pick<
  NonNullable<Parameters<typeof fetch>[1]>,
  'headers' | 'baseURL' | 'retry' | 'timeout'
>

export function getGetPetsKey(args: RouteMap['/api/pets']['GET']['input']) {
  return ['/api/pets', args] as const
}

export function useGetPets<TError = unknown>(
  args: RouteMap['/api/pets']['GET']['input'],
  options?: {
    swr?: SWRConfiguration<
      RouteMap['/api/pets']['GET']['output'],
      TError,
      BareFetcher<RouteMap['/api/pets']['GET']['output']>
    > & { swrKey?: Key; enabled?: boolean }
    options?: RequestOptions
  },
) {
  const { swr, options: requestOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...config } = swr ?? {}
  const swrKey = enabled === false ? null : (customKey ?? getGetPetsKey(args))
  return {
    swrKey,
    ...useSWR<RouteMap['/api/pets']['GET']['output'], TError>(
      swrKey,
      async () => fetch('/api/pets', { ...requestOptions, ...args }),
      config,
    ),
  }
}

export function useImmutableGetPets<TError = unknown>(
  args: RouteMap['/api/pets']['GET']['input'],
  options?: {
    swr?: SWRConfiguration<
      RouteMap['/api/pets']['GET']['output'],
      TError,
      BareFetcher<RouteMap['/api/pets']['GET']['output']>
    > & { swrKey?: Key; enabled?: boolean }
    options?: RequestOptions
  },
) {
  const { swr, options: requestOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...config } = swr ?? {}
  const swrKey = enabled === false ? null : (customKey ?? getGetPetsKey(args))
  return {
    swrKey,
    ...useSWRImmutable<RouteMap['/api/pets']['GET']['output'], TError>(
      swrKey,
      async () => fetch('/api/pets', { ...requestOptions, ...args }),
      config,
    ),
  }
}

export function getGetPetsInfiniteKey(args: RouteMap['/api/pets']['GET']['input']) {
  return ['/api/pets', 'infinite', args] as const
}

export function useInfiniteGetPets<TError = unknown>(
  args: RouteMap['/api/pets']['GET']['input'],
  options: {
    swr?: SWRInfiniteConfiguration<RouteMap['/api/pets']['GET']['output'], TError> & {
      swrKey?: (
        index: number,
        previousPageData: RouteMap['/api/pets']['GET']['output'] | null,
      ) => readonly [...ReturnType<typeof getGetPetsInfiniteKey>, number] | null
      enabled?: boolean
    }
    options?: RequestOptions
    pagination: {
      getRequestArgs: (
        args: RouteMap['/api/pets']['GET']['input'],
        index: number,
      ) => RouteMap['/api/pets']['GET']['input']
    }
  },
) {
  const { swr, options: requestOptions, pagination } = options
  const { swrKey: customKey, enabled, ...config } = swr ?? {}
  const keyLoader =
    enabled === false
      ? () => null
      : (customKey ?? ((index: number) => [...getGetPetsInfiniteKey(args), index] as const))
  return useSWRInfinite(
    keyLoader,
    async ([, , , index]: readonly [...ReturnType<typeof getGetPetsInfiniteKey>, number]) =>
      fetch('/api/pets', { ...requestOptions, ...pagination.getRequestArgs(args, index) }),
    config,
  )
}

export function getPostPetsMutationKey() {
  return ['/api/pets', 'POST'] as const
}

export function usePostPets<TError = unknown>(options?: {
  mutation?: SWRMutationConfiguration<
    RouteMap['/api/pets']['POST']['output'] | undefined,
    TError,
    Key,
    RouteMap['/api/pets']['POST']['input']
  > & { swrKey?: Key }
  options?: RequestOptions
}) {
  const { mutation, options: requestOptions } = options ?? {}
  const { swrKey: customKey, ...config } = mutation ?? {}
  const swrKey = customKey ?? getPostPetsMutationKey()
  return {
    swrKey,
    ...useSWRMutation(
      swrKey,
      async (_: Key, { arg }: { arg: RouteMap['/api/pets']['POST']['input'] }) =>
        fetch('/api/pets', { ...requestOptions, ...arg, method: 'POST' }),
      config,
    ),
  }
}

export function getGetPetsPetIdKey(args: RouteMap['/api/pets/[petId]']['GET']['input']) {
  return ['/api/pets/[petId]', args] as const
}

export function useGetPetsPetId<TError = unknown>(
  args: RouteMap['/api/pets/[petId]']['GET']['input'],
  options?: {
    swr?: SWRConfiguration<
      RouteMap['/api/pets/[petId]']['GET']['output'],
      TError,
      BareFetcher<RouteMap['/api/pets/[petId]']['GET']['output']>
    > & { swrKey?: Key; enabled?: boolean }
    options?: RequestOptions
  },
) {
  const { swr, options: requestOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...config } = swr ?? {}
  const swrKey = enabled === false ? null : (customKey ?? getGetPetsPetIdKey(args))
  return {
    swrKey,
    ...useSWR<RouteMap['/api/pets/[petId]']['GET']['output'], TError>(
      swrKey,
      async () => fetch('/api/pets/[petId]', { ...requestOptions, ...args }),
      config,
    ),
  }
}

export function useImmutableGetPetsPetId<TError = unknown>(
  args: RouteMap['/api/pets/[petId]']['GET']['input'],
  options?: {
    swr?: SWRConfiguration<
      RouteMap['/api/pets/[petId]']['GET']['output'],
      TError,
      BareFetcher<RouteMap['/api/pets/[petId]']['GET']['output']>
    > & { swrKey?: Key; enabled?: boolean }
    options?: RequestOptions
  },
) {
  const { swr, options: requestOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...config } = swr ?? {}
  const swrKey = enabled === false ? null : (customKey ?? getGetPetsPetIdKey(args))
  return {
    swrKey,
    ...useSWRImmutable<RouteMap['/api/pets/[petId]']['GET']['output'], TError>(
      swrKey,
      async () => fetch('/api/pets/[petId]', { ...requestOptions, ...args }),
      config,
    ),
  }
}

export function getPutPetsPetIdMutationKey() {
  return ['/api/pets/[petId]', 'PUT'] as const
}

export function usePutPetsPetId<TError = unknown>(options?: {
  mutation?: SWRMutationConfiguration<
    RouteMap['/api/pets/[petId]']['PUT']['output'] | undefined,
    TError,
    Key,
    RouteMap['/api/pets/[petId]']['PUT']['input']
  > & { swrKey?: Key }
  options?: RequestOptions
}) {
  const { mutation, options: requestOptions } = options ?? {}
  const { swrKey: customKey, ...config } = mutation ?? {}
  const swrKey = customKey ?? getPutPetsPetIdMutationKey()
  return {
    swrKey,
    ...useSWRMutation(
      swrKey,
      async (_: Key, { arg }: { arg: RouteMap['/api/pets/[petId]']['PUT']['input'] }) =>
        fetch('/api/pets/[petId]', { ...requestOptions, ...arg, method: 'PUT' }),
      config,
    ),
  }
}

export function getDeletePetsPetIdMutationKey() {
  return ['/api/pets/[petId]', 'DELETE'] as const
}

export function useDeletePetsPetId<TError = unknown>(options?: {
  mutation?: SWRMutationConfiguration<
    RouteMap['/api/pets/[petId]']['DELETE']['output'] | undefined,
    TError,
    Key,
    RouteMap['/api/pets/[petId]']['DELETE']['input']
  > & { swrKey?: Key }
  options?: RequestOptions
}) {
  const { mutation, options: requestOptions } = options ?? {}
  const { swrKey: customKey, ...config } = mutation ?? {}
  const swrKey = customKey ?? getDeletePetsPetIdMutationKey()
  return {
    swrKey,
    ...useSWRMutation(
      swrKey,
      async (_: Key, { arg }: { arg: RouteMap['/api/pets/[petId]']['DELETE']['input'] }) =>
        fetch('/api/pets/[petId]', { ...requestOptions, ...arg, method: 'DELETE' }),
      config,
    ),
  }
}

export function getGetHealthKey() {
  return ['/api/health'] as const
}

export function useGetHealth<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    RouteMap['/api/health']['GET']['output'],
    TError,
    BareFetcher<RouteMap['/api/health']['GET']['output']>
  > & { swrKey?: Key; enabled?: boolean }
  options?: RequestOptions
}) {
  const { swr, options: requestOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...config } = swr ?? {}
  const swrKey = enabled === false ? null : (customKey ?? getGetHealthKey())
  return {
    swrKey,
    ...useSWR<RouteMap['/api/health']['GET']['output'], TError>(
      swrKey,
      async () => fetch('/api/health', { ...requestOptions }),
      config,
    ),
  }
}

export function useImmutableGetHealth<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    RouteMap['/api/health']['GET']['output'],
    TError,
    BareFetcher<RouteMap['/api/health']['GET']['output']>
  > & { swrKey?: Key; enabled?: boolean }
  options?: RequestOptions
}) {
  const { swr, options: requestOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...config } = swr ?? {}
  const swrKey = enabled === false ? null : (customKey ?? getGetHealthKey())
  return {
    swrKey,
    ...useSWRImmutable<RouteMap['/api/health']['GET']['output'], TError>(
      swrKey,
      async () => fetch('/api/health', { ...requestOptions }),
      config,
    ),
  }
}
