import type { ReactElement } from "react"
import type { Activity, Book, BookState, KindleStatus } from "@shared/domain"

import { countBooks } from "@/lib/count-books"
import { cn } from "@/lib/utils"
import { KindleCorner } from "@/components/kindle-corner"

/** How far main is with what it does: "3 of 20". */
export const progressOf = ({ done, total }: Activity): string =>
  `${Math.min(done + 1, total).toLocaleString()} of ${total.toLocaleString()}`

/** The states that the status bar counts, and can show alone. */
export type StateFilter = Extract<BookState, "missing" | "onlyOnKindle">

const FILTERS: { state: StateFilter; label: string }[] = [
  { state: "missing", label: "not on Kindle" },
  { state: "onlyOnKindle", label: "only on Kindle" },
]

export const StatusBar = ({
  books,
  shown,
  selected,
  filter,
  onFilter,
  kindle,
  activity,
}: {
  books: Book[]
  shown: number
  selected: number
  filter: StateFilter | null
  onFilter: (filter: StateFilter | null) => void
  kindle: KindleStatus
  activity: Activity | null
}): ReactElement => (
  <footer className="flex h-9 shrink-0 items-center gap-1 border-t border-border/60 px-6 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
    <span className="mr-2">
      {shown === books.length
        ? countBooks(books.length)
        : `${shown.toLocaleString()} of ${countBooks(books.length)}`}
    </span>
    {FILTERS.map(({ state, label }) => {
      const count = books.filter((book) => book.state === state).length
      if (count === 0) return null
      const isOn = filter === state
      return (
        <button
          key={state}
          type="button"
          aria-pressed={isOn}
          onClick={() => onFilter(isOn ? null : state)}
          className={cn(
            "rounded-md px-2 py-1 hover:text-foreground",
            isOn && "bg-foreground/10 text-foreground",
          )}
        >
          {count.toLocaleString()} {label}
        </button>
      )
    })}
    {selected > 1 && (
      <span className="ml-2">{selected.toLocaleString()} selected</span>
    )}
    <span role="status" className="ml-auto min-w-0 pl-3">
      {activity ? (
        `${activity.label}, ${progressOf(activity)}`
      ) : (
        <KindleCorner kindle={kindle} />
      )}
    </span>
  </footer>
)
