import { searchTitle } from "./same-book.ts"

/** Goodreads' own search, for the title alone. With the author in it, collections and sequels come before
 * the book. Goodreads does not know every ISBN. */
export const goodreadsSearchFor = (title: string): string => {
  const address = new URL("https://www.goodreads.com/search")
  address.searchParams.set("q", searchTitle(title))
  return address.href
}
