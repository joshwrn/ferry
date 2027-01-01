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

export type Book = {
  id: number
  /** The title, or the file name of a book without one. */
  name: string
  details: Details
  /** Names the cover in a `cover://` address. Null when the book has no cover. */
  coverKey: string | null
  /** When the book came into the Library, in milliseconds. */
  addedAt: number
  /** Why the EPUB cannot be read. */
  problem: string | null
  /** Why the EPUB cannot be edited. */
  lock: string | null
}

export type Shelf = {
  /** Null until the user chooses a Library. */
  libraryFolder: string | null
  /** Why the Library cannot be shown, such as a folder that is gone. */
  libraryProblem: string | null
  books: Book[]
}

/** A folder the user may take, or the reason it cannot be used. */
export type FolderOffer = { path: string; problem: string | null }

export type Setup = { offer: FolderOffer; hasCalibreLibrary: boolean }

export type AddResult = {
  added: number
  alreadyThere: number
  /** File names. */
  unreadable: string[]
  unsupported: string[]
}

/** What main is busy with. */
export type Activity = { label: string; done: number; total: number }
