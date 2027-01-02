import type { ReactElement } from "react"
import { LibraryIcon, SquareIcon } from "lucide-react"
import type { Activity, Book, KindleStatus } from "@shared/domain"

import { labelOf, progressOf } from "@/lib/activity"
import { countBooks } from "@/lib/count-books"
import { FILTERS, type Filter } from "@/lib/filters"
import { cn } from "@/lib/utils"
import { KindleCorner } from "@/components/kindle-corner"
import { Button } from "@/components/ui/button"

/** The icons go in a narrow window, or Eject would be outside it. */
const ICON = "hidden size-3.5 @min-[54rem]:block"

/** It gives way in a narrow window, or it would run under the Stop button. */
const ActivityText = ({ activity }: { activity: Activity }): ReactElement => {
  const text = `${labelOf(activity)}, ${progressOf(activity)}`
  return (
    <span className="block truncate" title={text}>
      {text}
    </span>
  )
}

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
  filter: Filter | null
  onFilter: (filter: Filter | null) => void
  kindle: KindleStatus
  activity: Activity | null
}): ReactElement => (
  <footer className="@container flex h-9 shrink-0 items-center gap-1 border-t border-border/60 px-6 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
    <span className="mr-2 flex items-center gap-1.5">
      <LibraryIcon className={ICON} />
      {shown === books.length
        ? countBooks(books.length)
        : `${shown.toLocaleString()} of ${countBooks(books.length)}`}
    </span>
    {FILTERS.map((candidate) => {
      const count = books.filter(candidate.accepts).length
      if (count === 0) return null
      const isOn = filter === candidate
      return (
        <button
          key={candidate.label}
          type="button"
          aria-pressed={isOn}
          onClick={() => onFilter(isOn ? null : candidate)}
          className={cn(
            "flex items-center gap-1.5 rounded-full px-2.5 py-1 hover:text-foreground",
            isOn && "bg-foreground/10 text-foreground",
          )}
        >
          <candidate.icon className={ICON} />
          {count.toLocaleString()} {candidate.label}
        </button>
      )
    })}
    {selected > 1 && (
      <span className="ml-2">{selected.toLocaleString()} selected</span>
    )}
    <span role="status" className="ml-auto min-w-0 pl-3">
      {activity ? (
        <ActivityText activity={activity} />
      ) : (
        <KindleCorner kindle={kindle} />
      )}
    </span>
    {/* The Sync button is the Stop of a send. */}
    {activity && activity.task !== "send" && (
      <Button
        variant="ghost"
        size="xs"
        className="-mr-2.5"
        onClick={() => void window.api.stop(activity.task)}
      >
        <SquareIcon className="size-3 fill-current" />
        Stop
      </Button>
    )}
  </footer>
)
