import type { BookFile, KindleFile } from "./book-files.ts"
import type { Epub } from "./epub/index.ts"
import { canonical } from "./files.ts"

/** A book on the Mac with its copy on the Kindle, or one of the two alone. */
export type Pair =
  | {
      state: "synced" | "changed" | "otherEdition"
      library: BookFile
      kindle: KindleFile
    }
  | {
      state: "missing" | "unknown" | "unreadable"
      library: BookFile
      kindle: null
    }
  | { state: "onlyOnKindle"; library: null; kindle: KindleFile }

/** The full title and the first author. A book without a title has no name to be known by. */
export const nameKey = (epub: Epub | null): string | null => {
  const title = epub?.details.title
  return title ? canonical(`${title}\n${epub.details.authors[0] ?? ""}`) : null
}

/** What makes two files the same book, the surest first. */
const RULES: {
  state: "synced" | "changed" | "otherEdition"
  keyOf: (file: BookFile) => string | null
}[] = [
  { state: "synced", keyOf: ({ epub }) => epub?.contentsKey ?? null },
  { state: "changed", keyOf: ({ epub }) => epub?.textKey ?? null },
  { state: "otherEdition", keyOf: ({ epub }) => nameKey(epub) },
]

/** Pairs each book on the Mac with at most one on the Kindle. `onKindle` is null when no Kindle was
 * ever seen. Only `synced` and `changed` say that the text is the same, and only then may one file
 * overwrite the other (`docs/adr/0002-books-are-paired-by-their-text.md`). */
export const pairBooks = (
  inLibrary: BookFile[],
  onKindle: KindleFile[] | null,
): Pair[] => {
  const pairs: Pair[] = []
  const libraryLeft = new Set(inLibrary)
  const kindleLeft = new Set(onKindle)

  for (const { state, keyOf } of RULES) {
    const byKey = Map.groupBy(kindleLeft, keyOf)
    for (const library of libraryLeft) {
      const key = keyOf(library)
      const kindle = key === null ? undefined : byKey.get(key)?.shift()
      if (!kindle) continue
      pairs.push({ state, library, kindle })
      libraryLeft.delete(library)
      kindleLeft.delete(kindle)
    }
  }

  for (const library of libraryLeft) {
    const state = onKindle ? "missing" : "unknown"
    pairs.push({
      state: library.epub ? state : "unreadable",
      library,
      kindle: null,
    })
  }
  for (const kindle of kindleLeft)
    pairs.push({ state: "onlyOnKindle", library: null, kindle })
  return pairs
}
