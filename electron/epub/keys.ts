import { createHash } from "node:crypto"

import type { Archive } from "./archive.ts"
import {
  attribute,
  elementsNamed,
  isImage,
  type PackageDocument,
} from "./package-document.ts"

type Print = [crc32: number, size: number]

const hash = (value: unknown): string =>
  createHash("sha1").update(JSON.stringify(value)).digest("hex")

/** Of every file in the EPUB. Any edit changes it. */
export const contentsKey = (archive: Archive): string =>
  hash(
    archive.entries
      .map(({ name, crc32, size }) => [name, crc32, size] as const)
      .toSorted(([a], [b]) => (a < b ? -1 : Number(a > b))),
  )

/** Of the chapters in their order, and of the pictures without the cover. An edit of the details or the
 * cover leaves it as it is. The pictures are in it because two comics can have the same pages.
 *
 * Null when the book cannot be compared safely, and then it matches no other book. */
export const textKey = (
  archive: Archive,
  book: PackageDocument,
): string | null => {
  if (book.isDamaged) return null
  const printOf = (path: string | undefined): Print | null => {
    const entry = path === undefined ? undefined : archive.find(path)
    return entry ? [entry.crc32, entry.size] : null
  }

  const pathById = new Map(book.items.map(({ id, path }) => [id, path]))
  const spine = elementsNamed(book.root, "spine")[0]
  const chapters = spine
    ? elementsNamed(spine, "itemref").map((itemref) =>
        printOf(pathById.get(attribute(itemref, "idref"))),
      )
    : []
  const pictures = book.items
    .filter((item) => isImage(item) && item.path !== book.cover?.path)
    .map(({ path }) => printOf(path))

  if (chapters.length === 0) return null
  if (chapters.includes(null) || pictures.includes(null)) return null
  const sorted = (pictures as Print[]).toSorted(
    (a, b) => a[0] - b[0] || a[1] - b[1],
  )
  return hash([chapters, sorted])
}
