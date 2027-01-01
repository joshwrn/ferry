import {
  useQueries,
  useQuery,
  type UseQueryResult,
} from "@tanstack/react-query"
import { COVER_SITES, type Book, type FoundCover } from "@shared/domain"

/** What several searches for the same thing have found so far. */
export type Search<TResult> = {
  results: TResult[]
  isFetching: boolean
  /** Null while one of them has found something, or still can. */
  error: Error | null
  retry: () => void
}

/** What came first stays first, so that nothing moves away from under the pointer. */
const inOrderOfArrival = (
  sites: UseQueryResult<FoundCover[]>[],
): Search<FoundCover> => ({
  results: sites
    .toSorted((a, b) => a.dataUpdatedAt - b.dataUpdatedAt)
    .flatMap(({ data }) => data ?? []),
  isFetching: sites.some(({ isFetching }) => isFetching),
  error: sites.every(({ isError }) => isError)
    ? (sites[0]?.error ?? null)
    : null,
  retry: () => {
    for (const site of sites) if (site.isError) void site.refetch()
  },
})

/** Searches for covers of a book on the internet. */
export const useFoundCovers = (book: Book): Search<FoundCover> =>
  useQueries({
    queries: COVER_SITES.map((site) => ({
      queryKey: ["found-covers", book.id, site],
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const covers = await window.api.findCovers(book.id, site)
        // Reading the signal also lets a closed dialog drop the search. The user may now put the title right.
        signal.throwIfAborted()
        return covers
      },
      // A book that can have no other cover needs no search.
      enabled: book.coverType !== null,
      // Each time the user asks is a new search.
      gcTime: 0,
    })),
    combine: inOrderOfArrival,
  })

const dataAddressOf = (picture: Uint8Array): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(
      new Blob([new Uint8Array(picture)], { type: "image/jpeg" }),
    )
  })

/** What an `img` can show for a picture on a website. The page itself reaches no network. */
export const usePreview = (address: string): UseQueryResult<string> =>
  useQuery({
    queryKey: ["preview", address],
    queryFn: async () =>
      dataAddressOf(await window.api.downloadPicture(address)),
    retry: 1,
    staleTime: Infinity,
  })

/** The small and the large picture of a cover, each when it is downloaded. */
export const useCoverPictures = ({
  preview,
  address,
}: FoundCover): { small: string | undefined; large: string | undefined } => ({
  small: usePreview(preview).data,
  large: usePreview(address).data,
})
