import { useEffect, useState } from "react"
import { createAtom, type Atom } from "@tanstack/react-store"
import type { SortingState } from "@tanstack/react-table"

export const SORTS = ["author", "title", "added", "read"] as const

/** What the books are sorted by. Each is also the id of a column. */
export type Sort = (typeof SORTS)[number]

export type Order = { sort: Sort; isReversed: boolean }

/** The newest is what one looks for, so a date starts with the last one. */
export const STARTS_DESCENDING: Record<Sort, boolean> = {
  author: false,
  title: false,
  added: true,
  read: true,
}

const KEY = "sort"
const REVERSED = "-reversed"

export const sortingOf = ({ sort, isReversed }: Order): SortingState => [
  { id: sort, desc: STARTS_DESCENDING[sort] !== isReversed },
]

export const orderOf = ([first]: SortingState): Order => {
  const sort = SORTS.find((other) => other === first?.id) ?? "author"
  return {
    sort,
    isReversed: first !== undefined && first.desc !== STARTS_DESCENDING[sort],
  }
}

/** One word for an order, such as `added` or `title-reversed`. */
export const nameOf = ({ sort, isReversed }: Order): string =>
  isReversed ? `${sort}${REVERSED}` : sort

const readStored = (): SortingState => {
  const stored = localStorage.getItem(KEY) ?? ""
  const sort = SORTS.find((other) => stored.replace(REVERSED, "") === other)
  return sortingOf({
    sort: sort ?? "author",
    isReversed: sort !== undefined && stored.endsWith(REVERSED),
  })
}

/** The order of the books, which this window remembers the next time. The toolbar and the titles of the
 * table both change it, so the table does not keep it to itself. */
export const useSortingAtom = (): Atom<SortingState> => {
  const [atom] = useState(() => createAtom(readStored()))
  useEffect(() => {
    const { unsubscribe } = atom.subscribe((sorting) =>
      localStorage.setItem(KEY, nameOf(orderOf(sorting))),
    )
    return unsubscribe
  }, [atom])
  return atom
}
