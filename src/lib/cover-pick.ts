import { useState } from "react"
import type { Book, FoundCover } from "@shared/domain"

/** Which cover the book will have, out of those that the searches found. */
export const useCoverPick = (
  book: Book,
  {
    found,
    ofMatch,
    isMatchPicked,
  }: {
    found: FoundCover[]
    /** The cover of the match that is shown. */
    ofMatch: FoundCover | null
    isMatchPicked: boolean
  },
): {
  covers: FoundCover[]
  /** Null keeps the cover that the book has. */
  chosen: FoundCover | null
  pick: (cover: FoundCover | null) => void
  /** Takes away a cover that cannot be shown. */
  dropBroken: (cover: FoundCover) => void
} => {
  // Undefined until the user picks.
  const [picked, setPicked] = useState<FoundCover | null>()
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set())

  const extra = ofMatch ? [ofMatch] : []
  const options = isMatchPicked
    ? // The cover of the match before can be the picked one.
      [...extra, ...(picked ? [picked] : []), ...found]
    : // In front, it would push the others away from under the pointer when it comes.
      [...found, ...extra]
  const covers = [
    ...new Map(options.map((cover) => [cover.address, cover])).values(),
  ].filter(({ address }) => !broken.has(address))
  const first = book.coverKey
    ? null
    : (covers.find(({ isSure }) => isSure) ?? null)
  const isPickThere =
    picked === null || covers.some(({ address }) => address === picked?.address)

  return {
    covers,
    chosen: picked !== undefined && isPickThere ? picked : first,
    pick: setPicked,
    dropBroken: ({ address }) =>
      setBroken((before) => new Set(before).add(address)),
  }
}
