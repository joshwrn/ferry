import { mkdir } from "node:fs/promises"
import { homedir } from "node:os"
import path from "node:path"

import {
  isIncomplete,
  needsSending,
  TASKS,
  type Activity,
  type AddResult,
  type Edit,
  type FillInResult,
  type FolderOffer,
  type FoundDetails,
  type KindleStatus,
  type LookUpWay,
  type SendResult,
  type Setup,
  type Shelf,
  type Side,
  type Task,
} from "../shared/domain.ts"
import { nameOf, type BookFile } from "./book-files.ts"
import { Calibre, NoAnswerError, type LookUpQuery } from "./calibre.ts"
import { missingDetails } from "./fill-in.ts"
import { checkFolder, displayPath, findCalibreLibrary } from "./folders.ts"
import { runJob } from "./jobs.ts"
import { findKindleFolder, Kindle, VOLUMES, type Delivery } from "./kindle.ts"
import { Library } from "./library.ts"
import { pairBooks, type Pair } from "./pairs.ts"
import type { SettingsStore } from "./settings.ts"
import { buildShelf } from "./shelf.ts"
import { watchFolder } from "./watch.ts"

/** How often a Library that is gone is looked for. No watcher sees a folder that is not there. */
const RETRY_TIME = 3000

const pairUp = (library: Library | null, kindle: Kindle | null): Pair[] =>
  pairBooks(
    library?.files ?? [],
    kindle && kindle.lastSeenAt !== null ? kindle.files : null,
  )

/** What the app can do with books. It knows nothing of windows, so `ipc.ts` gives it what the user
 * picked. */
export class Bookshelf {
  private readonly settings: SettingsStore
  private readonly dataFolder: string
  private readonly onShelfChanged: () => void
  private readonly onActivity: (activity: Activity | null) => void
  private readonly keepCover: (key: string) => Promise<unknown>
  private readonly home: string
  private readonly volumes: string
  private readonly calibre: Calibre

  private library: Library | null = null
  private kindle: Kindle | null = null
  /** KOReader's folder on a Kindle that is connected, while none is chosen. */
  private foundKindleFolder: string | null = null
  private readonly offeredFolders: Record<Side, string | null> = {
    library: null,
    kindle: null,
  }

  private stopWatching: (() => void) | null = null
  private retry: NodeJS.Timeout | undefined
  private firstScan: Promise<void>
  private waitingScan: Promise<void> | null = null
  private lastShelf = ""
  /** Each stops what was asked for since its last Stop. */
  private readonly stopping: Record<Task, AbortController> = {
    add: new AbortController(),
    send: new AbortController(),
    fillIn: new AbortController(),
    lookUp: new AbortController(),
  }
  /** What main is busy with, the newest last. A search goes on while books are added. */
  private readonly activities = new Map<symbol, Activity>()

  public constructor({
    settings,
    dataFolder,
    onShelfChanged,
    onActivity,
    keepCover,
    home = homedir(),
    volumes = VOLUMES,
    applications = ["/Applications", path.join(home, "Applications")],
  }: {
    settings: SettingsStore
    /** Where the app keeps what it can make again. */
    dataFolder: string
    onShelfChanged: () => void
    onActivity: (activity: Activity | null) => void
    /** Makes sure that a cover still shows when its book is away with the Kindle. */
    keepCover: (key: string) => Promise<unknown>
    home?: string
    volumes?: string
    applications?: string[]
  }) {
    this.settings = settings
    this.dataFolder = dataFolder
    this.onShelfChanged = onShelfChanged
    this.onActivity = onActivity
    this.keepCover = keepCover
    this.home = home
    this.volumes = volumes
    this.calibre = new Calibre({
      configFolder: path.join(dataFolder, "calibre"),
      applications,
    })
    this.openLibrary()
    this.openKindle()
    this.firstScan = this.scan()
    watchFolder(volumes, () => void this.scan(), { isDeep: false })
  }

  public async getShelf(): Promise<Shelf> {
    await this.firstScan
    return this.buildShelf()
  }

  /** Brings the books on both sides up to date with the disks. */
  public scan(): Promise<void> {
    // A scan that has not started yet will see this change as well.
    this.waitingScan ??= runJob(async () => {
      this.waitingScan = null
      await this.library?.scan()
      await this.kindle?.scan()
      this.foundKindleFolder = this.kindle
        ? null
        : await findKindleFolder(this.volumes)
      await this.keepKindleCovers()
    }).then(() => {
      this.keepWatching()
      this.announceShelf()
    })
    return this.waitingScan
  }

  public getSetup(): Setup {
    return {
      offer: this.offerFolder("library", path.join(this.home, "Books")),
      hasCalibreLibrary: findCalibreLibrary(this.home) !== null,
    }
  }

  /** Checks a folder for the user, and keeps it for `acceptFolder`. */
  public offerFolder(side: Side, folder: string): FolderOffer {
    const problem = checkFolder(side, folder, {
      home: this.home,
      calibreLibrary: findCalibreLibrary(this.home),
      otherFolder: this.settings.get(
        side === "library" ? "kindleFolder" : "libraryFolder",
      ),
    })
    this.offeredFolders[side] = problem ? null : folder
    return { path: displayPath(folder, this.home), problem }
  }

  /** Takes the folder that was offered last. A Library that is not there yet is made. */
  public async acceptFolder(side: Side): Promise<void> {
    const folder = this.offeredFolders[side]
    if (!folder) throw new Error("Choose a folder first.")
    // The folder of the other side can be another one by now.
    const { problem } = this.offerFolder(side, folder)
    if (problem) throw new Error(problem)
    for (const task of TASKS) this.stop(task)
    if (side === "library") {
      await mkdir(folder, { recursive: true })
      this.settings.set({ libraryFolder: folder })
      this.openLibrary()
    } else {
      this.settings.set({ kindleFolder: folder })
      this.openKindle()
    }
    this.firstScan = this.scan()
    await this.firstScan
  }

  /** Takes the folder of the Kindle that the app found by itself. */
  public async acceptFoundKindle(): Promise<void> {
    if (!this.foundKindleFolder) throw new Error("There is no Kindle here.")
    const { problem } = this.offerFolder("kindle", this.foundKindleFolder)
    if (problem) throw new Error(problem)
    await this.acceptFolder("kindle")
  }

  public async addFromCalibre(): Promise<AddResult> {
    const calibreLibrary = findCalibreLibrary(this.home)
    if (!calibreLibrary) throw new Error("There is no calibre library.")
    return this.add([calibreLibrary])
  }

  public add(sources: string[]): Promise<AddResult> {
    const { signal } = this.stopping.add
    return this.runVisibly("add", async (onProgress) => {
      if (!this.library) throw new Error("Choose a Library folder first.")
      return this.library.add(sources, { onProgress, signal })
    })
  }

  /** Copies books that are only on the Kindle into the Library. */
  public addFromKindle(ids: number[]): Promise<AddResult> {
    const { signal } = this.stopping.add
    return this.runVisibly("add", async (onProgress) => {
      const { library, kindle } = this.bothSides()
      await kindle.scanOrFail()
      const sources = pairUp(library, kindle).flatMap((pair) =>
        pair.state === "onlyOnKindle" && ids.includes(pair.kindle.id)
          ? [pair.kindle.path]
          : [],
      )
      try {
        return await library.add(sources, { onProgress, signal })
      } finally {
        // A Kindle that went away is the reason, whatever else went wrong.
        await kindle.scanOrFail()
      }
    })
  }

  /** Saves an edit into the book itself. */
  public async update(id: number, edit: Edit): Promise<void> {
    await runJob(async () => {
      if (!this.library) throw new Error("Choose a Library folder first.")
      await this.library.update(id, edit)
    })
    this.announceShelf()
  }

  /** What a search on the internet may know of a book. */
  public queryFor(id: number): LookUpQuery {
    const file = this.library?.find(id)
    if (!file?.epub) throw new Error("This book is no longer in the Library.")
    const { authors, isbn } = file.epub.details
    return { title: nameOf(file), authors, isbn }
  }

  /** Searches for a book on the internet, and changes nothing. */
  public async lookUp(id: number, way: LookUpWay): Promise<FoundDetails[]> {
    const query = this.queryFor(id)
    if (way === "isbn" && !query.isbn) return []
    return this.calibre.lookUp(
      way === "isbn" ? query : { ...query, isbn: null },
      this.stopping.lookUp.signal,
    )
  }

  /** Searches for books, and adds the descriptions and the tags that they do not have. Nobody looks at
   * what it finds, so it passes over a book with another title or author. */
  public fillIn(ids: number[]): Promise<FillInResult> {
    const { signal } = this.stopping.fillIn
    const { library } = this
    // Not one job: a search waits for the internet, and a save must not wait for that.
    return this.show("fillIn", async (onProgress) => {
      const result: FillInResult = {
        filledIn: 0,
        notFound: [],
        failed: [],
        isCutOff: false,
      }
      const books = (library?.files ?? []).filter(
        ({ id, epub }) =>
          ids.includes(id) && epub && !epub.lock && isIncomplete(epub),
      )
      for (const [index, book] of books.entries()) {
        if (signal.aborted) break
        onProgress(index, books.length)
        try {
          if (await this.fillInOne(book.id, signal)) result.filledIn += 1
          else result.notFound.push(nameOf(book))
        } catch (error) {
          if (signal.aborted) break
          if (error instanceof NoAnswerError) {
            result.isCutOff = true
            break
          }
          console.error(error)
          result.failed.push(nameOf(book))
        }
      }
      return result
    })
  }

  public async trash(
    ids: number[],
    moveToTrash: (path: string) => Promise<void>,
  ): Promise<void> {
    await runJob(async () => {
      await this.library?.trash(ids, moveToTrash)
    })
    this.announceShelf()
  }

  /** Sends every book that is missing on the Kindle or has changed. */
  public sync(): Promise<SendResult> {
    return this.send(needsSending)
  }

  public sendToKindle(ids: number[]): Promise<SendResult> {
    return this.send(
      (pair) =>
        needsSending(pair) &&
        pair.library !== null &&
        ids.includes(pair.library.id),
    )
  }

  /** Puts the edition of the Library in place of another one, which the user has confirmed. */
  public replaceOnKindle(id: number): Promise<SendResult> {
    return this.send(
      ({ state, library }) => state === "otherEdition" && library?.id === id,
      // The two are known to be one book by their title, and that can just have changed.
      "The Kindle has no other edition with this title.",
    )
  }

  /** Ends what was asked for of this kind. A book that is on its way to the Kindle still arrives. */
  public stop(task: Task): void {
    this.stopping[task].abort()
    this.stopping[task] = new AbortController()
  }

  /** Where Finder shows the Kindle: its disk, or the chosen folder when that is on the Mac. */
  public kindlePath(): string {
    if (!this.kindle) throw new Error("There is no Kindle yet.")
    return this.kindle.volume ?? this.kindle.folder
  }

  public async ejectKindle(
    eject: (volume: string) => Promise<void>,
  ): Promise<void> {
    await runJob(async () => {
      if (!this.kindle?.volume)
        throw new Error("This folder is not on a Kindle.")
      await eject(this.kindle.volume)
      await this.kindle.scan()
    })
    this.announceShelf()
  }

  public findFile(id: number): BookFile | undefined {
    return this.allFiles().find((file) => file.id === id)
  }

  public findCoverFile(key: string): string | undefined {
    return this.allFiles().find(({ epub }) => epub?.contentsKey === key)?.path
  }

  private allFiles(): BookFile[] {
    return [...(this.library?.files ?? []), ...(this.kindle?.files ?? [])]
  }

  /** False when the search found nothing to add. */
  private async fillInOne(id: number, signal: AbortSignal): Promise<boolean> {
    const { library } = this
    const [found] = await this.calibre.lookUp(this.queryFor(id), signal)
    const isFilledIn = await runJob(async () => {
      // The job can have waited for another one.
      signal.throwIfAborted()
      // The user can have typed a description meanwhile.
      const details = library?.find(id)?.epub?.details
      const missing = details && found && missingDetails(details, found)
      if (!missing) return false
      await library.update(id, { details: missing, cover: null })
      return true
    })
    this.announceShelf()
    return isFilledIn
  }

  private bothSides(): { library: Library; kindle: Kindle } {
    const { library, kindle } = this
    if (!library || !kindle)
      throw new Error("Choose the folder of your Kindle first.")
    return { library, kindle }
  }

  private send(
    isWanted: (pair: Pair) => boolean,
    /** What is wrong when there is no such book. Without it, nothing is. */
    problemWhenNone?: string,
  ): Promise<SendResult> {
    // Taken here and not in the job, so that a Stop also counts while the job waits for its turn.
    const { signal } = this.stopping.send
    return this.runVisibly("send", async (onProgress) => {
      const { library, kindle } = this.bothSides()
      await library.scanOrFail()
      await kindle.scanOrFail()

      const deliveries = pairUp(library, kindle)
        .filter(isWanted)
        .flatMap(({ library: book, kindle: replaces }): Delivery[] =>
          book ? [{ book, replaces }] : [],
        )
      if (deliveries.length === 0 && problemWhenNone)
        throw new Error(problemWhenNone)
      return kindle.send(deliveries, {
        onProgress: (done) => {
          onProgress(done, deliveries.length)
          this.announceShelf()
        },
        shouldStop: () => signal.aborted,
      })
    })
  }

  private openLibrary(): void {
    this.stopWatching?.()
    this.stopWatching = null
    const folder = this.settings.get("libraryFolder")
    this.library = folder ? new Library(folder, this.calibre) : null
  }

  private openKindle(): void {
    const folder = this.settings.get("kindleFolder")
    this.kindle = folder
      ? new Kindle(folder, path.join(this.dataFolder, "kindle.json"))
      : null
  }

  /** A watch ends with its folder. When a disk comes back, the next scan starts a new one. */
  private keepWatching(): void {
    clearTimeout(this.retry)
    if (!this.library || this.library.problem) {
      this.stopWatching?.()
      this.stopWatching = null
      if (this.library)
        this.retry = setTimeout(() => void this.scan(), RETRY_TIME)
      return
    }
    this.stopWatching ??= watchFolder(
      this.library.folder,
      () => void this.scan(),
      { isDeep: true },
    )
  }

  private async keepKindleCovers(): Promise<void> {
    if (!this.kindle?.isConnected) return
    for (const { state, kindle } of pairUp(this.library, this.kindle)) {
      if (state !== "onlyOnKindle" || !kindle?.epub?.hasCover) continue
      // The page draws a plain cover for one that cannot be made.
      await this.keepCover(kindle.epub.contentsKey).catch(() => {})
    }
  }

  /** A job that the status bar shows while it runs. */
  private runVisibly<TResult>(
    task: Activity["task"],
    job: (
      onProgress: (done: number, total: number) => void,
    ) => Promise<TResult>,
  ): Promise<TResult> {
    return this.show(task, (onProgress) => runJob(() => job(onProgress)))
  }

  /** Shows in the status bar how far something is, from its first progress until it ends. */
  private async show<TResult>(
    task: Activity["task"],
    run: (
      onProgress: (done: number, total: number) => void,
    ) => Promise<TResult>,
  ): Promise<TResult> {
    const key = Symbol(task)
    const tell = (): void =>
      this.onActivity([...this.activities.values()].at(-1) ?? null)
    try {
      return await run((done, total) => {
        this.activities.set(key, { task, done, total })
        tell()
      })
    } finally {
      this.activities.delete(key)
      tell()
      this.announceShelf()
    }
  }

  private buildShelf(): Shelf {
    return buildShelf(pairUp(this.library, this.kindle), {
      libraryFolder:
        this.library && displayPath(this.library.folder, this.home),
      libraryProblem: this.library?.problem ?? null,
      kindle: this.describeKindle(),
      hasCalibre: this.calibre.isInstalled,
    })
  }

  private describeKindle(): KindleStatus {
    const { kindle, foundKindleFolder } = this
    const foundFolder =
      foundKindleFolder && displayPath(foundKindleFolder, this.home)
    if (!kindle)
      return {
        folder: null,
        isConnected: false,
        problem: null,
        canEject: false,
        lastSeenAt: null,
        freeSpace: null,
        foundFolder,
      }
    const { isConnected, problem, volume, lastSeenAt, freeSpace } = kindle
    return {
      folder: displayPath(kindle.folder, this.home),
      isConnected,
      problem: isConnected ? problem : null,
      canEject: isConnected && volume !== null,
      lastSeenAt: isConnected ? null : lastSeenAt,
      freeSpace: isConnected ? freeSpace : null,
      foundFolder,
    }
  }

  /** The app's own writes make the watcher scan again, and that scan finds nothing new. */
  private announceShelf(): void {
    const shelf = JSON.stringify(this.buildShelf())
    if (shelf === this.lastShelf) return
    this.lastShelf = shelf
    this.onShelfChanged()
  }
}
