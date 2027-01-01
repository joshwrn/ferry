import { useEffect, useState } from "react"
import {
  queryOptions,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseQueryResult,
} from "@tanstack/react-query"
import type { Activity, Shelf } from "@shared/domain"

const shelfQuery = queryOptions({
  queryKey: ["shelf"],
  queryFn: () => window.api.getShelf(),
})

/** What main says is on the shelf. Main says when it has changed, and then it is asked again. */
export const useShelf = (): UseQueryResult<Shelf> => {
  const queryClient = useQueryClient()
  useEffect(
    () =>
      window.api.onShelfChanged(() => {
        void queryClient.invalidateQueries(shelfQuery)
      }),
    [queryClient],
  )
  return useQuery(shelfQuery)
}

/** Asks main at once, for what has to know the result of its own change. */
export const fetchShelf = (queryClient: QueryClient): Promise<Shelf> =>
  queryClient.fetchQuery({ ...shelfQuery, staleTime: 0 })

/** What main is busy with, or null. */
export const useActivity = (): Activity | null => {
  const [activity, setActivity] = useState<Activity | null>(null)
  useEffect(() => window.api.onActivity(setActivity), [])
  return activity
}
