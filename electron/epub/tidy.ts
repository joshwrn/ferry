import type { EditableDetails, Series } from "../../shared/domain.ts"

/** The rules for the values of an EPUB. What is read and what is written both go through them, so a
 * value reads back as it was written. */

/** A paste can bring characters that XML does not allow, such as the one that ends a page. */
const withoutForbidden = (text: string | null | undefined): string =>
  (text ?? "").replace(
    /[^\t\n\r\u{20}-\u{d7ff}\u{e000}-\u{fffd}\u{10000}-\u{10ffff}]/gu,
    "",
  )

export const tidyLine = (text: string | null | undefined): string | null =>
  withoutForbidden(text).replace(/\s+/g, " ").trim() || null

/** Every kind of line end becomes `\n`. */
export const tidyLines = (text: string | null | undefined): string | null =>
  withoutForbidden(text)
    .replace(/\r\n?|[\u0085\u2028\u2029]/g, "\n")
    .trim() || null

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

/** `und` is the code for "undetermined". */
export const tidyLanguage = (
  text: string | null | undefined,
): string | null => {
  const language = tidyLine(text)
  return language === "und" ? null : language
}

/** The year of a date. calibre writes the year 0101 for "no date". */
export const tidyYear = (text: string | null | undefined): string | null => {
  const year = /^\d{4}/.exec(tidyLine(text) ?? "")?.[0]
  return year && year !== "0101" ? year : null
}

/** The details as they will read back from the EPUB. */
export const tidyDetails = (details: EditableDetails): EditableDetails => ({
  title: tidyLine(details.title),
  authors: tidyAuthors(details.authors),
  series:
    details.series && tidySeries(details.series.name, details.series.number),
  description: tidyLines(details.description),
  publisher: tidyLine(details.publisher),
  year: tidyYear(details.year),
  language: tidyLanguage(details.language),
  tags: tidyTags(details.tags),
})
