import type { ReactElement } from "react"

import { Skeleton } from "@/components/ui/skeleton"

/** Stands where the covers will be while main reads the books for the first time. */
export const ShelfSkeleton = (): ReactElement => (
  <div
    aria-hidden="true"
    className="grid min-h-0 flex-1 animate-in grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] content-start gap-x-6 gap-y-7 overflow-hidden px-6 pt-2 delay-200 duration-300 fade-in-0 fill-mode-backwards"
  >
    {Array.from({ length: 24 }, (_, index) => (
      <span key={index} className="flex flex-col gap-2.5">
        <Skeleton className="aspect-2/3 w-full rounded-md" />
        <Skeleton className="h-4 w-4/5" />
      </span>
    ))}
  </div>
)
