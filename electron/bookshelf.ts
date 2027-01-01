import { mkdir } from "node:fs/promises"
import { homedir } from "node:os"
import path from "node:path"

import type {
  Activity,
  AddResult,
  FolderOffer,
  KindleStatus,
  SendResult,
  Setup,
  Shelf,
  Side,
} from "../shared/domain.ts"
import type { BookFile } from "./book-files.ts"
import { checkFolder, displayPath, findCalibreLibrary } from "./folders.ts"
import { runJob } from "./jobs.ts"
import {
  findKindleFolder,
  Kindle,
  spaceNeeded,
  VOLUMES,
  volumeOf,
  type Delivery,
} from "./kindle.ts"
import { Library } from "./library.ts"
import { needsSending, pairBooks, type Pair } from "./pairs.ts"
import type { SettingsStore } from "./settings.ts"
import { buildShelf } from "./shelf.ts"
import { watchFolder } from "./watch.ts"

const inMegabytes = (bytes: number): string => `${Math.ceil(bytes / 1e6)} MB`

/** How often a Library that is gone is looked for. No watcher sees a folder that is not there. */
const RETRY_TIME = 3000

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
  private shouldStopSending = false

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
      // One bad answer of the Kindle must not hide the Library.
      await this.kindle?.scan().catch(console.error)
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
    return this.add(
      this.pairUp().flatMap(({ state, kindle }) =>
        state === "onlyOnKindle" && kindle && ids.includes(kindle.id)
          ? [kindle.path]
          : [],
      ),
    )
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
    )
  }

  /** Lets the book that is on its way arrive, and sends no more. */
  public stopSending(): void {
    this.shouldStopSending = true
  }

  public async ejectKindle(
    eject: (volume: string) => Promise<void>,
  ): Promise<void> {
    await runJob(async () => {
      const volume = this.kindle && volumeOf(this.kindle.folder)
      if (!volume) throw new Error("This folder is not on a Kindle.")
      await eject(volume)
      await this.kindle?.scan()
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

  private pairUp(): Pair[] {
    const isKnown = this.kindle !== null && this.kindle.lastSeenAt !== null
    return pairBooks(
      this.library?.files ?? [],
      isKnown ? (this.kindle?.files ?? []) : null,
    )
  }

  private send(isWanted: (pair: Pair) => boolean): Promise<SendResult> {
    this.shouldStopSending = false
    return this.runVisibly(
      "Syncing",
      async (onProgress) => {
        const { library, kindle } = this
        if (!library || !kindle)
          throw new Error("Choose the folder of your Kindle first.")
        await library.scan()
        if (library.problem)
          throw new Error(`The Library cannot be used. ${library.problem}`)
        await kindle.scan()
        if (!kindle.isConnected) throw new Error("The Kindle is not connected.")

        const deliveries = this.pairUp()
          .filter(isWanted)
          .flatMap(({ library: book, kindle: replaces }): Delivery[] =>
            book ? [{ book, replaces }] : [],
          )
        const needed = spaceNeeded(deliveries)
        if (kindle.freeSpace !== null && needed > kindle.freeSpace)
          throw new Error(
            `The Kindle has ${inMegabytes(kindle.freeSpace)} free, and these books need ${inMegabytes(needed)}.`,
          )

        const result = await kindle.send(deliveries, {
          onProgress: (done) => {
            onProgress(done, deliveries.length)
            this.announceShelf()
          },
          shouldStop: () => this.shouldStopSending,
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
    for (const { state, kindle } of this.pairUp()) {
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
      this.pairUp(),
      {
        libraryFolder:
          this.library && displayPath(this.library.folder, this.home),
        libraryProblem: this.library?.problem ?? null,
      },
      this.describeKindle(),
    )
  }

  private describeKindle(): KindleStatus {
    const { kindle } = this
    const isConnected = kindle?.isConnected ?? false
    return {
      folder: kindle && displayPath(kindle.folder, this.home),
      isConnected,
      canEject:
        isConnected && kindle !== null && volumeOf(kindle.folder) !== null,
      lastSeenAt: isConnected ? null : (kindle?.lastSeenAt ?? null),
      freeSpace: isConnected ? (kindle?.freeSpace ?? null) : null,
      foundFolder:
        this.foundKindleFolder &&
        displayPath(this.foundKindleFolder, this.home),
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
