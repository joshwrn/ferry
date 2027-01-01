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
}

export const optionFor = ({
  source,
  preview,
  address,
}: FoundCover): CoverOption => ({
  id: address,
  source,
  preview,
  // The small one is better than nothing.
  picture: [address, preview],
})

/** Searches for covers of a book on the internet. */
export const useFoundCovers = (book: Book): UseQueryResult<CoverOption[]> =>
  useQuery({
    queryKey: ["found-covers", book.id],
    queryFn: async () => (await window.api.findCovers(book.id)).map(optionFor),
    // A book that can have no other cover needs no search.
    enabled: book.coverType !== null,
    // Each time the user asks is a new search.
    gcTime: 0,
  })

export const pictureAddress = (picture: Uint8Array): Promise<string> =>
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
        : pictureAddress(await window.api.downloadPicture(preview)),
    retry: 1,
    staleTime: Infinity,
  })
