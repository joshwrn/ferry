import { mkdir } from "node:fs/promises"
import { homedir } from "node:os"
import path from "node:path"

import type {
  Activity,
  AddResult,
  FolderOffer,
  Setup,
  Shelf,
} from "../shared/domain.ts"
import type { BookFile } from "./book-files.ts"
import { checkFolder, displayPath, findCalibreLibrary } from "./folders.ts"
import { runJob } from "./jobs.ts"
import { Library } from "./library.ts"
import type { SettingsStore } from "./settings.ts"
import { buildShelf } from "./shelf.ts"
import { watchFolder } from "./watch.ts"

export type Listeners = {
  onShelfChanged: () => void
  onActivity: (activity: Activity | null) => void
}

/** How often a Library that is gone is looked for. No watcher sees a folder that is not there. */
const RETRY_TIME = 3000

/** What the app can do with books. It knows nothing of windows, so `ipc.ts` gives it what the user
 * picked. */
export class Bookshelf {
  private readonly settings: SettingsStore
  private readonly listeners: Listeners
  private readonly home: string
  private library: Library | null = null
  private stopWatching: (() => void) | null = null
  private retry: NodeJS.Timeout | undefined
  private offeredFolder: string | null = null
  private lastShelf = ""
  private firstScan: Promise<void>
  private waitingScan: Promise<void> | null = null

  public constructor(
    settings: SettingsStore,
    listeners: Listeners,
    home: string = homedir(),
  ) {
    this.settings = settings
    this.listeners = listeners
    this.home = home
    this.openLibrary()
    this.firstScan = this.scan()
  }

  public async getShelf(): Promise<Shelf> {
    await this.firstScan
    return buildShelf(this.library, this.home)
  }

  /** Brings the books up to date with the disk. */
  public scan(): Promise<void> {
    // A scan that has not started will see this change as well.
    this.waitingScan ??= runJob(async () => {
      this.waitingScan = null
      await this.library?.scan()
    }).then(() => {
      this.keepWatching()
      this.announceShelf()
    })
    return this.waitingScan
  }

  public getSetup(): Setup {
    return {
      offer: this.offerLibraryFolder(path.join(this.home, "Books")),
      hasCalibreLibrary: findCalibreLibrary(this.home) !== null,
    }
  }

  /** Checks a folder for the user, and keeps it for `acceptLibraryFolder`. */
  public offerLibraryFolder(folder: string): FolderOffer {
    const problem = checkFolder("library", folder, {
      home: this.home,
      calibreLibrary: findCalibreLibrary(this.home),
      otherFolder: this.settings.get("kindleFolder"),
    })
    this.offeredFolder = problem ? null : folder
    return { path: displayPath(folder, this.home), problem }
  }

  /** Takes the folder that was offered last, and makes it when it is not there. */
  public async acceptLibraryFolder(): Promise<void> {
    const folder = this.offeredFolder
    if (!folder) throw new Error("Choose a folder first.")
    await mkdir(folder, { recursive: true })
    this.settings.set({ libraryFolder: folder })
    this.openLibrary()
    this.firstScan = this.scan()
    await this.firstScan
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

  public async trash(
    ids: number[],
    moveToTrash: (path: string) => Promise<void>,
  ): Promise<void> {
    await runJob(async () => {
      await this.library?.trash(ids, moveToTrash)
    })
    this.announceShelf()
  }

  public findFile(id: number): BookFile | undefined {
    return this.library?.find(id)
  }

  public findCoverFile(key: string): string | undefined {
    return this.library?.files.find(({ epub }) => epub?.contentsKey === key)
      ?.path
  }

  private openLibrary(): void {
    this.stopWatching?.()
    this.stopWatching = null
    const folder = this.settings.get("libraryFolder")
    this.library = folder ? new Library(folder) : null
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
    )
  }

  /** A job that the status bar shows while it runs. */
  private async runVisibly<TResult>(
    label: string,
    job: (
      onProgress: (done: number, total: number) => void,
    ) => Promise<TResult>,
  ): Promise<TResult> {
    try {
      return await runJob(() =>
        job((done, total) => this.listeners.onActivity({ label, done, total })),
      )
    } finally {
      this.listeners.onActivity(null)
      this.announceShelf()
    }
  }

  /** The app's own writes make the watcher scan again, and that scan finds nothing new. */
  private announceShelf(): void {
    const shelf = JSON.stringify(buildShelf(this.library, this.home))
    if (shelf === this.lastShelf) return
    this.lastShelf = shelf
    this.listeners.onShelfChanged()
  }
}
