import { mkdtemp, rm, stat } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import type { AddResult, Details, Edit } from "../shared/domain.ts"
import {
  assertUnchanged,
  isEpubName,
  scanBooks,
  type BookFile,
} from "./book-files.ts"
import { EpubError, readEpub, writeEpub, type Epub } from "./epub/index.ts"
import {
  asSaveError,
  canonical,
  existingPath,
  folderProblem,
  freePath,
  isFolder,
  isTaken,
  listContent,
  makeFolder,
  move,
  placeNew,
  removeEmptyFolders,
  replaceFile,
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

/** Moves a book, or a folder that it is in. The next scan knows the book by `file.path`, so that goes along
 * at once, also when a later move fails. */
const moveWith = async (
  file: BookFile,
  from: string,
  to: string,
): Promise<void> => {
  await move(from, to)
  file.path = path.join(to, path.relative(from, file.path))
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
      this.problem = folderProblem(error)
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

  /** Writes an edit into a book, and moves the book to where its new details put it. */
  public async update(id: number, edit: Edit): Promise<void> {
    await this.scanOrFail()
    const file = this.find(id)
    if (!file) throw new Error("This book is no longer in the Library.")

    const folder = await mkdtemp(path.join(tmpdir(), "better-calibre-"))
    try {
      const edited = path.join(folder, "edited.epub")
      const details = await writeEpub(file.path, edited, edit)
      await replaceFile(edited, file.path, () => assertUnchanged(file))
      // The edit is saved now. A book in the wrong folder is still a whole book.
      await this.rehome(file, details).catch(console.error)
    } catch (error) {
      throw asSaveError(error)
    } finally {
      await rm(folder, { recursive: true, force: true })
      await this.scan()
    }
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

  /** Moves a book to where its details put it. Its folder moves along when nothing else is in it, because
   * the age of the folder is the date the book was added. */
  private async rehome(file: BookFile, details: Details): Promise<void> {
    if (!details.title) return
    const { folders, name } = placeOf(details, file.path)
    const oldFolder = path.dirname(file.path)
    const authorFolder = await existingPath(this.folder, folders[0])
    const titleFolder = await existingPath(authorFolder, folders[1])
    await makeFolder(authorFolder)

    const hasOwnFolder =
      path.dirname(path.dirname(oldFolder)) === this.folder &&
      (await listContent(oldFolder)).length === 1
    const isFree = titleFolder === oldFolder || !(await isTaken(titleFolder))
    const canMoveFolder = hasOwnFolder && isFree
    const newFolder = canMoveFolder
      ? path.join(authorFolder, folders[1])
      : titleFolder
    if (canMoveFolder) await moveWith(file, oldFolder, newFolder)
    else await makeFolder(newFolder)
    await moveWith(
      file,
      file.path,
      await freePath(newFolder, name, ".epub", file.path),
    )
    await removeEmptyFolders(
      canMoveFolder ? path.dirname(oldFolder) : oldFolder,
      this.folder,
    )

    // An author of whom this is the only book can get another case as well.
    if ((await listContent(authorFolder)).length === 1)
      await moveWith(file, authorFolder, path.join(this.folder, folders[0]))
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
