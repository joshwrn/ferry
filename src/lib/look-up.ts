import { useState } from "react"
import { useQueries, type UseQueryResult } from "@tanstack/react-query"
import {
  LOOK_UP_WAYS,
  type Book,
  type FoundCover,
  type FoundDetails,
} from "@shared/domain"

import {
  valuesOf,
  type Changes,
  type DetailsValues,
} from "@/lib/details-values"
import type { Search } from "@/lib/found-covers"
import { languageName } from "@/lib/languages"

type Field = {
  label: string
  names: (keyof DetailsValues)[]
  textOf: (values: DetailsValues) => string
}

const field = (label: string, name: keyof DetailsValues): Field => ({
  label,
  names: [name],
  textOf: (values) => values[name],
})

const FIELDS: Field[] = [
  field("Title", "title"),
  field("Authors", "authors"),
  {
    label: "Series",
    names: ["series", "seriesNumber"],
    textOf: ({ series, seriesNumber }) => `${series} ${seriesNumber}`.trim(),
  },
  field("Description", "description"),
  field("Publisher", "publisher"),
  field("Year", "year"),
  {
    label: "Language",
    names: ["language"],
    textOf: ({ language }) => language && languageName(language),
  },
  field("Tags", "tags"),
]

/** A detail that a search found, beside the one that the book has. */
export type Finding = {
  label: string
  /** Empty is what the book does not have. */
  now: string
  found: string
  /** What goes in the form when the user takes it. */
  values: Changes
}

/** What is new in what was found. */
const compare = (now: DetailsValues, found: DetailsValues): Finding[] =>
  FIELDS.map(({ label, names, textOf }) => ({
    label,
    now: textOf(now),
    found: textOf(found),
    values: Object.fromEntries(names.map((name) => [name, found[name]])),
  })).filter(({ now, found }) => found !== "" && found !== now)

/** An edition that a search found. */
export type Match = {
  id: string
  title: string
  authors: string
  /** What tells it from another edition of the same book. */
  edition: string
  findings: Finding[]
  cover: FoundCover | null
}

const readMatch = (now: DetailsValues, found: FoundDetails): Match => {
  const values = valuesOf(found)
  const { title, authors, publisher, year, language } = values
  return {
    id: found.id,
    title: title || "No title",
    authors,
    // The publisher goes last, because a long one is cut off.
    edition: [year, language && languageName(language), publisher]
      .filter(Boolean)
      .join(" · "),
    findings: compare(now, values),
    cover: found.cover,
  }
}

/** The match by the ISBN goes first, whenever it comes. */
const withoutDoubles = (ways: UseQueryResult<Match[]>[]): Search<Match> => {
  const matches = ways.flatMap(({ data }) => data ?? [])
  return {
    results: matches.filter(
      ({ id }, index) =>
        matches.findIndex((match) => match.id === id) === index,
    ),
    isFetching: ways.some(({ isFetching }) => isFetching),
    error:
      matches.length === 0
        ? (ways.find(({ isError }) => isError)?.error ?? null)
        : null,
    retry: () => {
      for (const way of ways) if (way.isError) void way.refetch()
    },
  }
}

/** Searches for a book on the internet. */
export const useMatches = (book: Book): Search<Match> =>
  useQueries({
    queries: LOOK_UP_WAYS.map((way) => ({
      queryKey: ["matches", book.id, way],
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        signal.addEventListener("abort", () => void window.api.stop("lookUp"))
        const found = await window.api.lookUp(book.id, way)
        return found.map((each) => readMatch(valuesOf(book), each))
      },
      enabled: way === "title" || book.details.isbn !== null,
      // Each time the user asks is a new search.
      gcTime: 0,
    })),
    combine: withoutDoubles,
  })

/** Whether a search found a book with another title by somebody else. */
export const isOtherBook = (findings: Finding[]): boolean =>
  ["Title", "Authors"].every((label) =>
    findings.some((finding) => finding.label === label && finding.now !== ""),
  )

export type LookUp = {
  /** The book that the search is for, while it is the one that is open. */
  book: Book | undefined
  isOpen: boolean
  open: (id: number) => void
  close: () => void
}

/** The search for one of these books. What it finds goes in the form of that book, so it ends when the user
 * is no longer at it. */
export const useLookUp = (books: Book[]): LookUp => {
  const [id, setId] = useState<number | null>(null)
  const [isOpen, setOpen] = useState(false)
  const book = books.find((other) => other.id === id)
  if (isOpen && !book) setOpen(false)
  return {
    // Also while the dialog fades out.
    book,
    isOpen: isOpen && book !== undefined,
    open: (next) => {
      setId(next)
      setOpen(true)
    },
    close: () => setOpen(false),
  }
}
