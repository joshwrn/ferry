import {
  useQueries,
  useQuery,
  type UseQueryResult,
} from "@tanstack/react-query"
import { COVER_SITES, type Book, type FoundCover } from "@shared/domain"

import { combineSearches, type Search } from "@/lib/search"

const combineCovers = combineSearches(({ address }: FoundCover) => address)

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
    combine: combineCovers,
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
