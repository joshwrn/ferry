import path from "node:path"

import type { Book, Details, Shelf } from "../shared/domain.ts"
import type { BookFile } from "./book-files.ts"
import { displayPath } from "./folders.ts"
import type { Library } from "./library.ts"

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

const toBook = ({ id, path: file, addedAt, epub, problem }: BookFile): Book => {
  const details = epub?.details ?? NO_DETAILS
  return {
    id,
    name: details.title ?? path.parse(file).name,
    details,
    coverKey: epub?.hasCover ? epub.contentsKey : null,
    addedAt,
    problem,
    lock: epub?.lock ?? null,
  }
}

/** What the window shows. */
export const buildShelf = (library: Library | null, home: string): Shelf => ({
  libraryFolder: library && displayPath(library.folder, home),
  libraryProblem: library?.problem ?? null,
  books: library?.files.map(toBook) ?? [],
})
