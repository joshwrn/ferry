import {
  BookCheckIcon,
  BookOpenIcon,
  CircleDashedIcon,
  TabletIcon,
  type LucideIcon,
} from "lucide-react"
import type { Book } from "@shared/domain"

export type Filter = {
  label: string
  icon: LucideIcon
  accepts: (book: Book) => boolean
}

/** What the status bar counts, and can show alone. */
export const FILTERS: Filter[] = [
  {
    label: "not on Kindle",
    icon: CircleDashedIcon,
    accepts: ({ state }) => state === "missing",
  },
  {
    label: "only on Kindle",
    icon: TabletIcon,
    accepts: ({ state }) => state === "onlyOnKindle",
  },
  {
    label: "reading",
    icon: BookOpenIcon,
    accepts: ({ reading }) => reading?.status === "reading",
  },
  {
    label: "finished",
    icon: BookCheckIcon,
    accepts: ({ reading }) => reading?.status === "finished",
  },
]
