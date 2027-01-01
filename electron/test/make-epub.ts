import { createWriteStream, mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { finished } from "node:stream/promises"

import yazl from "yazl"

export const temporaryFolder = (): string =>
  mkdtempSync(path.join(tmpdir(), "better-calibre-"))

/** A 1 × 1 picture of each type. */
export const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
)
export const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=",
  "base64",
)

export type EpubParts = {
  version?: "2.0" | "3.0"
  /** What goes inside `<metadata>`. */
  metadata?: string
  /** What goes inside `<manifest>`, beside the two chapters. */
  manifest?: string
  spine?: string
  /** The whole OPF, in place of the three above. */
  opf?: string | Buffer
  container?: string
  /** More files, or other bytes for the ones that are always there. Null leaves a file out. */
  files?: Record<string, string | Buffer | null>
}

export const DUNE =
  "<dc:title>Dune</dc:title><dc:creator>Frank Herbert</dc:creator>"

export const makeOpf = ({
  version = "3.0",
  metadata = DUNE,
  manifest = "",
  spine = '<itemref idref="one"/><itemref idref="two"/>',
}: EpubParts = {}): string => `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="${version}" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
    <dc:identifier id="uid">urn:uuid:12345678</dc:identifier>${metadata}
  </metadata>
  <manifest>
    <item id="one" href="one.xhtml" media-type="application/xhtml+xml"/>
    <item id="two" href="two.xhtml" media-type="application/xhtml+xml"/>${manifest}
  </manifest>
  <spine>${spine}</spine>
</package>`

const CONTAINER = `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`

/** Writes an EPUB for a test, and gives its path. */
export const makeEpub = async (
  parts: EpubParts = {},
  target = path.join(temporaryFolder(), "book.epub"),
): Promise<string> => {
  const files: Record<string, string | Buffer | null> = {
    "META-INF/container.xml": parts.container ?? CONTAINER,
    "OEBPS/content.opf": parts.opf ?? makeOpf(parts),
    "OEBPS/one.xhtml": "<html><body><p>One</p></body></html>",
    "OEBPS/two.xhtml": "<html><body><p>Two</p></body></html>",
    ...parts.files,
  }
  const zip = new yazl.ZipFile()
  zip.addBuffer(Buffer.from("application/epub+zip"), "mimetype", {
    compress: false,
  })
  for (const [name, content] of Object.entries(files))
    if (content !== null) zip.addBuffer(Buffer.from(content), name)
  zip.end()
  await finished(zip.outputStream.pipe(createWriteStream(target)))
  return target
}
