import type { Book } from "@shared/domain"

export type Filter = { label: string; accepts: (book: Book) => boolean }

/** What the status bar counts, and can show alone. */
export const FILTERS: Filter[] = [
  { label: "not on Kindle", accepts: ({ state }) => state === "missing" },
  {
    label: "only on Kindle",
    accepts: ({ state }) => state === "onlyOnKindle",
  },
  { label: "reading", accepts: ({ reading }) => reading?.status === "reading" },
  {
    label: "finished",
    accepts: ({ reading }) => reading?.status === "finished",
  },
]
