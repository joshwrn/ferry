import type { Activity, Book, Details, Reading, Shelf } from "@shared/domain"
import type { Api } from "@shared/ipc"
import { vi, type Mocked } from "vitest"

export const makeBook = (
  id: number,
  name: string,
  details: Partial<Details> = {},
): Book => ({
  id,
  state: "unknown",
  name,
  details: {
    title: name,
    authors: [],
    series: null,
    description: null,
    publisher: null,
    year: null,
    language: null,
    tags: [],
    isbn: null,
    ...details,
  },
  coverKey: null,
  coverType: "image/jpeg",
  reading: null,
  addedAt: id,
  problem: null,
  lock: null,
})

export const makeReading = (reading: Partial<Reading> = {}): Reading => ({
  status: "reading",
  progress: null,
  secondsRead: null,
  lastReadAt: null,
  ...reading,
})

export const makeShelf = (shelf: Partial<Shelf> = {}): Shelf => ({
  libraryFolder: "~/Books",
  libraryProblem: null,
  kindle: {
    folder: null,
    isConnected: false,
    problem: null,
    canEject: false,
    lastSeenAt: null,
    freeSpace: null,
    foundFolder: null,
  },
  hasCalibre: true,
  books: [],
  ...shelf,
})

const NOTHING_ADDED = {
  added: 0,
  alreadyThere: 0,
  unreadable: [],
  unsupported: [],
  needCalibre: [],
}

const NOTHING_SENT = {
  sent: 0,
  failed: [],
  isCutOff: false,
  hasOldCovers: false,
}

/** Puts a main process in `window.api` that a test can change and ask. */
export const installFakeApi = (
  shelf: Shelf = makeShelf(),
): {
  api: Mocked<Api>
  changeShelf: (next: Shelf) => void
  tellActivity: (activity: Activity | null) => void
} => {
  let current = shelf
  const shelfListeners = new Set<() => void>()
  const activityListeners = new Set<(activity: Activity | null) => void>()

  const api: Mocked<Api> = {
    getTheme: vi.fn(async () => "system" as const),
    setTheme: vi.fn(async () => {}),
    getTransparency: vi.fn(async () => true),
    setTransparency: vi.fn(async () => {}),
    getVersion: vi.fn(async () => "1.2.3"),
    checkForUpdates: vi.fn(async () => {}),
    getShelf: vi.fn(async () => current),
    getSetup: vi.fn(async () => ({
      offer: { path: "~/Books", problem: null },
      hasCalibreLibrary: true,
    })),
    chooseFolder: vi.fn(async () => null),
    acceptFolder: vi.fn(async () => {}),
    acceptFoundKindle: vi.fn(async () => {}),
    addFromCalibre: vi.fn(async () => NOTHING_ADDED),
    chooseBooks: vi.fn(async () => null),
    addDropped: vi.fn(async () => NOTHING_ADDED),
    updateBook: vi.fn(async () => {}),
    downloadPicture: vi.fn(async () => new Uint8Array([7])),
    lookUp: vi.fn(async () => []),
    findCovers: vi.fn(async () => []),
    fillIn: vi.fn(async () => ({
      filledIn: 0,
      notFound: [],
      failed: [],
      isCutOff: false,
    })),
    trashBooks: vi.fn(async () => {}),
    openBook: vi.fn(async () => {}),
    showInFinder: vi.fn(async () => {}),
    findOnGoodreads: vi.fn(async () => {}),
    sync: vi.fn(async () => NOTHING_SENT),
    sendToKindle: vi.fn(async () => NOTHING_SENT),
    replaceOnKindle: vi.fn(async () => NOTHING_SENT),
    addFromKindle: vi.fn(async () => NOTHING_ADDED),
    openKindle: vi.fn(async () => {}),
    ejectKindle: vi.fn(async () => {}),
    stop: vi.fn(async () => {}),
    onShelfChanged: vi.fn((listener) => {
      shelfListeners.add(listener)
      return () => shelfListeners.delete(listener)
    }),
    onActivity: vi.fn((listener) => {
      activityListeners.add(listener)
      return () => activityListeners.delete(listener)
    }),
  }
  window.api = api

  return {
    api,
    changeShelf: (next) => {
      current = next
      for (const listener of shelfListeners) listener()
    },
    tellActivity: (activity) => {
      for (const listener of activityListeners) listener(activity)
    },
  }
}
