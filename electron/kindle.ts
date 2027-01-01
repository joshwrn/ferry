import { readFileSync, renameSync, writeFileSync } from "node:fs"
import { readdir, readFile, stat, statfs } from "node:fs/promises"
import path from "node:path"

import type { SendResult } from "../shared/domain.ts"
import {
  assertUnchanged,
  nameOf,
  nextId,
  scanBooks,
  type BookFile,
  type KindleFile,
} from "./book-files.ts"
import {
  folderProblem,
  freePath,
  isFolder,
  placeNew,
  replaceFile,
} from "./files.ts"
import {
  addReading,
  findKoreaderRoot,
  KINDLE_ROOT,
  refreshCovers,
} from "./koreader.ts"
import { placeOf } from "./library.ts"

/** Where macOS mounts other disks. */
export const VOLUMES = "/Volumes"

/** What was on the Kindle when it was last here, so that the app still knows while it is away. */
type Memory = {
  version: 2
  folder: string
  seenAt: number
  files: KindleFile[]
  /** The books that KOReader may still show with their old covers. */
  staleCovers: string[]
}

/** The disk that holds a folder, such as `/Volumes/Kindle`. Null for the disk of the Mac. */
export const volumeOf = (folder: string): string | null => {
  const [, top, name] = folder.split(path.sep)
  return `/${top}` === VOLUMES && name ? path.join(VOLUMES, name) : null
}

/** The folder that KOReader opens on, or null when this disk has none. */
const koreaderFolder = async (volume: string): Promise<string | null> => {
  try {
    const settings = await readFile(
      path.join(volume, "koreader/settings.reader.lua"),
      "utf8",
    )
    const home = /\["home_dir"\] = "([^"]*)"/.exec(settings)?.[1] ?? KINDLE_ROOT
    const inside = path.relative(KINDLE_ROOT, home)
    // Any disk can be plugged in, and it must not point the app at a folder of the Mac.
    if (inside.split(path.sep)[0] === "..") return null
    const folder = path.join(volume, inside)
    return (await isFolder(folder)) ? folder : null
  } catch {
    return null
  }
}

/** The folder of a Kindle that is connected. */
export const findKindleFolder = async (
  volumes: string = VOLUMES,
): Promise<string | null> => {
  for (const name of await readdir(volumes).catch(() => [])) {
    const folder = await koreaderFolder(path.join(volumes, name))
    if (folder) return folder
  }
  return null
}

/** macOS can leave the empty folder of a disk that went away. Writing there would fill the Mac. */
const isMounted = async (folder: string): Promise<boolean> => {
  const volume = volumeOf(folder)
  if (!volume) return true
  return (await stat(volume)).dev !== (await stat(VOLUMES)).dev
}

/** A book to send, and the file that it replaces on the Kindle. */
export type Delivery = { book: BookFile; replaces: KindleFile | null }

const inMegabytes = (bytes: number): string =>
  `${Math.ceil(bytes / 1e6).toLocaleString()} MB`

/** The most room that the books take at one moment. A book that is replaced gives its room back only
 * after the new one is written. */
export const spaceNeeded = (deliveries: Delivery[]): number => {
  let taken = 0
  let most = 0
  for (const { book, replaces } of deliveries) {
    most = Math.max(most, taken + book.size)
    taken += book.size - (replaces?.size ?? 0)
  }
  return most
}

/** The books on the Kindle. Each of these is a part of a job (`jobs.ts`). */
export class Kindle {
  public readonly folder: string
  public readonly volume: string | null
  public files: KindleFile[] = []
  public isConnected = false
  /** Why the folder cannot be read, while the Kindle is connected. */
  public problem: string | null = null
  /** Null when this folder was never seen. */
  public lastSeenAt: number | null = null
  public freeSpace: number | null = null
  private staleCovers = new Set<string>()
  /** A full disk would make each scan try for seconds, so a refresh that fails waits for the next send, or
   * for the Kindle to come back. */
  private canRefreshCovers = true
  private readonly memoryFile: string

  public constructor(folder: string, memoryFile: string) {
    this.folder = folder
    this.volume = volumeOf(folder)
    this.memoryFile = memoryFile
    this.recall()
  }

  /** Brings the books up to date. A Kindle that is away, or that goes away meanwhile, says nothing
   * about its books, so then they stay as they were. */
  public async scan(): Promise<void> {
    try {
      if (!this.isConnected) this.canRefreshCovers = true
      this.isConnected = await this.isHere()
      if (!this.isConnected) return
      const root = await findKoreaderRoot(this.folder)
      const files = await addReading(
        await scanBooks(this.folder, this.files),
        root,
      )
      const { bavail, bsize } = await statfs(this.folder)
      this.isConnected = await this.isHere()
      if (!this.isConnected) return
      this.files = files
      this.problem = null
      this.freeSpace = bavail * bsize
      this.lastSeenAt = Date.now()
      await this.refreshCovers(root)
      this.remember()
    } catch (error) {
      this.isConnected = await this.isHere()
      if (!this.isConnected) return
      console.error(error)
      this.problem = folderProblem(error)
    }
  }

  /** A scan for a job that needs the Kindle, and so fails without it. */
  public async scanOrFail(): Promise<void> {
    await this.scan()
    if (!this.isConnected) throw new Error("The Kindle is not connected.")
    if (this.problem)
      throw new Error(`The Kindle cannot be used. ${this.problem}`)
  }

  /** Sends books one after another. One that fails does not stop the rest. */
  public async send(
    deliveries: Delivery[],
    {
      onProgress,
      shouldStop,
    }: { onProgress: (done: number) => void; shouldStop: () => boolean },
  ): Promise<SendResult> {
    const needed = spaceNeeded(deliveries)
    if (this.freeSpace !== null && needed > this.freeSpace)
      throw new Error(
        `The Kindle has ${inMegabytes(this.freeSpace)} free, and these books need ${inMegabytes(needed)}.`,
      )

    const result = { sent: 0, failed: [] as string[], isCutOff: false }
    for (const [index, { book, replaces }] of deliveries.entries()) {
      if (shouldStop()) break
      onProgress(index)
      try {
        await this.deliver(book, replaces)
        result.sent += 1
      } catch (error) {
        if (!(await this.isHere())) {
          this.isConnected = false
          result.isCutOff = true
          break
        }
        console.error(error)
        result.failed.push(nameOf(book))
      }
    }
    // The Kindle can be away now, and then no scan writes down what it got.
    this.remember()
    await this.scan()
    return {
      ...result,
      isCutOff: result.isCutOff || !this.isConnected,
      hasOldCovers: result.sent > 0 && this.staleCovers.size > 0,
    }
  }

  private async deliver(
    book: BookFile,
    replaces: KindleFile | null,
  ): Promise<void> {
    if (!book.epub) throw new Error("This book cannot be read.")
    // Without the folders of the Library. KOReader opens on this folder, and shows what is right in it.
    const { name } = placeOf(book.epub.details, book.path)
    const destination =
      replaces?.path ?? (await freePath(this.folder, name, ".epub"))
    // Written down first, so that the next scan makes it good when this is cut off. A new book too, because
    // KOReader still has the cover of one that was deleted there.
    this.staleCovers.add(destination)
    this.canRefreshCovers = true
    this.remember()
    await (replaces
      ? replaceFile(book.path, destination, async () => {
          await assertUnchanged(book)
          await assertUnchanged(replaces)
        })
      : placeNew(book.path, destination))

    const delivered: KindleFile = {
      ...book,
      id: replaces?.id ?? nextId(),
      path: destination,
      // No file has this time, so the next scan reads what really arrived.
      modifiedAt: 0,
      reading: replaces?.reading ?? null,
      hasKoreaderDetails: replaces?.hasKoreaderDetails ?? false,
    }
    this.files = [...this.files.filter((file) => file !== replaces), delivered]
  }

  /** The books are there all the same when this fails. */
  private async refreshCovers(root: string | null): Promise<void> {
    if (!this.canRefreshCovers) return
    try {
      if (root) await refreshCovers(root, [...this.staleCovers])
      // A Kindle that has just gone away looks like one without a KOReader.
      if (await this.isHere()) this.staleCovers.clear()
    } catch (error) {
      console.error(error)
      this.canRefreshCovers = false
    }
  }

  private async isHere(): Promise<boolean> {
    try {
      return (await isFolder(this.folder)) && (await isMounted(this.folder))
    } catch {
      return false
    }
  }

  private remember(): void {
    const memory: Memory = {
      version: 2,
      folder: this.folder,
      seenAt: this.lastSeenAt ?? 0,
      files: this.files,
      staleCovers: [...this.staleCovers],
    }
    try {
      const draft = `${this.memoryFile}.part`
      writeFileSync(draft, JSON.stringify(memory))
      renameSync(draft, this.memoryFile)
    } catch (error) {
      console.error(error)
    }
  }

  private recall(): void {
    try {
      const memory: Memory = JSON.parse(readFileSync(this.memoryFile, "utf8"))
      if (memory.version !== 2 || memory.folder !== this.folder) return
      this.files = memory.files.map((file) => ({ ...file, id: nextId() }))
      this.staleCovers = new Set(memory.staleCovers)
      this.lastSeenAt = memory.seenAt
    } catch {
      // There is none yet, or it is broken, and the next scan writes it again.
    }
  }
}
