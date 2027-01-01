import type { Book } from "@shared/domain"

export const SORTS = ["author", "title", "added", "read"] as const

export type Sort = (typeof SORTS)[number]

const plain = (text: string): string =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()

const searchText = ({ name, details }: Book): string =>
  plain(
    [
      name,
      ...details.authors,
      details.series?.name ?? "",
      ...details.tags,
    ].join(" "),
  )

/** The books in which every word of the query occurs, without regard to case or accents. */
export const searchBooks = (books: Book[], query: string): Book[] => {
  const words = plain(query).split(/\s+/).filter(Boolean)
  return books.filter((book) => {
    const text = searchText(book)
    return words.every((word) => text.includes(word))
  })
}

const { compare } = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
})

/** The last word of the first author. The sort name in an EPUB is too often wrong to be used. A book
 * without an author comes last. */
const authorKey = ({ details }: Book): string =>
  details.authors[0]?.split(" ").at(-1) ?? "\uffff"

const titleKey = ({ name }: Book): string => name.replace(/^(the|an?) /i, "")

const byTitle = (a: Book, b: Book): number => compare(titleKey(a), titleKey(b))

/** One author's books are together, and each series is in its order. */
const byAuthor = (a: Book, b: Book): number =>
  compare(authorKey(a), authorKey(b)) ||
  compare(a.details.authors[0] ?? "", b.details.authors[0] ?? "") ||
  compare(a.details.series?.name ?? "", b.details.series?.name ?? "") ||
  (a.details.series?.number ?? 0) - (b.details.series?.number ?? 0) ||
  byTitle(a, b)

/** A book that was never read comes last. */
const lastReadAt = ({ reading }: Book): number => reading?.lastReadAt ?? 0

const COMPARE: Record<Sort, (a: Book, b: Book) => number> = {
  author: byAuthor,
  title: byTitle,
  added: (a, b) => b.addedAt - a.addedAt || byTitle(a, b),
  read: (a, b) => lastReadAt(b) - lastReadAt(a) || byTitle(a, b),
}

export const sortBooks = (books: Book[], sort: Sort): Book[] =>
  books.toSorted(COMPARE[sort])
