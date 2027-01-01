import { close, open } from "node:fs"
import { readFile } from "node:fs/promises"
import { buffer } from "node:stream/consumers"
import { promisify } from "node:util"

import yauzl, { type Entry as ZipEntry, type ZipFile } from "yauzl"

/** What is wrong with a book, in words for the user. A failure of the disk is not one: it keeps its
 * own error, because it says nothing about the book. */
export class EpubError extends Error {}

const DAMAGED = "This is not an EPUB, or the file is damaged."

const isDiskError = (error: unknown): boolean =>
  error instanceof Error && "syscall" in error

export const asEpubError = (error: unknown): unknown =>
  error instanceof EpubError || isDiskError(error)
    ? error
    : new EpubError(DAMAGED, { cause: error })

export type Entry = {
  name: string
  /** The name is in an old encoding that cannot be known for sure. */
  hasOddName: boolean
  crc32: number
  size: number
  zipEntry: ZipEntry
}

export type Archive = {
  entries: Entry[]
  find: (name: string) => Entry | undefined
  read: (entry: Entry, maxSize: number) => Promise<Buffer>
  close: () => void
}

/** The upper half of CP437, the encoding of ZIP names before UTF-8. */
const CP437 =
  "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ "

/** macOS `zip` writes UTF-8 names without the flag that says so, so the bytes decide. */
const decodeName = (bytes: Buffer): Pick<Entry, "name" | "hasOddName"> => {
  try {
    const name = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
    return { name, hasOddName: false }
  } catch {
    const characters = Array.from(bytes, (byte) =>
      byte < 128 ? String.fromCharCode(byte) : CP437[byte - 128],
    )
    return { name: characters.join(""), hasOddName: true }
  }
}

const OPTIONS = { lazyEntries: true, autoClose: false, decodeStrings: false }

const END_OF_DIRECTORY = Buffer.from("PK\x05\x06", "latin1")
const END_OF_DIRECTORY_SIZE = 22

/** The ZIP without what follows its end. yauzl refuses a file with even one byte there, and readers of
 * books do not mind it. */
const withoutTrailingBytes = (bytes: Buffer): Buffer | null => {
  const start = bytes.lastIndexOf(END_OF_DIRECTORY)
  if (start < 0 || start + END_OF_DIRECTORY_SIZE > bytes.length) return null
  const end = start + END_OF_DIRECTORY_SIZE + bytes.readUInt16LE(start + 20)
  return end < bytes.length ? bytes.subarray(0, end) : null
}

const openZip = async (path: string): Promise<ZipFile> => {
  const file = await promisify(open)(path, "r")
  try {
    return await promisify<number, yauzl.Options, ZipFile>(yauzl.fromFd)(
      file,
      OPTIONS,
    )
  } catch (error) {
    // `yauzl.open` closes the file as well, but when that fails, as on a disk that has just gone, it throws
    // where nothing can catch it.
    await promisify(close)(file).catch(() => {})
    if (isDiskError(error)) throw error
    const bytes = withoutTrailingBytes(await readFile(path))
    if (!bytes) throw error
    return promisify<Buffer, yauzl.Options, ZipFile>(yauzl.fromBuffer)(
      bytes,
      OPTIONS,
    )
  }
}

const readEntries = (zip: ZipFile): Promise<Entry[]> =>
  new Promise((resolve, reject) => {
    const entries: Entry[] = []
    zip.on("entry", (zipEntry: ZipEntry) => {
      entries.push({
        // `decodeStrings: false` makes the name a buffer, which the types do not know.
        ...decodeName(zipEntry.fileName as unknown as Buffer),
        crc32: zipEntry.crc32,
        size: zipEntry.uncompressedSize,
        zipEntry,
      })
      zip.readEntry()
    })
    zip.on("end", () => resolve(entries))
    zip.on("error", reject)
    zip.readEntry()
  })

/** Opens an EPUB as the ZIP it is. Only the directory is read, and each file when it is asked for. */
export const openArchive = async (path: string): Promise<Archive> => {
  const zip = await openZip(path)
  try {
    const entries = await readEntries(zip)
    const byName = new Map(
      entries.toReversed().map((entry) => [entry.name, entry]),
    )
    const openStream = promisify<ZipEntry, NodeJS.ReadableStream>(
      zip.openReadStream.bind(zip),
    )

    return {
      entries,
      find: (name) => byName.get(name),
      read: async ({ size, zipEntry }, maxSize) => {
        if (size > maxSize)
          throw new EpubError("A file inside the book is too large to read.")
        return buffer(await openStream(zipEntry))
      },
      close: () => zip.close(),
    }
  } catch (error) {
    zip.close()
    throw error
  }
}
