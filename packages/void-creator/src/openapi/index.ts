import { Data, Effect } from 'effect'
import { parseOpenAPI as parseDocument } from 'oas-truth'

export class OpenAPIError extends Data.TaggedError('OpenAPIError')<{
  readonly message: string
}> {}

export function parseOpenAPI(
  input:
    | `${string}.yaml`
    | `${string}.yml`
    | `${string}.json`
    | `${string}.tsp`
    | `http://${string}`
    | `https://${string}`,
) {
  return Effect.gen(function* () {
    const result = yield* Effect.tryPromise({
      try: () => parseDocument(input),
      catch: (cause) =>
        new OpenAPIError({ message: cause instanceof Error ? cause.message : String(cause) }),
    })
    if (!result.ok) return yield* new OpenAPIError({ message: result.error })
    return result.value
  })
}
