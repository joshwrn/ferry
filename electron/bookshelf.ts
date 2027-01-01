import { mkdir } from "node:fs/promises"
import { homedir } from "node:os"
import path from "node:path"

import {
  needsSending,
  type Activity,
  type AddResult,
  type Edit,
  type FolderOffer,
  type KindleStatus,
  type SendResult,
  type Setup,
  type Shelf,
  type Side,
} from "../shared/domain.ts"
import type { BookFile } from "./book-files.ts"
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
  /** Stops every send that was asked for since the last Stop. */
  private sending = new AbortController()

  public constructor({
    settings,
    dataFolder,
    onShelfChanged,
    onActivity,
    keepCover,
    home = homedir(),
    volumes = VOLUMES,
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
  }) {
    this.settings = settings
    this.dataFolder = dataFolder
    this.onShelfChanged = onShelfChanged
    this.onActivity = onActivity
    this.keepCover = keepCover
    this.home = home
    this.volumes = volumes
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
    this.stopSending()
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
    return this.runVisibly("Adding books", async (onProgress) => {
      if (!this.library) throw new Error("Choose a Library folder first.")
      return this.library.add(sources, onProgress)
    })
  }

  /** Copies books that are only on the Kindle into the Library. */
  public addFromKindle(ids: number[]): Promise<AddResult> {
    return this.runVisibly("Adding books", async (onProgress) => {
      const { library, kindle } = this.bothSides()
      await kindle.scanOrFail()
      const sources = pairUp(library, kindle).flatMap((pair) =>
        pair.state === "onlyOnKindle" && ids.includes(pair.kindle.id)
          ? [pair.kindle.path]
          : [],
      )
      try {
        return await library.add(sources, onProgress)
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

  /** Lets the book that is on its way arrive, and sends no more. */
  public stopSending(): void {
    this.sending.abort()
    this.sending = new AbortController()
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
    const { signal } = this.sending
    return this.runVisibly(
      "Sending",
      async (onProgress) => {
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
        const result = await kindle.send(deliveries, {
          onProgress: (done) => {
            onProgress(done, deliveries.length)
            this.announceShelf()
          },
          shouldStop: () => signal.aborted,
        })
        await kindle.scan()
        return { ...result, isCutOff: result.isCutOff || !kindle.isConnected }
      },
      { canStop: true },
    )
  }

  private openLibrary(): void {
    this.stopWatching?.()
    this.stopWatching = null
    const folder = this.settings.get("libraryFolder")
    this.library = folder ? new Library(folder) : null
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
  private async runVisibly<TResult>(
    label: string,
    job: (
      onProgress: (done: number, total: number) => void,
    ) => Promise<TResult>,
    { canStop } = { canStop: false },
  ): Promise<TResult> {
    try {
      return await runJob(() =>
        job((done, total) => this.onActivity({ label, done, total, canStop })),
      )
    } finally {
      this.onActivity(null)
      this.announceShelf()
    }
  }

  private buildShelf(): Shelf {
    return buildShelf(
      pairUp(this.library, this.kindle),
      {
        libraryFolder:
          this.library && displayPath(this.library.folder, this.home),
        libraryProblem: this.library?.problem ?? null,
      },
      this.describeKindle(),
    )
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
