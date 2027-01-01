import type {
  Activity,
  AddResult,
  FolderOffer,
  Setup,
  Shelf,
  Theme,
} from "./domain.ts"

/** What the page can ask main. The page names a book by its number. */
export type Requests = {
  getTheme: () => Promise<Theme>
  setTheme: (theme: Theme) => Promise<void>
  getTransparency: () => Promise<boolean>
  setTransparency: (isTransparent: boolean) => Promise<void>

  getShelf: () => Promise<Shelf>
  getSetup: () => Promise<Setup>
  /** Asks the user for a folder. Null when the user picks none. */
  chooseLibraryFolder: () => Promise<FolderOffer | null>
  /** Takes the folder that main offered last, so the page never names one. */
  acceptLibraryFolder: () => Promise<void>
  addFromCalibre: () => Promise<AddResult>
  /** Asks the user for books. Null when the user picks none. */
  chooseBooks: () => Promise<AddResult | null>
  addDropped: (files: File[]) => Promise<AddResult>
  trashBooks: (ids: number[]) => Promise<void>
  showInFinder: (id: number) => Promise<void>
}

type Listen<TValue> = (listener: (value: TValue) => void) => () => void

/** What main tells the page. Each gives back what stops it. */
export type Events = {
  onShelfChanged: Listen<void>
  onActivity: Listen<Activity | null>
}

/** Everything the page can reach outside itself, as `window.api`. */
export type Api = Requests & Events

/** One channel for each call. The preload exposes them one by one, so the page cannot name a channel
 * that is not here. */
export const CHANNELS = {
  getTheme: "theme:get",
  setTheme: "theme:set",
  getTransparency: "transparency:get",
  setTransparency: "transparency:set",
  getShelf: "shelf:get",
  getSetup: "setup:get",
  chooseLibraryFolder: "library:choose",
  acceptLibraryFolder: "library:accept",
  addFromCalibre: "books:add-from-calibre",
  chooseBooks: "books:choose",
  addDropped: "books:add-dropped",
  trashBooks: "books:trash",
  showInFinder: "books:show-in-finder",
  onShelfChanged: "shelf:changed",
  onActivity: "activity",
} as const satisfies Record<keyof Api, string>

declare global {
  interface Window {
    api: Api
  }
}
