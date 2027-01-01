import { stat } from "node:fs/promises"
import path from "node:path"

import type { AddResult, Details } from "../shared/domain.ts"
import { isEpubName, scanBooks, type BookFile } from "./book-files.ts"
import { EpubError, readEpub, type Epub } from "./epub/index.ts"
import {
  canonical,
  existingPath,
  freePath,
  isFolder,
  isForbidden,
  makeFolder,
  placeNew,
  removeEmptyFolders,
  safeName,
  walk,
} from "./files.ts"

/** Formats that calibre can turn into an EPUB. */
const CONVERTIBLE = /\.(mobi|azw|azw3|prc|fb2|docx|rtf|odt|lit)$/i

/** The folder and the file name that a book gets from its details. */
export const placeOf = (
  details: Details,
  fileName: string,
): { folders: [author: string, title: string]; name: string } => {
  const author = safeName(details.authors[0])
  const title = safeName(details.title ?? path.parse(fileName).name)
  return { folders: [author, title], name: `${title} - ${author}` }
}

type Found = { epubs: string[]; unsupported: string[] }

/** The books in what the user dropped. In a folder, an EPUB stands for the other formats of the same
 * name, and files that are no books are passed over. */
const findFiles = async (sources: string[]): Promise<Found> => {
  const found: Found = { epubs: [], unsupported: [] }
  for (const source of sources) {
    if (!(await stat(source)).isDirectory()) {
      found[isEpubName(source) ? "epubs" : "unsupported"].push(source)
      continue
    }
    const { files } = await walk(source)
    const epubs = files.filter((file) => isEpubName(file))
    const stems = new Set(epubs.map((file) => withoutExtension(file)))
    found.epubs.push(...epubs)
    found.unsupported.push(
      ...files.filter(
        (file) => CONVERTIBLE.test(file) && !stems.has(withoutExtension(file)),
      ),
    )
  }
  return found
}

const withoutExtension = (file: string): string =>
  canonical(file.slice(0, -path.extname(file).length))

const isSameBook = (one: Epub, other: Epub | null): boolean =>
  other !== null &&
  (one.contentsKey === other.contentsKey ||
    (one.textKey !== null && one.textKey === other.textKey))

/** The books on the Mac. Each of these is a part of a job (`jobs.ts`). */
export class Library {
  public readonly folder: string
  public files: BookFile[] = []
  /** Why the folder cannot be read. */
  public problem: string | null = null

  public constructor(folder: string) {
    this.folder = folder
  }

  /** Brings the books up to date. A scan that fails keeps them as they were, so that a folder that comes
   * back has the same books under the same numbers. */
  public async scan(): Promise<void> {
    try {
      if (await isFolder(this.folder)) {
        this.files = await scanBooks(this.folder, this.files)
        this.problem = null
      } else {
        this.problem =
          "The folder is not there. When it comes back, your books show again."
      }
    } catch (error) {
      console.error(error)
      this.problem = isForbidden(error)
        ? "macOS does not let the app read this folder. You can allow it in System Settings, under Privacy & Security."
        : "The disk could not read this folder."
    }
  }

  /** A scan for a job that needs the books, and so fails without them. */
  public async scanOrFail(): Promise<void> {
    await this.scan()
    if (this.problem)
      throw new Error(`The Library cannot be used. ${this.problem}`)
  }

  public find(id: number): BookFile | undefined {
    return this.files.find((file) => file.id === id)
  }

  /** Copies books in, and leaves the originals alone. A book that is already here is passed over. */
  public async add(
    sources: string[],
    onProgress: (done: number, total: number) => void = () => {},
  ): Promise<AddResult> {
    await this.scanOrFail()

    const { epubs, unsupported } = await findFiles(sources)
    const here = this.files.map(({ epub }) => epub)
    const result: AddResult = {
      added: 0,
      alreadyThere: 0,
      unreadable: [],
      unsupported: unsupported.map((file) => path.basename(file)),
    }

    try {
      for (const [index, source] of epubs.entries()) {
        onProgress(index, epubs.length)
        const epub = await readSource(source)
        if (!epub) {
          result.unreadable.push(path.basename(source))
        } else if (here.some((other) => isSameBook(epub, other))) {
          result.alreadyThere += 1
        } else {
          await this.place(source, epub.details)
          here.push(epub)
          result.added += 1
        }
      }
    } finally {
      await this.scan()
    }
    return result
  }

  /** Moves the files to the Trash, and removes the folders that this leaves empty. */
  public async trash(
    ids: number[],
    moveToTrash: (path: string) => Promise<void>,
  ): Promise<void> {
    await this.scan()
    try {
      for (const id of ids) {
        const file = this.find(id)
        if (!file) continue
        await moveToTrash(file.path)
        await removeEmptyFolders(path.dirname(file.path), this.folder)
      }
    } finally {
      await this.scan()
    }
  }

  /** Copies one book to where its details put it. */
  private async place(source: string, details: Details): Promise<void> {
    const { folders, name } = placeOf(details, source)
    const authorFolder = await existingPath(this.folder, folders[0])
    const titleFolder = await existingPath(authorFolder, folders[1])
    await makeFolder(authorFolder)
    await makeFolder(titleFolder)
    await placeNew(source, await freePath(titleFolder, name, ".epub"))
  }
}

const readSource = async (source: string): Promise<Epub | null> => {
  try {
    return await readEpub(source)
  } catch (error) {
    if (!(error instanceof EpubError)) console.error(error)
    return null
  }
}
