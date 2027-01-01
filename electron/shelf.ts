import path from "node:path"

import type { Book, Details, KindleStatus, Shelf } from "../shared/domain.ts"
import type { BookFile } from "./book-files.ts"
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
  { id, path: file, addedAt, epub, problem }: BookFile,
): Book => {
  const details = epub?.details ?? NO_DETAILS
  return {
    id,
    state,
    name: details.title ?? path.parse(file).name,
    details,
    coverKey: epub?.hasCover ? epub.contentsKey : null,
    addedAt,
    problem,
    lock: epub?.lock ?? null,
  }
}

/** What the window shows. A book that is in both places has the number and the details of the one on the
 * Mac. */
export const buildShelf = (
  pairs: Pair[],
  library: Pick<Shelf, "libraryFolder" | "libraryProblem">,
  kindle: KindleStatus,
): Shelf => ({
  ...library,
  kindle,
  books: pairs.flatMap((pair) => {
    const file = pair.library ?? pair.kindle
    return file ? [toBook(pair.state, file)] : []
  }),
})
