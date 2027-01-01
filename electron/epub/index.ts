import type { CoverType, Details } from "../../shared/domain.ts"
import { EpubError } from "./archive.ts"
import { readDetails } from "./details.ts"
import { contentsKey, textKey } from "./keys.ts"
import { lockOf, withBook } from "./open.ts"
import { parsePackage } from "./package-document.ts"
import { coverTypeOf } from "./write.ts"

export { EpubError } from "./archive.ts"
export { writeEpub } from "./write.ts"

const MAX_COVER_SIZE = 30 * 2 ** 20

export type Epub = {
  details: Details
  hasCover: boolean
  /** The type that a new cover must have, or null for a kind that the app cannot replace. */
  coverType: CoverType | null
  textKey: string | null
  contentsKey: string
  /** Why the book cannot be edited. */
  lock: string | null
}

/** Reads what the app needs to know about a book, without unpacking it. Throws an `EpubError` when the
 * book is at fault. */
export const readEpub = (path: string): Promise<Epub> =>
  withBook(path, (archive, book) => ({
    details: readDetails(book),
    hasCover:
      book.cover !== null && archive.find(book.cover.path) !== undefined,
    coverType: coverTypeOf(book),
    textKey: textKey(archive, book),
    contentsKey: contentsKey(archive),
    lock: lockOf(archive, book),
  }))

/** Reads the details from a package document that is in no book. */
export const readOpf = (text: string): Details =>
  readDetails(parsePackage(text, ""))

export type Cover = { bytes: Buffer; type: string }

export const readCover = (path: string): Promise<Cover> =>
  withBook(path, async (archive, book) => {
    const entry = book.cover && archive.find(book.cover.path)
    if (!book.cover || !entry) throw new EpubError("The book has no cover.")
    return {
      bytes: await archive.read(entry, MAX_COVER_SIZE),
      type: book.cover.type,
    }
  })
