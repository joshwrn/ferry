import { useEffect, useState } from "react"
import {
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query"
import type { Activity, Shelf } from "@shared/domain"

const shelfKey = ["shelf"]

/** What main says is on the shelf. Main says when it has changed, and then it is asked again. */
export const useShelf = (): UseQueryResult<Shelf> => {
  const queryClient = useQueryClient()
  useEffect(
    () =>
      window.api.onShelfChanged(() => {
        void queryClient.invalidateQueries({ queryKey: shelfKey })
      }),
    [queryClient],
  )
  return useQuery({ queryKey: shelfKey, queryFn: () => window.api.getShelf() })
}

/** What main is busy with, or null. */
export const useActivity = (): Activity | null => {
  const [activity, setActivity] = useState<Activity | null>(null)
  useEffect(() => window.api.onActivity(setActivity), [])
  return activity
}
