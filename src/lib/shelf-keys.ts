import type { KeyboardEvent } from "react"
import type { Book } from "@shared/domain"

import type { Selection } from "@/lib/selection"

/** How many books a row of the grid holds now. The browser decides it from the width.
 * The table has `none` here, which counts as one. */
const columnsOf = (list: Element): number =>
  getComputedStyle(list).gridTemplateColumns.split(" ").length

const stepOf = (key: string, columns: number): number | null => {
  const steps: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -columns,
    ArrowDown: columns,
  }
  return steps[key] ?? null
}

/** The keys of the grid and of the list: the arrows, Enter, ⌘A, Escape and ⌘⌫. */
export const pressShelfKey = (
  event: KeyboardEvent<HTMLElement>,
  books: Book[],
  selection: Selection,
  {
    onOpen,
    onEscape,
    onTrash,
  }: {
    onOpen: () => void
    /** Takes Escape while the details are open. Null while they are not, and then it clears the selection. */
    onEscape: (() => void) | null
    onTrash: (() => void) | null
  },
): void => {
  if (event.defaultPrevented) return
  const list = event.currentTarget
  const step = stepOf(event.key, columnsOf(list))
  if (step !== null && !event.metaKey) {
    event.preventDefault()
    const from = books.findIndex(({ id }) => id === selection.current)
    const to = from < 0 ? 0 : from + step
    // The last row can be short, and then ↓ goes to its last book.
    const isOverShortRow =
      event.key === "ArrowDown" &&
      to >= books.length &&
      Math.floor(from / step) < Math.floor((books.length - 1) / step)
    const next = isOverShortRow ? books.at(-1) : books[to]
    if (!next) return
    selection.press(next.id, event)
    list.querySelector<HTMLElement>(`[data-book="${next.id}"]`)?.focus()
  } else if (event.key === "Enter" && !event.metaKey) {
    event.preventDefault()
    if (selection.current !== null && selection.books.length === 0)
      selection.select(selection.current)
    onOpen()
  } else if (event.key === "a" && event.metaKey) {
    event.preventDefault()
    selection.selectAll()
  } else if (event.key === "Escape") {
    event.preventDefault()
    if (onEscape) onEscape()
    else selection.clear()
  } else if (event.key === "Backspace" && event.metaKey) {
    event.preventDefault()
    onTrash?.()
  }
}
