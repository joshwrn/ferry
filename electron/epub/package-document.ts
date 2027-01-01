import { posix } from "node:path"

import { DOMParser, type Document, type Element } from "@xmldom/xmldom"

import { EpubError, type Archive } from "./archive.ts"
import { tidyLine } from "./tidy.ts"

const MAX_XML_SIZE = 10 * 2 ** 20

export const OPF = "http://www.idpf.org/2007/opf"

/** Some books use these prefixes and never declare them. */
const NAMESPACES = {
  opf: OPF,
  dc: "http://purl.org/dc/elements/1.1/",
  dcterms: "http://purl.org/dc/terms/",
  xsi: "http://www.w3.org/2001/XMLSchema-instance",
  calibre: "http://calibre.kovidgoyal.net/2009/metadata",
}

const decodeXml = (bytes: Buffer): string => {
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return new TextDecoder("utf-16le").decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff)
    return new TextDecoder("utf-16be").decode(bytes)
  const declaration = bytes.subarray(0, 200).toString("latin1")
  const encoding = /encoding=["']([\w-]+)/.exec(declaration)?.[1]
  return new TextDecoder(encoding ?? "utf-8").decode(bytes)
}

/** `indexOf` and not a pattern, which takes minutes on a book that was made to hang the app. */
const blankDoctype = (text: string): string => {
  const start = text.indexOf("<!DOCTYPE")
  if (start < 0) return text
  const open = text.indexOf("[", start)
  const hasDeclarations = open >= 0 && open < text.indexOf(">", start)
  const close = hasDeclarations ? text.indexOf("]", open) : start
  const end = close < 0 ? -1 : text.indexOf(">", close) + 1
  return end <= 0
    ? text
    : text.slice(0, start) + " ".repeat(end - start) + text.slice(end)
}

/** Puts spaces in place of comments and the `DOCTYPE`, so that every position stays what it was. A
 * comment can hold a `<metadata>` of its own, and xmldom fails on `--` inside one. */
export const blankOut = (text: string): string => {
  const rest = blankDoctype(text)

  let blanked = ""
  let position = 0
  while (true) {
    const start = rest.indexOf("<!--", position)
    const end = start < 0 ? -1 : rest.indexOf("-->", start + 4)
    if (end < 0) return blanked + rest.slice(position)
    blanked += rest.slice(position, start) + " ".repeat(end + 3 - start)
    position = end + 3
  }
}

/** The place of the whole `<metadata>` element in a blanked text. */
export const findMetadata = (
  blanked: string,
): { start: number; end: number } | null => {
  const open = /<((?:[\w-]+:)?)metadata\b[^>]*>/.exec(blanked)
  if (!open) return null
  const start = open.index
  if (open[0].endsWith("/>")) return { start, end: start + open[0].length }

  const close = new RegExp(`</${open[1]}metadata\\s*>`, "g")
  close.lastIndex = start + open[0].length
  return close.test(blanked) ? { start, end: close.lastIndex } : null
}

const parseXml = (text: string): { document: Document; isDamaged: boolean } => {
  let isDamaged = text.includes("<!ENTITY")
  const document = new DOMParser({
    xmlns: NAMESPACES,
    onError: (level, message) => {
      if (level === "fatalError")
        throw new EpubError("Its details are damaged.")
      // An unknown entity stays as text, which harms nothing. After any other error the parser has
      // guessed, and its guess can leave out a chapter.
      if (level === "error" && !/entity/i.test(message)) isDamaged = true
    },
  }).parseFromString(blankOut(text).trimStart(), "application/xhtml+xml")
  return { document, isDamaged }
}

/** Every element under `parent` with this name. The prefix is not compared: books have both
 * `<dc:description>` and `<description xmlns="…">`, and calibre writes `<opf:meta>`. */
export const elementsNamed = (parent: Element, name: string): Element[] => {
  const found: Element[] = []
  const visit = (element: Element): void => {
    for (let node = element.firstChild; node; node = node.nextSibling) {
      if (node.nodeType !== node.ELEMENT_NODE) continue
      const child = node as Element
      if (child.localName === name) found.push(child)
      visit(child)
    }
  }
  visit(parent)
  return found
}

export const attribute = (element: Element, name: string): string | null =>
  element.getAttribute(name) || null

const textOf = (element: Element | undefined): string | null =>
  tidyLine(element?.textContent)

export type Item = {
  element: Element
  id: string | null
  /** Its name in the ZIP. */
  path: string
  type: string
}

/** The OPF: what the book says about itself, and the list of its files. */
export type PackageDocument = {
  /** Its name in the ZIP. */
  path: string
  text: string
  isDamaged: boolean
  root: Element
  metadata: Element
  metas: Element[]
  items: Item[]
  cover: Item | null
  /** The elements that say one thing, without the empty ones. */
  statements: (name: string) => Element[]
  /** The elements that say more about this one. */
  refinements: (element: Element, property?: string) => Element[]
}

const decodeHref = (href: string): string => {
  try {
    return decodeURIComponent(href)
  } catch {
    // `50% off.xhtml` is a name and not an encoding.
    return href
  }
}

const readItems = (root: Element, folder: string): Item[] => {
  const manifest = elementsNamed(root, "manifest")[0]
  if (!manifest) return []
  return elementsNamed(manifest, "item").map((element) => ({
    element,
    id: attribute(element, "id"),
    path: posix.normalize(
      posix.join(folder, decodeHref(attribute(element, "href") ?? "")),
    ),
    type: attribute(element, "media-type") ?? "",
  }))
}

export const isImage = (item: Item): boolean => item.type.startsWith("image/")

/** The first item for each key. */
const firstBy = <TItem, TKey>(
  items: TItem[],
  keyOf: (item: TItem) => TKey,
): Map<TKey, TItem> =>
  new Map(items.toReversed().map((item) => [keyOf(item), item]))

/** Books name their cover in three ways, and some name it in none. */
const findCover = (items: Item[], metas: Element[]): Item | null => {
  const images = items.filter(isImage)
  const declared = images.find(({ element }) =>
    attribute(element, "properties")?.split(/\s+/).includes("cover-image"),
  )
  if (declared) return declared

  const byId = firstBy(images, ({ id }) => id)
  const byHref = firstBy(images, ({ element }) => attribute(element, "href"))
  for (const meta of metas) {
    if (attribute(meta, "name") !== "cover") continue
    const named = attribute(meta, "content")
    const image = byId.get(named) ?? byHref.get(named)
    if (named && image) return image
  }

  return (
    images.find(({ path }) => /^cover\.\w+$/i.test(posix.basename(path))) ??
    null
  )
}

const readText = async (
  archive: Archive,
  path: string | null,
): Promise<string> => {
  const entry = path ? archive.find(path) : undefined
  if (!entry) throw new EpubError("There is no book in this file.")
  return decodeXml(await archive.read(entry, MAX_XML_SIZE))
}

export const readPackage = async (
  archive: Archive,
): Promise<PackageDocument> => {
  const container = parseXml(await readText(archive, "META-INF/container.xml"))
    .document.documentElement
  const rootFile = container && elementsNamed(container, "rootfile")[0]
  const path = rootFile ? attribute(rootFile, "full-path") : null

  const text = await readText(archive, path)
  const { document, isDamaged } = parseXml(text)
  const root = document.documentElement
  const metadata = root && elementsNamed(root, "metadata")[0]
  if (!path || !root || !metadata)
    throw new EpubError("There is no book in this file.")

  const metas = elementsNamed(metadata, "meta")
  const items = readItems(root, posix.dirname(path))
  const refinements = Map.groupBy(metas, (meta) => attribute(meta, "refines"))
  return {
    path,
    text,
    isDamaged,
    root,
    metadata,
    metas,
    items,
    cover: findCover(items, metas),
    statements: (name) =>
      elementsNamed(metadata, name).filter((element) => textOf(element)),
    refinements: (element, property) => {
      const id = attribute(element, "id")
      const all = id ? (refinements.get(`#${id}`) ?? []) : []
      return all.filter(
        (meta) => !property || attribute(meta, "property") === property,
      )
    },
  }
}

export const refinedText = (
  book: PackageDocument,
  element: Element,
  property: string,
): string | null => textOf(book.refinements(element, property)[0])
