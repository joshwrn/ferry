import type { ReactElement } from "react"
import {
  CircleDashedIcon,
  RefreshCwIcon,
  TabletIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import type { Book, BookState } from "@shared/domain"

import { cn } from "@/lib/utils"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

type Mark = { icon: LucideIcon; label: string }

/** How a book is on the Kindle. Null is what the app cannot say. */
export const KINDLE_TEXTS: Record<BookState, string | null> = {
  unknown: null,
  unreadable: null,
  synced: "On your Kindle",
  otherEdition: "Another edition is on your Kindle",
  missing: "Not on your Kindle",
  changed: "Changed since the last Sync",
  onlyOnKindle: "Only on your Kindle",
}

/** What the corner of a cover says about the Kindle. A book that is fine there says nothing. */
const KINDLE_ICONS: Partial<Record<BookState, LucideIcon>> = {
  missing: CircleDashedIcon,
  changed: RefreshCwIcon,
  onlyOnKindle: TabletIcon,
}

export const marksOf = ({ state, problem }: Book): Mark[] => {
  const icon = KINDLE_ICONS[state]
  return [
    ...(problem ? [{ icon: TriangleAlertIcon, label: problem }] : []),
    ...(icon ? [{ icon, label: KINDLE_TEXTS[state] ?? "" }] : []),
  ]
}

/** An icon with a tooltip. A cover can have any colour, so there it brings its own ground. */
export const MarkIcon = ({
  mark: { icon: Icon, label },
  isOnCover,
}: {
  mark: Mark
  isOnCover: boolean
}): ReactElement => (
  <Tooltip>
    <TooltipTrigger
      render={
        <span
          role="img"
          aria-label={label}
          className={cn(
            "flex size-6 items-center justify-center rounded-full",
            isOnCover
              ? "bg-black/60 text-white backdrop-blur-sm"
              : "text-muted-foreground",
          )}
        />
      }
    >
      <Icon className="size-3.5" />
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
)

/** What is not as it should be with a book. */
export const BookMarks = ({
  book,
  isOnCover = false,
  className,
}: {
  book: Book
  isOnCover?: boolean
  className?: string
}): ReactElement => (
  <span className={cn("flex gap-1", className)}>
    <AnimatePresence initial={false}>
      {marksOf(book).map((mark) => (
        <motion.span
          key={mark.label}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="flex"
        >
          <MarkIcon mark={mark} isOnCover={isOnCover} />
        </motion.span>
      ))}
    </AnimatePresence>
  </span>
)
