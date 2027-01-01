import { MutationCache, QueryClient } from "@tanstack/react-query"

import { reasonOf } from "@/lib/reason"
import { toast } from "@/components/ui/toast"

/** An answer of main stays good until something changes it. The page writes its own changes in the cache,
 * and main says when the Shelf has changed (`lib/shelf.ts`). */
export const createQueryClient = (): QueryClient =>
  new QueryClient({
    mutationCache: new MutationCache({
      onError: (error) => toast.add({ type: "error", title: reasonOf(error) }),
    }),
    defaultOptions: {
      queries: {
        staleTime: Infinity,
        retry: false,
        networkMode: "always",
        // A search that failed would otherwise ask the internet again by itself.
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
      },
      mutations: { networkMode: "always" },
    },
  })
