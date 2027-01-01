export const THEMES = ["system", "light", "dark"] as const

export type Theme = (typeof THEMES)[number]

export type ResolvedTheme = Exclude<Theme, "system">

export type Series = { name: string; number: number }

/** What an EPUB says about its book. Null, or an empty list, is what it does not say. */
export type Details = {
  title: string | null
  authors: string[]
  series: Series | null
  /** HTML, as the EPUB has it. */
  description: string | null
  publisher: string | null
  year: string | null
  /** A language code, such as `en` or `pt-BR`. */
  language: string | null
  tags: string[]
  isbn: string | null
}

/** The details that the user can change. Fonts inside a book can be tied to its identifiers, so the ISBN
 * is only shown. */
export type EditableDetails = Omit<Details, "isbn">

/** The pictures that the app can put in a book as its cover. */
export const COVER_TYPES = ["image/jpeg", "image/png", "image/webp"] as const

export type CoverType = (typeof COVER_TYPES)[number]

/** What an edit changes. What is not in it stays as it is. */
export type Edit = {
  details: Partial<EditableDetails>
  cover: Uint8Array | null
}

/** What a search on the internet found for a book. */
/** The sites that are asked for covers. Each is its own search, so a slow one holds up no other. */
export const COVER_SITES = ["appleBooks", "openLibrary"] as const
export type CoverSite = (typeof COVER_SITES)[number]
/** By its ISBN, a book is one edition at most, found in a second or two. By its title and authors, it is many,
 * and takes much longer. */
export const LOOK_UP_WAYS = ["isbn", "title"] as const
export type LookUpWay = (typeof LOOK_UP_WAYS)[number]
/** One edition that a search found. */
export type FoundDetails = {
  /** The same edition has the same one in each search. */
  id: string
  details: EditableDetails
  cover: FoundCover | null
}

/** A cover of some edition of a book, on a website. */
export type FoundCover = {
  /** The name of the website. */
  source: string
  /** The address of a small picture, to choose from. */
  preview: string
  /** The address of the large one. */
  address: string
  /** The title and the author are the same, and not only alike. */
  isSure: boolean
}

/** How a book on the Mac and its copy on the Kindle compare.
 * - `unknown`: no Kindle was seen yet.
 * - `changed`: the Kindle has the same text under older details or another cover.
 * - `otherEdition`: the Kindle has a book of the same name with another text. */
export type BookState =
  | "unknown"
  | "synced"
  | "changed"
  | "missing"
  | "otherEdition"
  | "onlyOnKindle"
  | "unreadable"

/** Whether a Sync sends a book. */
export const needsSending = ({ state }: { state: BookState }): boolean =>
  state === "missing" || state === "changed"

export type ReadingStatus = "reading" | "onHold" | "finished" | "abandoned"

/** What KOReader says about the reading of a book. */
export type Reading = {
  status: ReadingStatus
  /** From 0 to 1. KOReader does not always say it. */
  progress: number | null
  secondsRead: number | null
  /** In milliseconds. */
  lastReadAt: number | null
}

export type Book = {
  id: number
  state: BookState
  /** The title, or the file name of a book without one. */
  name: string
  details: Details
  /** Names the cover in a `cover://` address. Null when the book has no cover. */
  coverKey: string | null
  /** The type that a new cover must have, or null for a kind that the app cannot replace. */
  coverType: CoverType | null
  /** Null for a book that was never opened on the Kindle. */
  reading: Reading | null
  /** When the book came into the Library, in milliseconds. */
  addedAt: number
  /** Why the EPUB cannot be read. */
  problem: string | null
  /** Why the EPUB cannot be edited. */
  lock: string | null
}

/** Whether Fill in can add something to a book. `missingDetails` has the same rule. */
export const isIncomplete = ({ details }: { details: Details }): boolean =>
  details.description === null || details.tags.length === 0

export type Shelf = {
  /** Null until the user chooses a Library. */
  libraryFolder: string | null
  /** Why the Library cannot be shown, such as a folder that is gone. */
  libraryProblem: string | null
  kindle: KindleStatus
  /** Whether calibre is on this Mac, for other formats and for a search. */
  hasCalibre: boolean
  /** Every book in the Library, and every one that is only on the Kindle. */
  books: Book[]
}

export type KindleStatus = {
  /** Null until the user chooses a folder on the Kindle. */
  folder: string | null
  isConnected: boolean
  /** Why its folder cannot be read, while it is connected. */
  problem: string | null
  canEject: boolean
  /** When the app last saw the folder, while the Kindle is away. */
  lastSeenAt: number | null
  /** In bytes, while the Kindle is connected. */
  freeSpace: number | null
  /** KOReader's own book folder on a connected Kindle, while none is chosen. */
  foundFolder: string | null
}

/** The two places that hold books. */
export const SIDES = ["library", "kindle"] as const

export type Side = (typeof SIDES)[number]

/** A folder the user may take, or the reason it cannot be used. */
export type FolderOffer = { path: string; problem: string | null }

export type Setup = { offer: FolderOffer; hasCalibreLibrary: boolean }

export type AddResult = {
  added: number
  alreadyThere: number
  /** File names. */
  unreadable: string[]
  unsupported: string[]
  /** Books in a format that only calibre can read, while it is not on this Mac. */
  needCalibre: string[]
}

export type FillInResult = {
  filledIn: number
  /** The names of the books for which the search found nothing to add. */
  notFound: string[]
  /** The names of the books for which the search or the save failed. */
  failed: string[]
  /** The internet, or the sites, stopped answering before the end. */
  isCutOff: boolean
}

export type SendResult = {
  sent: number
  /** The names of the books that could not be sent. */
  failed: string[]
  /** The Kindle went away before the end. */
  isCutOff: boolean
  /** KOReader may go on showing the old covers of what was sent. */
  hasOldCovers: boolean
}

/** What takes main long enough for the user to want to stop it. */
export const TASKS = ["add", "send", "fillIn", "lookUp"] as const

export type Task = (typeof TASKS)[number]

/** What main is busy with. A look-up shows in its own dialog. */
export type Activity = {
  task: Exclude<Task, "lookUp">
  done: number
  total: number
}
