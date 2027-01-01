import { rm, stat } from "node:fs/promises"
import path from "node:path"

import type { Book } from "../shared/domain.ts"
import { EpubError, readEpub, type Epub } from "./epub/index.ts"
import { canonical, isDiskGone, walk } from "./files.ts"
import { CALIBRE_DATABASE } from "./folders.ts"

/** An EPUB that a scan found. */
export type BookFile = {
  /** The page names a book by this number, and never by a path. */
  id: number
  path: string
  size: number
  modifiedAt: number
  addedAt: number
  /** Null when the book cannot be read, and then `problem` says why. */
  epub: Epub | null
  problem: string | null
}

/** What the app calls a book: its title, or the file name of a book without one. */
export const nameOf = ({ epub, path: file }: BookFile): string =>
  epub?.details.title ?? path.parse(file).name

/** An EPUB on the Kindle, with what KOReader says about it. */
export type KindleFile = BookFile & Pick<Book, "reading" | "hasKoreaderDetails">

let lastId = 0

/** A number that no file had before, on the Mac or on the Kindle. */
export const nextId = (): number => ++lastId

/** The formats that the app takes, the best first. It reads only EPUB, and calibre converts the others
 * to it. */
export const BOOK_FORMATS = [
  "epub",
  "azw3",
  "mobi",
  "azw",
  "prc",
  "docx",
  "odt",
  "fb2",
  "rtf",
  "lit",
]

/** The place of a file in `BOOK_FORMATS`, or -1 when it is no book. */
export const rankOf = (name: string): number =>
  BOOK_FORMATS.indexOf(path.extname(name).slice(1).toLowerCase())

export const isEpubName = (name: string): boolean => rankOf(name) === 0

/** How many books are open at once. */
const READERS = 8

const readBook = async (
  bookPath: string,
): Promise<Pick<BookFile, "epub" | "problem">> => {
  try {
    return { epub: await readEpub(bookPath), problem: null }
  } catch (error) {
    if (error instanceof EpubError)
      return { epub: null, problem: error.message }
    if (isDiskGone(error)) throw error
    return { epub: null, problem: "The disk could not read this file." }
  }
}

/** Does a few at a time, and gives the results in the order of the items. */
export const mapInOrder = async <TItem, TResult>(
  items: TItem[],
  map: (item: TItem) => Promise<TResult>,
): Promise<TResult[]> => {
  const results: TResult[] = new Array(items.length)
  const queue = items.entries()
  const work = async (): Promise<void> => {
    for (const [index, item] of queue) results[index] = await map(item)
  }
  await Promise.all(Array.from({ length: READERS }, work))
  return results
}

/** When a book came in. An edit replaces the file, so the age of its folder tells. At the top of the
 * Library the file has only its own. */
const findAddedAt = async (
  bookPath: string,
  root: string,
  fileBirth: number,
): Promise<number> => {
  const folder = path.dirname(bookPath)
  if (folder === root) return fileBirth
  return (await stat(folder).catch(() => null))?.birthtimeMs ?? fileBirth
}

/** Finds what was known about a path. Another case, or another form of an accent, is the same file, but
 * not on a disk that has both: then each keeps its own number. */
const matchKnown = (
  known: BookFile[],
  paths: string[],
): ((bookPath: string) => BookFile | undefined) => {
  const present = new Set(paths)
  const byPath = new Map(known.map((file) => [file.path, file]))
  const byName = new Map(
    known
      .filter((file) => !present.has(file.path))
      .map((file) => [canonical(file.path), file]),
  )
  return (bookPath) => {
    const exact = byPath.get(bookPath)
    if (exact) return exact
    const name = canonical(bookPath)
    const same = byName.get(name)
    byName.delete(name)
    return same
  }
}

/** Fails when a file is no longer the one that the scan saw. A job can take minutes, and Finder does not
 * wait for it. */
export const assertUnchanged = async (
  file: Pick<BookFile, "path" | "size" | "modifiedAt">,
): Promise<void> => {
  const { size, mtimeMs } = await stat(file.path)
  if (size !== file.size || mtimeMs !== file.modifiedAt)
    throw new Error(`${path.basename(file.path)} has just changed.`)
}

/** Every book under a folder. A file that `known` already has keeps its number, and is not read again
 * while its size and time are the same. */
export const scanBooks = async (
  root: string,
  known: BookFile[],
): Promise<BookFile[]> => {
  const { files, drafts } = await walk(
    root,
    (entries) =>
      !entries.some(
        (entry) => entry.isFile() && entry.name === CALIBRE_DATABASE,
      ),
  )
  // One that stays does no harm, and the next scan tries again.
  for (const draft of drafts) await rm(draft, { force: true }).catch(() => {})

  const paths = files.filter((file) => isEpubName(file))
  const findKnown = matchKnown(known, paths)

  const books = await mapInOrder(paths, async (bookPath) => {
    const found = await stat(bookPath).catch(() => null)
    // It was moved away during the scan, and the watcher asks for another one.
    if (!found) return null
    const { size, mtimeMs, birthtimeMs } = found
    const before = findKnown(bookPath)
    const isSame =
      before?.epub && before.size === size && before.modifiedAt === mtimeMs
    const { epub, problem } = isSame ? before : await readBook(bookPath)
    return {
      id: before?.id ?? nextId(),
      path: bookPath,
      size,
      modifiedAt: mtimeMs,
      addedAt: await findAddedAt(bookPath, root, birthtimeMs),
      epub,
      problem,
    }
  })
  return books.filter((book) => book !== null)
}
