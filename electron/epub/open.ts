import { asEpubError, openArchive, type Archive } from "./archive.ts"
import {
  blankOut,
  findMetadata,
  readPackage,
  type PackageDocument,
} from "./package-document.ts"

/** Why a book cannot be edited, or null when it can. */
export const lockOf = (
  archive: Archive,
  book: PackageDocument,
): string | null => {
  if (book.isDamaged || !findMetadata(blankOut(book.text)))
    return "Its details are damaged, and an edit could lose a chapter."
  if (archive.entries.some((entry) => entry.hasOddName))
    return "Its file names are in an old encoding, and an edit could lose a picture."
  return null
}

/** Opens a book for as long as `use` takes. Throws an `EpubError` when the book is at fault. */
export const withBook = async <TResult>(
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
