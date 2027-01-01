import { useQuery, type UseQueryResult } from "@tanstack/react-query"
import type { Book, FoundCover } from "@shared/domain"

import type { Picture } from "@/lib/fit-cover"

/** A cover that the user can choose. */
export type CoverOption = {
  id: string
  source: string
  /** The address of a small picture on a website, or the picture itself as a `data:` address. */
  preview: string
  picture: Picture
  /** It is of this book, and not only of one like it. */
  isSure: boolean
}

const websiteOption = ({
  source,
  preview,
  address,
  isSure,
}: FoundCover): CoverOption => ({
  id: address,
  source,
  preview,
  // The small one is better than nothing.
  picture: [address, preview],
  isSure,
})

/** Searches for covers of a book on the internet. */
export const useFoundCovers = (book: Book): UseQueryResult<CoverOption[]> =>
  useQuery({
    queryKey: ["found-covers", book.id],
    queryFn: async ({ signal }) => {
      const covers = await window.api.findCovers(book.id)
      // Reading the signal also lets a closed dialog drop the search. The user may now put the title right.
      signal.throwIfAborted()
      return covers.map(websiteOption)
    },
    // A book that can have no other cover needs no search.
    enabled: book.coverType !== null,
    // Each time the user asks is a new search.
    gcTime: 0,
  })

export const dataAddressOf = (picture: Uint8Array): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(
      new Blob([new Uint8Array(picture)], { type: "image/jpeg" }),
    )
  })

/** What an `img` can show for a picture on a website. The page itself reaches no network. */
export const usePreview = (preview: string): UseQueryResult<string> =>
  useQuery({
    queryKey: ["preview", preview],
    queryFn: async () =>
      preview.startsWith("data:")
        ? preview
        : dataAddressOf(await window.api.downloadPicture(preview)),
    retry: 1,
    staleTime: Infinity,
  })

/** The small and the large picture of a cover, each when it is downloaded. Without a large one when there is
 * only one. */
export const useCoverPictures = ({
  preview,
  picture,
}: CoverOption): { small?: string; large?: string } => {
  const address = picture instanceof File ? preview : (picture[0] ?? preview)
  const small = usePreview(preview).data
  const large = usePreview(address).data
  return { small, large: address === preview ? undefined : large }
}
