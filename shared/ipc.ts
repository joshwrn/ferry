import type {
  Activity,
  AddResult,
  Edit,
  FolderOffer,
  SendResult,
  Setup,
  Shelf,
  Side,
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
  trashBooks: (ids: number[]) => Promise<void>
  showInFinder: (id: number) => Promise<void>

  /** Sends every book that the Kindle does not have, or has in an older form. */
  sync: () => Promise<SendResult>
  sendToKindle: (ids: number[]) => Promise<SendResult>
  replaceOnKindle: (id: number) => Promise<SendResult>
  stopSending: () => Promise<void>
  addFromKindle: (ids: number[]) => Promise<AddResult>
  ejectKindle: () => Promise<void>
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
  chooseFolder: "folder:choose",
  acceptFolder: "folder:accept",
  acceptFoundKindle: "kindle:accept-found",
  addFromCalibre: "books:add-from-calibre",
  chooseBooks: "books:choose",
  addDropped: "books:add-dropped",
  updateBook: "books:update",
  trashBooks: "books:trash",
  showInFinder: "books:show-in-finder",
  sync: "kindle:sync",
  sendToKindle: "kindle:send",
  replaceOnKindle: "kindle:replace",
  stopSending: "kindle:stop-sending",
  addFromKindle: "books:add-from-kindle",
  ejectKindle: "kindle:eject",
  onShelfChanged: "shelf:changed",
  onActivity: "activity",
} as const satisfies Record<keyof Api, string>

declare global {
  interface Window {
    api: Api
  }
}
