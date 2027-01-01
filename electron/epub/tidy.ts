import type { Series } from "../../shared/domain.ts"

/** The rules for the values of an EPUB. What is read and what is written both go through them, so a
 * value reads back as it was written. */

export const tidyLine = (text: string | null | undefined): string | null =>
  (text ?? "").replace(/\s+/g, " ").trim() || null

/** Every kind of line end becomes `\n`. */
export const tidyLines = (text: string | null | undefined): string | null =>
  (text ?? "").replace(/\r\n?|[\u0085\u2028\u2029]/g, "\n").trim() || null

const tidyList = (texts: string[], separator: RegExp): string[] =>
  texts
    .flatMap((text) => text.split(separator))
    .map(tidyLine)
    .filter((text) => text !== null)

/** One element can name several people: `Terry Pratchett & Neil Gaiman`. */
export const tidyAuthors = (texts: string[]): string[] =>
  tidyList(texts, /[&;]/)

export const tidyTags = (texts: string[]): string[] => tidyList(texts, /,/)

/** A number without a name is no series, and a missing number is the first book. */
export const tidySeries = (
  name: string | null | undefined,
  number: string | number | null | undefined,
): Series | null => {
  const tidyName = tidyLine(name)
  if (!tidyName) return null
  const position = Number(number)
  const hasNumber = number !== null && number !== undefined && number !== ""
  return {
    name: tidyName,
    number: hasNumber && Number.isFinite(position) ? position : 1,
  }
}
