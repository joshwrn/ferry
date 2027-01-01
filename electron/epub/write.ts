import { createWriteStream } from "node:fs"
import { posix } from "node:path"
import { pipeline } from "node:stream/promises"
import { isDeepStrictEqual } from "node:util"
import { crc32 } from "node:zlib"

import yazl from "yazl"

import {
  COVER_TYPES,
  type CoverType,
  type Details,
  type Edit,
} from "../../shared/domain.ts"
import { EpubError, type Archive } from "./archive.ts"
import { readDetails } from "./details.ts"
import { editMetadata } from "./edit-metadata.ts"
import { textKey } from "./keys.ts"
import { lockOf, withBook } from "./open.ts"
import {
  blankOut,
  findMetadata,
  type PackageDocument,
} from "./package-document.ts"
import { tidyDetails } from "./tidy.ts"

/** yazl takes no larger one. */
const MAX_FILE_SIZE = 2 ** 30 - 1

const NEW_COVER_TYPE: CoverType = "image/jpeg"

/** The type that a new cover of this book must have. Null is for a cover that the app cannot replace, such
 * as a GIF. */
export const coverTypeOf = ({ cover }: PackageDocument): CoverType | null => {
  if (!cover) return NEW_COVER_TYPE
  const type = cover.type === "image/jpg" ? "image/jpeg" : cover.type
  return COVER_TYPES.find((other) => other === type) ?? null
}

type CoverPlace = {
  /** Of its item. A few books have items without one. */
  id: string | null
  /** Its name in the ZIP. */
  path: string
  /** The `<item>` to add to the manifest, or nothing when the book has one. */
  newItem: string
}

/** Where the cover of a book goes. A page for it is never added, because that would move every reading
 * position. */
const placeCover = (archive: Archive, book: PackageDocument): CoverPlace => {
  const freeName = (
    name: string,
    isTaken: (name: string) => boolean,
  ): string => {
    let free = name
    for (let number = 2; isTaken(free); number += 1) free = `${name}-${number}`
    return free
  }

  if (book.cover)
    return { id: book.cover.id, path: book.cover.path, newItem: "" }

  const names = new Set(archive.entries.map(({ name }) => name.toLowerCase()))
  const pathOf = (stem: string): string =>
    posix.join(posix.dirname(book.path), `${stem}.jpg`)
  const stem = freeName("cover", (name) =>
    names.has(pathOf(name).toLowerCase()),
  )
  const id = freeName("cover-image", (name) => book.text.includes(name))
  const prefix = /<((?:[\w-]+:)?)manifest\b/.exec(blankOut(book.text))?.[1]
  const properties = book.isEpub3 ? ' properties="cover-image"' : ""
  return {
    id,
    path: pathOf(stem),
    newItem: `<${prefix}item id="${id}" href="${stem}.jpg" media-type="${NEW_COVER_TYPE}"${properties}/>`,
  }
}

const insertItem = (opf: string, item: string): string => {
  if (!item) return opf
  const end = [...blankOut(opf).matchAll(/<\/(?:[\w-]+:)?manifest\s*>/g)].at(-1)
  if (!end) throw new EpubError("The book has no list of its files.")
  return opf.slice(0, end.index) + item + opf.slice(end.index)
}

/** Splits the text of an OPF at its `<metadata>`. */
const splitOpf = (text: string): { before: string; after: string } => {
  const place = findMetadata(blankOut(text))
  if (!place) throw new EpubError("The details of this book are damaged.")
  return { before: text.slice(0, place.start), after: text.slice(place.end) }
}

const ENCODING = /^(\s*<\?xml[^>]*encoding\s*=\s*["'])[\w-]+/

/** What is written is always UTF-8. */
const asUtf8 = (opf: string): string => opf.replace(ENCODING, "$1utf-8")

const writeArchive = async (
  archive: Archive,
  target: string,
  replaced: Map<string, Buffer>,
): Promise<void> => {
  const zip = new yazl.ZipFile()
  const entries = archive.entries.toSorted(
    (a, b) => Number(b.name === "mimetype") - Number(a.name === "mimetype"),
  )
  for (const entry of entries) {
    const { name, zipEntry } = entry
    const time = {
      mtime: zipEntry.getLastModDate(),
      // The other way to write it fails on a date before 1970, where nothing can catch it.
      forceDosTimestamp: true,
    }
    if (name.endsWith("/")) {
      zip.addEmptyDirectory(name, time)
      continue
    }
    const bytes =
      replaced.get(name) ?? (await archive.read(entry, MAX_FILE_SIZE))
    zip.addBuffer(bytes, name, {
      ...time,
      compress: zipEntry.compressionMethod !== 0 && name !== "mimetype",
    })
  }
  for (const [name, bytes] of replaced)
    if (!archive.find(name)) zip.addBuffer(bytes, name, { compress: false })
  zip.end()
  await pipeline(zip.outputStream, createWriteStream(target, { flags: "wx" }))
}

/** What an edit may touch besides the details: the files it writes, and the `<item>` of an added cover. */
type Touched = { files: string[]; newItem: string }

/** Everything about a book that an edit could change by mistake, with what it was asked to change. */
const inspect = (path: string, touched: Touched) =>
  withBook(path, (archive, book) => {
    const { before, after } = splitOpf(book.text)
    const cover = book.cover && archive.find(book.cover.path)
    return {
      details: readDetails(book),
      cover: cover ? { crc32: cover.crc32, size: cover.size } : null,
      textKey: textKey(archive, book),
      files: archive.entries
        .filter(({ name }) => !touched.files.includes(name))
        .map(({ name, crc32, size }) => `${name} ${crc32} ${size}`)
        .toSorted(),
      opf: [asUtf8(before), after.replace(touched.newItem, "")],
    }
  })

const writeCopy = (
  source: string,
  target: string,
  { details: changes, cover }: Edit,
): Promise<{ details: Details; touched: Touched }> =>
  withBook(source, async (archive, book) => {
    const lock = lockOf(archive, book)
    if (lock) throw new EpubError(lock)
    if (cover && !coverTypeOf(book))
      throw new EpubError("The app cannot replace a cover of this kind.")

    const old = readDetails(book)
    const details = { ...old, ...tidyDetails({ ...old, ...changes }) }
    const changed = Object.fromEntries(
      Object.entries(details).filter(
        ([name, value]) =>
          !isDeepStrictEqual(value, old[name as keyof typeof old]),
      ),
    )
    const place = cover && placeCover(archive, book)
    const newItem = place?.newItem ?? ""

    const { before, after } = splitOpf(book.text)
    const metadata = editMetadata(book, changed, place?.id ?? null)
    const opf = asUtf8(insertItem(before + metadata + after, newItem))
    const replaced = new Map([[book.path, Buffer.from(opf)]])
    if (cover && place) replaced.set(place.path, Buffer.from(cover))
    await writeArchive(archive, target, replaced)
    return { details, touched: { files: [...replaced.keys()], newItem } }
  })

/** Writes an edited copy of a book to a new file, and gives the details that it has then. Only the
 * `<metadata>` and the bytes of the cover change. All the rest stays character for character, but for the
 * `<item>` of an added cover and the name of the encoding, because KOReader keeps the reading position as a
 * place in the chapters.
 *
 * The copy is then read and compared with the book. It throws, and the copy is of no use, when anything
 * else is different. */
export const writeEpub = async (
  source: string,
  target: string,
  edit: Edit,
): Promise<Details> => {
  const { details, touched } = await writeCopy(source, target, edit)
  const expected = {
    ...(await inspect(source, touched)),
    details,
    ...(edit.cover && {
      cover: { crc32: crc32(edit.cover), size: edit.cover.length },
    }),
  }
  if (!isDeepStrictEqual(await inspect(target, touched), expected))
    throw new EpubError(
      "This book is made in an unusual way, and the edit would have changed more than you asked. Nothing was saved.",
    )
  return details
}
