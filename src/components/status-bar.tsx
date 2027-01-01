import type { ReactElement } from "react"

import type { Activity } from "@shared/domain"

import { countBooks } from "@/lib/count-books"

/** How far main is with what it does: "3 of 20". */
export const progressOf = ({ done, total }: Activity): string =>
  `${Math.min(done + 1, total)} of ${total}`

export const StatusBar = ({
  total,
  shown,
  selected,
  activity,
}: {
  total: number
  shown: number
  selected: number
  activity: Activity | null
}): ReactElement => (
  <footer className="flex h-9 shrink-0 items-center gap-3 border-t border-border/60 px-6 text-xs text-muted-foreground tabular-nums">
    <span>
      {shown === total ? countBooks(total) : `${shown} of ${countBooks(total)}`}
    </span>
    {selected > 1 && <span>{selected} selected</span>}
    <span role="status" className="ml-auto">
      {activity && `${activity.label}, ${progressOf(activity)}`}
    </span>
  </footer>
)
