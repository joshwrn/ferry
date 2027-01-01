import type { Book, Details, Shelf } from "../shared/domain.ts"
import { nameOf, type BookFile, type KindleFile } from "./book-files.ts"
import type { Pair } from "./pairs.ts"

const NO_DETAILS: Details = {
  title: null,
  authors: [],
  series: null,
  description: null,
  publisher: null,
  year: null,
  language: null,
  tags: [],
  isbn: null,
}

const toBook = (
  state: Pair["state"],
  file: BookFile,
  onKindle: KindleFile | null,
): Book => {
  const { id, addedAt, epub, problem } = file
  return {
    id,
    state,
    name: nameOf(file),
    details: epub?.details ?? NO_DETAILS,
    coverKey: epub?.hasCover ? epub.contentsKey : null,
    coverType: epub?.coverType ?? null,
    reading: onKindle?.reading ?? null,
    hasKoreaderDetails: onKindle?.hasKoreaderDetails ?? false,
    addedAt,
    problem,
    lock: epub?.lock ?? null,
  }
}

/** What the window shows. A book that is in both places has the number and the details of the one on the
 * Mac. */
export const buildShelf = (
  pairs: Pair[],
  rest: Omit<Shelf, "books">,
): Shelf => ({
  ...rest,
  books: pairs.map((pair) =>
    toBook(pair.state, pair.library ?? pair.kindle, pair.kindle),
  ),
})
