import { z } from "zod"
import type { Book, EditableDetails, Edit } from "@shared/domain"

import { htmlOfDescription, textOfDescription } from "@/lib/description"

// Zod otherwise tries to compile its checks with `eval`, which the page forbids.
z.config({ jitless: true })

/** What the fields of the form hold. All of it is text, and an empty one is a detail that the book does
 * not have. */
export const detailsSchema = z.object({
  title: z.string().regex(/\S/, "A book needs a title."),
  authors: z.string().regex(/[^\s&;]/, "A book needs an author."),
  series: z.string(),
  seriesNumber: z
    .string()
    .refine((text) => Number.isFinite(Number(text)), "Such as 2 or 2.5"),
  description: z.string(),
  publisher: z.string(),
  year: z.string().regex(/^\s*(?:\d{4}\s*)?$/, "Four digits, such as 1965"),
  language: z.string(),
  tags: z.string(),
  /** A new cover as a `data:` address. */
  cover: z.string(),
})

export type DetailsValues = z.infer<typeof detailsSchema>

export const valuesOf = ({
  details,
}: {
  details: EditableDetails
}): DetailsValues => ({
  title: details.title ?? "",
  authors: details.authors.join(" & "),
  series: details.series?.name ?? "",
  seriesNumber: details.series ? String(details.series.number) : "",
  description: textOfDescription(details.description ?? ""),
  publisher: details.publisher ?? "",
  year: details.year ?? "",
  language: details.language ?? "",
  tags: details.tags.join(", "),
  cover: "",
})

/** The fields that have another value, with that value. */
export type Changes = Partial<DetailsValues>

export const changesBetween = (
  before: DetailsValues,
  after: DetailsValues,
): Changes =>
  Object.fromEntries(
    detailsSchema
      .keyof()
      .options.filter((name) => before[name] !== after[name])
      .map((name) => [name, after[name]]),
  )

export const isEmpty = (changes: Changes): boolean =>
  Object.keys(changes).length === 0

const bytesOf = (dataAddress: string): Uint8Array =>
  Uint8Array.fromBase64(dataAddress.slice(dataAddress.indexOf(",") + 1))

/** What to change in the book. Only what the user changed is in it, so a description that was not
 * touched keeps its bold and its links. Main tidies the values, and splits the lists. */
export const editOf = (book: Book, changes: Changes): Edit => {
  const { title, authors, description, publisher, year, language, tags } =
    changes
  const details: Edit["details"] = {}
  if (title !== undefined) details.title = title
  if (authors !== undefined) details.authors = [authors]
  if (changes.series !== undefined || changes.seriesNumber !== undefined) {
    const { series, seriesNumber } = { ...valuesOf(book), ...changes }
    details.series = { name: series, number: Number(seriesNumber.trim() || 1) }
  }
  if (description !== undefined)
    details.description = htmlOfDescription(description)
  if (publisher !== undefined) details.publisher = publisher
  if (year !== undefined) details.year = year
  if (language !== undefined) details.language = language
  if (tags !== undefined) details.tags = [tags]
  return { details, cover: changes.cover ? bytesOf(changes.cover) : null }
}
