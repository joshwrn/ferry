/** Lower case, without accents and signs. */
const simplify = (text: string): string =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replaceAll("&", " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim() || text.trim()

/** A title without what stands in brackets, such as "(Annotated)". */
export const searchTitle = (title: string): string =>
  title
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/\s+/g, " ")
    .trim() || title

const readTitle = (title: string): { main: string; full: string } => {
  const text = searchTitle(title)
  const [main = text] = text.split(/[:;]| [-–—] /)
  const simple = (part: string): string =>
    simplify(part).replace(/^(the|an?) /, "")
  return { main: simple(main), full: simple(text) }
}

/** The words of a name. An initial would match many other authors. */
const wordsOf = (name: string): string[] =>
  simplify(name)
    .split(" ")
    .filter((word) => !/^[a-z]$/.test(word))

type Title = { title: string; author: string }

/** How much a book on a website is like the one that was searched for. Null is another book. */
const compare = (
  query: { title: string; authors: string[] },
  found: Title,
): "sure" | "maybe" | null => {
  const wanted = readTitle(query.title)
  const title = readTitle(found.title)
  if (wanted.main !== title.main) return null
  // Two books of one series can differ only in what comes after the colon.
  const hasBothParts = wanted.full !== wanted.main && title.full !== title.main
  const isLonger =
    wanted.full.startsWith(title.full) || title.full.startsWith(wanted.full)
  if (hasBothParts && !isLonger) return null

  const names = wordsOf(found.author)
  const authors = query.authors.map(wordsOf)
  const has = (word: string): boolean => names.includes(word)
  if (authors.length > 0 && !authors.flat().some(has)) return null
  const isSameAuthor =
    authors.length === 0 || authors.some((words) => words.every(has))
  const isSameTitle = wanted.full === title.full
  // Such as a sequel that the son of the author wrote.
  if (!isSameAuthor && !isSameTitle) return null
  return isSameAuthor && isSameTitle ? "sure" : "maybe"
}

/** The books that can be the one that was searched for. A site also gives others by the same author, and
 * books about this one. */
export const bestFirst = <TBook extends Title>(
  query: { title: string; authors: string[] },
  books: TBook[],
): (TBook & { isSure: boolean })[] => {
  const likely = books.flatMap((book) => {
    const likeness = compare(query, book)
    return likeness ? [{ ...book, isSure: likeness === "sure" }] : []
  })
  return likely.toSorted((a, b) => Number(b.isSure) - Number(a.isSure))
}
