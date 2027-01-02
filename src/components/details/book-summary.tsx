import type { ReactElement } from "react"
import type { Book } from "@shared/domain"

import { describeStatus, describeTimes } from "@/lib/describe-reading"

/** How far the book is read. */
export const BookSummary = ({
  book: { reading },
}: {
  book: Book
}): ReactElement | null => {
  if (!reading) return null
  const times = describeTimes(reading)
  return (
    <div className="flex flex-col gap-0.5 text-xs text-muted-foreground tabular-nums">
      <p className="font-medium text-foreground">{describeStatus(reading)}</p>
      {times && <p>{times}</p>}
    </div>
  )
}
