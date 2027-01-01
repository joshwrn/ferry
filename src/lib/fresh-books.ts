import { useState } from "react"
import type { Book } from "@shared/domain"

/** The books that came in since the window opened and have not settled yet. */
export const useFreshBooks = (
  books: Book[],
): { freshIds: ReadonlySet<number>; settle: (id: number) => void } => {
  const [seen, setSeen] = useState(books)
  const [freshIds, setFreshIds] = useState<ReadonlySet<number>>(new Set())

  if (books !== seen) {
    setSeen(books)
    const seenIds = new Set(seen.map(({ id }) => id))
    const fresh = books.filter(({ id }) => !seenIds.has(id) || freshIds.has(id))
    setFreshIds(new Set(fresh.map(({ id }) => id)))
  }

  return {
    freshIds,
    settle: (id) =>
      setFreshIds((ids) => new Set([...ids].filter((other) => other !== id))),
  }
}
