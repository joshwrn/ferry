import type { Details } from "../../shared/domain.ts"
import { asEpubError, EpubError, openArchive, type Archive } from "./archive.ts"
import { readDetails } from "./details.ts"
import { contentsKey, textKey } from "./keys.ts"
import {
  blankOut,
  findMetadata,
  readPackage,
  type PackageDocument,
} from "./package-document.ts"

export { EpubError } from "./archive.ts"

const MAX_COVER_SIZE = 30 * 2 ** 20

export type Epub = {
  details: Details
  hasCover: boolean
  textKey: string | null
  contentsKey: string
  /** Why the book cannot be edited. */
  lock: string | null
}

const lockOf = (archive: Archive, book: PackageDocument): string | null => {
  if (book.isDamaged || !findMetadata(blankOut(book.text)))
    return "Its details are damaged, and an edit could lose a chapter."
  if (archive.entries.some((entry) => entry.hasOddName))
    return "Its file names are in an old encoding, and an edit could lose a picture."
  return null
}

const withBook = async <TResult>(
  path: string,
  use: (archive: Archive, book: PackageDocument) => TResult | Promise<TResult>,
): Promise<TResult> => {
  try {
    const archive = await openArchive(path)
    try {
      return await use(archive, await readPackage(archive))
    } finally {
      archive.close()
    }
  } catch (error) {
    throw asEpubError(error)
  }
}

/** Reads what the app needs to know about a book, without unpacking it. Throws an `EpubError` when the
 * book is at fault. */
export const readEpub = (path: string): Promise<Epub> =>
  withBook(path, (archive, book) => ({
    details: readDetails(book),
    hasCover:
      book.cover !== null && archive.find(book.cover.path) !== undefined,
    textKey: textKey(archive, book),
    contentsKey: contentsKey(archive),
    lock: lockOf(archive, book),
  }))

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
