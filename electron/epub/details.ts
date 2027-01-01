import type { Element } from "@xmldom/xmldom"

import type { Details, Series } from "../../shared/domain.ts"
import {
  attribute,
  OPF,
  refinedText,
  type PackageDocument,
} from "./package-document.ts"
import {
  tidyAuthors,
  tidyLine,
  tidyLines,
  tidySeries,
  tidyTags,
} from "./tidy.ts"

/** An `opf:` attribute. EPUB 2 uses them, and some books never declare the prefix. */
const opfAttribute = (element: Element, name: string): string | null =>
  element.getAttributeNS(OPF, name) || attribute(element, `opf:${name}`)

/** The main title, and the subtitles that belong to it. */
export const titleElements = (
  book: PackageDocument,
): { main: Element | null; subtitles: Element[] } => {
  const titles = book.statements("title")
  const typeOf = (element: Element): string | null =>
    refinedText(book, element, "title-type")
  const main =
    titles.find((element) => [null, "main"].includes(typeOf(element))) ??
    titles[0] ??
    null
  return {
    main,
    subtitles: titles.filter(
      (element) => element !== main && typeOf(element) === "subtitle",
    ),
  }
}

/** The creators that are authors. A book with only an editor lists the editor. */
export const authorElements = (book: PackageDocument): Element[] => {
  const creators = book.statements("creator")
  const authors = creators.filter((element) => {
    const role =
      opfAttribute(element, "role") ?? refinedText(book, element, "role")
    return role === null || role === "aut"
  })
  return authors.length > 0 ? authors : creators
}

/** The date of publication, else one that does not say what it is of. The date of the file says so. */
export const dateElement = (book: PackageDocument): Element | null => {
  const dates = book.statements("date")
  const dateOf = (event: string | null): Element | undefined =>
    dates.find((element) => opfAttribute(element, "event") === event)
  return dateOf("publication") ?? dateOf(null) ?? null
}

const readSeries = (book: PackageDocument): Series | null => {
  const named = (name: string): string | null => {
    const meta = book.metas.find(
      (element) =>
        attribute(element, "name") === name &&
        tidyLine(attribute(element, "content")),
    )
    return meta ? attribute(meta, "content") : null
  }
  const calibreSeries = named("calibre:series")
  if (calibreSeries)
    return tidySeries(calibreSeries, named("calibre:series_index"))

  const collection = book.metas.find(
    (element) =>
      attribute(element, "property") === "belongs-to-collection" &&
      tidyLine(element.textContent),
  )
  if (!collection) return null
  return tidySeries(
    collection.textContent,
    refinedText(book, collection, "group-position"),
  )
}

/** calibre writes the year 0101 for "no date". */
const readYear = (book: PackageDocument): string | null => {
  const date = tidyLine(dateElement(book)?.textContent)
  const year = /^\d{4}/.exec(date ?? "")?.[0]
  return year && year !== "0101" ? year : null
}

const readIsbn = (book: PackageDocument): string | null => {
  for (const element of book.statements("identifier")) {
    const text = tidyLine(element.textContent) ?? ""
    const isMarked =
      /^(urn:)?isbn:/i.test(text) ||
      opfAttribute(element, "scheme")?.toUpperCase() === "ISBN"
    const isbn = text.replace(/^(urn:)?isbn:/i, "").replace(/[\s-]/g, "")
    const isIsbn = isMarked
      ? /^(\d{9}[\dX]|\d{13})$/i.test(isbn)
      : /^97[89]\d{10}$/.test(isbn)
    if (isIsbn) return isbn.toUpperCase()
  }
  return null
}

export const readDetails = (book: PackageDocument): Details => {
  const first = (name: string): string | null | undefined =>
    book.statements(name)[0]?.textContent
  const texts = (elements: Element[]): string[] =>
    elements.map((element) => element.textContent ?? "")
  const { main, subtitles } = titleElements(book)
  const language = tidyLine(first("language"))

  return {
    // calibre joins the two with a colon as well.
    title:
      [main, subtitles[0]]
        .map((element) => tidyLine(element?.textContent))
        .filter(Boolean)
        .join(": ") || null,
    authors: tidyAuthors(texts(authorElements(book))),
    series: readSeries(book),
    description: tidyLines(first("description")),
    publisher: tidyLine(first("publisher")),
    year: readYear(book),
    // `und` is the code for "undetermined".
    language: language === "und" ? null : language,
    tags: tidyTags(texts(book.statements("subject"))),
    isbn: readIsbn(book),
  }
}
