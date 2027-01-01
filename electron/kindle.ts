import { readFileSync, renameSync, writeFileSync } from "node:fs"
import { readdir, readFile, stat, statfs } from "node:fs/promises"
import path from "node:path"

import type { SendResult } from "../shared/domain.ts"
import { nextId, scanBooks, type BookFile } from "./book-files.ts"
import { freePath, isFolder, placeNew, replaceFile } from "./files.ts"
import { placeOf } from "./library.ts"

/** Where macOS mounts other disks. */
export const VOLUMES = "/Volumes"

/** What the Kindle calls the folder that the Mac mounts. */
const KINDLE_ROOT = "/mnt/us"

/** What was on the Kindle when it was last here, so that the app still knows while it is away. */
type Memory = { version: 1; folder: string; seenAt: number; files: BookFile[] }

/** The disk that holds a folder, such as `/Volumes/Kindle`. Null for the disk of the Mac. */
export const volumeOf = (folder: string): string | null => {
  const [, top, name] = folder.split(path.sep)
  return `/${top}` === VOLUMES && name ? path.join(VOLUMES, name) : null
}

/** The folder that KOReader opens on, on a Kindle that is connected. */
export const findKindleFolder = async (
  volumes: string = VOLUMES,
): Promise<string | null> => {
  for (const name of await readdir(volumes).catch(() => [])) {
    const volume = path.join(volumes, name)
    const settings = await readFile(
      path.join(volume, "koreader/settings.reader.lua"),
      "utf8",
    ).catch(() => null)
    if (settings === null) continue
    const home = /\["home_dir"\] = "([^"]*)"/.exec(settings)?.[1] ?? KINDLE_ROOT
    const folder = path.join(volume, path.relative(KINDLE_ROOT, home))
    if (await isFolder(folder)) return folder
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
export type Delivery = { book: BookFile; replaces: BookFile | null }

const inMegabytes = (bytes: number): string => `${Math.ceil(bytes / 1e6)} MB`

/** A book that is replaced gives its room back only after the new one is written. So there must be room
 * for the largest book on top of what they all add. */
export const spaceNeeded = (deliveries: Delivery[]): number => {
  const sizes = deliveries.map(({ book }) => book.size)
  const growth = deliveries.reduce(
    (sum, { book, replaces }) => sum + book.size - (replaces?.size ?? 0),
    0,
  )
  return deliveries.length > 0 ? Math.max(0, growth) + Math.max(...sizes) : 0
}

/** The books on the Kindle. Each of these is a part of a job (`jobs.ts`). */
export class Kindle {
  public readonly folder: string
  public readonly volume: string | null
  public files: BookFile[] = []
  public isConnected = false
  /** Null when this folder was never seen. */
  public lastSeenAt: number | null = null
  public freeSpace: number | null = null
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
      this.isConnected = await this.isHere()
      if (!this.isConnected) return
      const files = await scanBooks(this.folder, this.files)
      const { bavail, bsize } = await statfs(this.folder)
      this.isConnected = await this.isHere()
      if (!this.isConnected) return
      this.files = files
      this.freeSpace = bavail * bsize
      this.lastSeenAt = Date.now()
      this.remember()
    } catch (error) {
      this.isConnected = await this.isHere()
      if (this.isConnected) throw error
    }
  }

  /** A scan for a job that needs the Kindle, and so fails without it. */
  public async scanOrFail(): Promise<void> {
    await this.scan()
    if (!this.isConnected) throw new Error("The Kindle is not connected.")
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

    const result: SendResult = { sent: 0, failed: [], isCutOff: false }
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
        result.failed.push(
          book.epub?.details.title ?? path.parse(book.path).name,
        )
      }
    }
    // The Kindle can be away now, and then no scan writes down what it got.
    this.remember()
    return result
  }

  private async deliver(
    book: BookFile,
    replaces: BookFile | null,
  ): Promise<void> {
    if (!book.epub) throw new Error("This book cannot be read.")
    const name = placeOf(book.epub.details, book.path).name
    const destination =
      replaces?.path ?? (await freePath(this.folder, name, ".epub"))
    await (replaces
      ? replaceFile(book.path, destination)
      : placeNew(book.path, destination))

    const delivered: BookFile = {
      ...book,
      id: replaces?.id ?? nextId(),
      path: destination,
      // No file has this time, so the next scan reads what really arrived.
      modifiedAt: 0,
    }
    this.files = [...this.files.filter((file) => file !== replaces), delivered]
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
      version: 1,
      folder: this.folder,
      seenAt: this.lastSeenAt ?? 0,
      files: this.files,
    }
    const draft = `${this.memoryFile}.part`
    writeFileSync(draft, JSON.stringify(memory))
    renameSync(draft, this.memoryFile)
  }

  private recall(): void {
    try {
      const memory: Memory = JSON.parse(readFileSync(this.memoryFile, "utf8"))
      if (memory.version !== 1 || memory.folder !== this.folder) return
      this.files = memory.files.map((file) => ({ ...file, id: nextId() }))
      this.lastSeenAt = memory.seenAt
    } catch {
      // There is none yet, or it is broken, and the next scan writes it again.
    }
  }
}
