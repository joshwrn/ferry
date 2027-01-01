import { useState, type MouseEvent } from "react"
import type { Book } from "@shared/domain"

export type Selection = {
  /** The selected books that are on the screen, in their order. */
  books: Book[]
  has: (id: number) => boolean
  /** The book that the arrow keys start from. */
  current: number | null
  /** As in Finder: a click selects one, ⌘ adds or takes away, and ⇧ selects up to here. */
  press: (id: number, event: Pick<MouseEvent, "metaKey" | "shiftKey">) => void
  select: (id: number) => void
  /** A right-click works on the selection, and outside it on the one book. */
  pressRight: (id: number) => void
  /** Selects the book after the ones that are about to go, or else the one before them. */
  moveOff: (leaving: Book[]) => void
  selectAll: () => void
  clear: () => void
}

type State = {
  ids: ReadonlySet<number>
  current: number | null
  /** Where a ⇧-click starts from. */
  anchor: number | null
}

const NOTHING: State = { ids: new Set(), current: null, anchor: null }

/** Only books on the screen count as selected, so nothing happens to one that a search hides. */
export const useSelection = (visible: Book[]): Selection => {
  const [state, setState] = useState(NOTHING)
  const isVisible = (id: number | null): boolean =>
    visible.some((book) => book.id === id)
  const books = visible.filter(({ id }) => state.ids.has(id))

  const selectOne = (id: number): void =>
    setState({ ids: new Set([id]), current: id, anchor: id })

  const toggle = (id: number): void => {
    const ids = new Set(books.map((book) => book.id))
    if (!ids.delete(id)) ids.add(id)
    setState({ ids, current: id, anchor: id })
  }

  const selectUpTo = (id: number): void => {
    const indexOf = (wanted: number | null): number =>
      visible.findIndex((book) => book.id === wanted)
    const ends = [indexOf(state.anchor), indexOf(id)].toSorted((a, b) => a - b)
    const range = visible.slice(ends[0], (ends[1] ?? 0) + 1)
    setState({
      ids: new Set(range.map((book) => book.id)),
      current: id,
      anchor: state.anchor,
    })
  }

  return {
    books,
    has: (id) => state.ids.has(id),
    current: isVisible(state.current) ? state.current : null,
    press: (id, { metaKey, shiftKey }) => {
      if (shiftKey && isVisible(state.anchor)) selectUpTo(id)
      else if (metaKey) toggle(id)
      else selectOne(id)
    },
    select: selectOne,
    pressRight: (id) => {
      if (!state.ids.has(id)) selectOne(id)
    },
    moveOff: (leaving) => {
      const last = visible.findLastIndex((book) => leaving.includes(book))
      const next =
        visible[last + 1] ?? visible.findLast((book) => !leaving.includes(book))
      if (next) selectOne(next.id)
    },
    selectAll: () =>
      setState({
        ...state,
        ids: new Set(visible.map((book) => book.id)),
      }),
    clear: () => setState(NOTHING),
  }
}
