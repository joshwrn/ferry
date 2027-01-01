import { useState } from "react"
import { useQuery, type UseQueryResult } from "@tanstack/react-query"
import type { Book } from "@shared/domain"

import {
  valuesOf,
  type Changes,
  type DetailsValues,
} from "@/lib/details-values"
import { fitCover } from "@/lib/fit-cover"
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
  field("Cover", "cover"),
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
  /** As text, or as the address of a picture. Empty is what the book does not have. */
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

const coverFor = async (
  { coverType }: Book,
  cover: Uint8Array | null,
): Promise<string> => {
  if (!cover || !coverType) return ""
  // A picture that cannot be read is no reason to hide the rest.
  return fitCover(new File([new Uint8Array(cover)], "cover"), coverType).catch(
    () => "",
  )
}

/** Searches for a book on the internet. Null when there is none like it. */
export const useFindings = (book: Book): UseQueryResult<Finding[] | null> =>
  useQuery({
    queryKey: ["findings", book.id],
    queryFn: async ({ signal }) => {
      signal.addEventListener("abort", () => void window.api.stop("lookUp"))
      const found = await window.api.lookUp(book.id)
      if (!found) return null
      const now = valuesOf(book)
      const ownCover = book.coverKey ? `cover://thumb/${book.coverKey}` : ""
      return compare(
        { ...now, cover: ownCover },
        { ...valuesOf(found), cover: await coverFor(book, found.cover) },
      )
    },
    // Each time the user asks is a new search.
    gcTime: 0,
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
