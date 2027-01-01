import type { UseQueryResult } from "@tanstack/react-query"

/** What several searches for the same thing have found so far. */
export type Search<TResult> = {
  results: TResult[]
  isFetching: boolean
  /** Null while one of them has found something, or still can. */
  error: Error | null
  /** One of them failed, also when another has found something. */
  hasFailed: boolean
  /** Asks those that failed again. */
  retry: () => void
}

/** What came first stays first, so that nothing changes or moves away from under the pointer. What a later one
 * finds again is left out. */
export const combineSearches =
  <TResult>(keyOf: (result: TResult) => string) =>
  (searches: UseQueryResult<TResult[]>[]): Search<TResult> => {
    const results = new Map<string, TResult>()
    for (const { data } of searches.toSorted(
      (a, b) => a.dataUpdatedAt - b.dataUpdatedAt,
    ))
      for (const result of data ?? [])
        if (!results.has(keyOf(result))) results.set(keyOf(result), result)

    const isFetching = searches.some((search) => search.isFetching)
    const failed = searches.filter(({ isError }) => isError)
    return {
      results: [...results.values()],
      isFetching,
      error:
        results.size === 0 && !isFetching ? (failed[0]?.error ?? null) : null,
      hasFailed: failed.length > 0,
      retry: () => {
        for (const { refetch } of failed) void refetch()
      },
    }
  }
