import type { Book } from "@shared/domain"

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
const lastNameOf = ({ details }: Book): string =>
  details.authors[0]?.split(" ").at(-1) ?? "\uffff"

const titleKey = ({ name }: Book): string => name.replace(/^(the|an?) /i, "")

export const compareTitles = (a: Book, b: Book): number =>
  compare(titleKey(a), titleKey(b))

export const compareAuthors = (a: Book, b: Book): number =>
  compare(lastNameOf(a), lastNameOf(b)) ||
  compare(a.details.authors[0] ?? "", b.details.authors[0] ?? "")

/** One author's books are together, and each series is in its order. Books that are equal in another
 * order stay in this one. */
export const shelve = (books: Book[]): Book[] =>
  books.toSorted(
    (a, b) =>
      compareAuthors(a, b) ||
      compare(a.details.series?.name ?? "", b.details.series?.name ?? "") ||
      (a.details.series?.number ?? 0) - (b.details.series?.number ?? 0) ||
      compareTitles(a, b),
  )
