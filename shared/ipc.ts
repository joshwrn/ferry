import type {
  Activity,
  AddResult,
  CoverSite,
  Edit,
  FillInResult,
  FolderOffer,
  FoundCover,
  FoundDetails,
  LookUpWay,
  SendResult,
  Setup,
  Shelf,
  Side,
  Theme,
  Task,
} from "./domain.ts"

/** What the page can ask main. The page names a book by its number. */
export type Requests = {
  getTheme: () => Promise<Theme>
  setTheme: (theme: Theme) => Promise<void>
  getTransparency: () => Promise<boolean>
  setTransparency: (isTransparent: boolean) => Promise<void>
  getVersion: () => Promise<string>
  /** Looks for a newer Ferry and says in a dialog what it found. Ends when the user closes the dialog. */
  checkForUpdates: () => Promise<void>

  getShelf: () => Promise<Shelf>
  getSetup: () => Promise<Setup>
  /** Asks the user for a folder. Null when the user picks none. */
  chooseFolder: (side: Side) => Promise<FolderOffer | null>
  /** Takes the folder that main offered last, so the page never names one. */
  acceptFolder: (side: Side) => Promise<void>
  /** Takes the folder of the Kindle that main found. */
  acceptFoundKindle: () => Promise<void>
  addFromCalibre: () => Promise<AddResult>
  /** Asks the user for books. Null when the user picks none. */
  chooseBooks: () => Promise<AddResult | null>
  addDropped: (files: File[]) => Promise<AddResult>
  /** Writes an edit into the book itself. */
  updateBook: (id: number, edit: Edit) => Promise<void>
  /** Gets a picture from a website: one that the user dropped, or one that a search found. */
  downloadPicture: (address: string) => Promise<Uint8Array>
  /** Searches for a book on the internet, and gives the best match first. */
  lookUp: (id: number, way: LookUpWay) => Promise<FoundDetails[]>
  /** Searches one website for covers of a book. */
  findCovers: (id: number, site: CoverSite) => Promise<FoundCover[]>
  /** Searches for books one after another, and adds what they do not have. */
  fillIn: (ids: number[]) => Promise<FillInResult>
  trashBooks: (ids: number[]) => Promise<void>
  /** Opens a book in the app that macOS has for EPUBs. */
  openBook: (id: number) => Promise<void>
  showInFinder: (id: number) => Promise<void>
  /** Opens the search of Goodreads for a book, in the browser. */
  findOnGoodreads: (id: number) => Promise<void>

  /** Sends every book that the Kindle does not have, or has in an older form. */
  sync: () => Promise<SendResult>
  sendToKindle: (ids: number[]) => Promise<SendResult>
  replaceOnKindle: (id: number) => Promise<SendResult>
  addFromKindle: (ids: number[]) => Promise<AddResult>
  openKindle: () => Promise<void>
  ejectKindle: () => Promise<void>
  /** Ends all that was asked for of this kind. A book that is on its way to the Kindle still arrives. */
  stop: (task: Task) => Promise<void>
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
  getVersion: "version:get",
  checkForUpdates: "updates:check",
  getShelf: "shelf:get",
  getSetup: "setup:get",
  chooseFolder: "folder:choose",
  acceptFolder: "folder:accept",
  acceptFoundKindle: "kindle:accept-found",
  addFromCalibre: "books:add-from-calibre",
  chooseBooks: "books:choose",
  addDropped: "books:add-dropped",
  updateBook: "books:update",
  downloadPicture: "picture:download",
  lookUp: "books:look-up",
  findCovers: "books:find-covers",
  fillIn: "books:fill-in",
  trashBooks: "books:trash",
  openBook: "books:open",
  showInFinder: "books:show-in-finder",
  findOnGoodreads: "books:find-on-goodreads",
  sync: "kindle:sync",
  sendToKindle: "kindle:send",
  replaceOnKindle: "kindle:replace",
  addFromKindle: "books:add-from-kindle",
  openKindle: "kindle:open",
  ejectKindle: "kindle:eject",
  stop: "activity:stop",
  onShelfChanged: "shelf:changed",
  onActivity: "activity",
} as const satisfies Record<keyof Api, string>

declare global {
  interface Window {
    api: Api
  }
}
