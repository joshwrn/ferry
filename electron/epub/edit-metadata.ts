import { XMLSerializer, type Element } from "@xmldom/xmldom"

import type { EditableDetails } from "../../shared/domain.ts"
import {
  authorElements,
  isPublicationDate,
  seriesElements,
  titleElements,
} from "./details.ts"
import {
  attribute,
  DC,
  elementsNamed,
  OPF,
  type PackageDocument,
} from "./package-document.ts"

/** Takes an element out, with what refines it and the space before it. */
const remove = (book: PackageDocument, element: Element): void => {
  // It is out already, as an element that refines itself is the second time.
  if (!element.parentNode) return
  const before = element.previousSibling
  if (before?.nodeType === element.TEXT_NODE && !before.nodeValue?.trim())
    before.parentNode?.removeChild(before)
  element.parentNode.removeChild(element)
  for (const refinement of book.refinements(element)) remove(book, refinement)
}

/** The `<metadata>` of a book with new values, as text. `coverId` names the item of its cover, and null
 * leaves the cover as it is. */
export const editMetadata = (
  book: PackageDocument,
  changes: Partial<EditableDetails>,
  coverId: string | null,
): string => {
  const { document } = book
  const titles = titleElements(book)
  const authors = authorElements(book)
  // Old books hold their details in a `<dc-metadata>` of their own.
  const home = titles.main?.parentNode ?? book.metadata

  const insert = (element: Element, before: Element | null): void => {
    if (!before) home.appendChild(document.createTextNode("\n    "))
    ;(before?.parentNode ?? home).insertBefore(element, before)
  }
  const addStatement = (
    name: string,
    text: string,
    before: Element | null = null,
  ): Element => {
    const element = document.createElementNS(DC, `dc:${name}`)
    element.appendChild(document.createTextNode(text))
    insert(element, before)
    return element
  }
  const addMeta = (name: string, content: string): void => {
    const element = document.createElementNS(OPF, "meta")
    element.setAttribute("name", name)
    element.setAttribute("content", content)
    insert(element, null)
  }
  const removeAll = (elements: Element[]): void => {
    for (const element of elements) remove(book, element)
  }
  const removeMetas = (name: string): void =>
    removeAll(book.metas.filter((meta) => attribute(meta, "name") === name))
  const replaceStatements = (name: string, texts: (string | null)[]): void => {
    removeAll(elementsNamed(book.metadata, name))
    for (const text of texts) if (text) addStatement(name, text)
  }

  if (changes.title !== undefined) {
    // KOReader reads only the first title.
    const first = elementsNamed(book.metadata, "title")[0] ?? null
    if (changes.title) addStatement("title", changes.title, first)
    removeAll([titles.main, ...titles.subtitles].filter((old) => old !== null))
    removeMetas("calibre:title_sort")
  }
  if (changes.authors) {
    for (const author of changes.authors) {
      const element = addStatement("creator", author, authors[0])
      if (!book.isEpub3) element.setAttributeNS(OPF, "opf:role", "aut")
    }
    removeAll(authors)
  }
  if (changes.series !== undefined) {
    const { calibre, collections } = seriesElements(book)
    removeAll([...calibre, ...collections])
    if (changes.series) {
      // KOReader needs them in this order.
      addMeta("calibre:series", changes.series.name)
      addMeta("calibre:series_index", String(changes.series.number))
    }
  }
  if (changes.year !== undefined) {
    removeAll(elementsNamed(book.metadata, "date").filter(isPublicationDate))
    if (changes.year) addStatement("date", changes.year)
  }
  if (changes.description !== undefined)
    replaceStatements("description", [changes.description])
  if (changes.publisher !== undefined)
    replaceStatements("publisher", [changes.publisher])
  // An EPUB must have a language.
  if (changes.language !== undefined)
    replaceStatements("language", [changes.language ?? "und"])
  if (changes.tags) replaceStatements("subject", changes.tags)
  if (coverId !== null) {
    removeMetas("cover")
    addMeta("cover", coverId)
  }
  return new XMLSerializer().serializeToString(book.metadata)
}
