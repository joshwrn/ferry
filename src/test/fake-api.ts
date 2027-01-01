import type { Activity, Book, Details, Shelf } from "@shared/domain"
import type { Api } from "@shared/ipc"
import { vi, type Mocked } from "vitest"

export const makeBook = (
  id: number,
  name: string,
  details: Partial<Details> = {},
): Book => ({
  id,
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
  addedAt: id,
  problem: null,
  lock: null,
})

export const makeShelf = (shelf: Partial<Shelf> = {}): Shelf => ({
  libraryFolder: "~/Books",
  libraryProblem: null,
  books: [],
  ...shelf,
})

const NOTHING_ADDED = {
  added: 0,
  alreadyThere: 0,
  unreadable: [],
  unsupported: [],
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
    getShelf: vi.fn(async () => current),
    getSetup: vi.fn(async () => ({
      offer: { path: "~/Books", problem: null },
      hasCalibreLibrary: true,
    })),
    chooseLibraryFolder: vi.fn(async () => null),
    acceptLibraryFolder: vi.fn(async () => {}),
    addFromCalibre: vi.fn(async () => NOTHING_ADDED),
    chooseBooks: vi.fn(async () => null),
    addDropped: vi.fn(async () => NOTHING_ADDED),
    trashBooks: vi.fn(async () => {}),
    showInFinder: vi.fn(async () => {}),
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
