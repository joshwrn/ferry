import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import type { Details, Edit } from "../../shared/domain.ts"
import { openArchive } from "../epub/archive.ts"
import { EpubError, readCover, readEpub, writeEpub } from "../epub/index.ts"
import {
  DUNE,
  JPEG,
  makeEpub,
  makeOpf,
  PNG,
  temporaryFolder,
} from "./make-epub.ts"

const EVERYTHING = {
  title: "Children & <Dune>",
  authors: ["Ann Other", 'Bo "B" Two'],
  series: { name: "Dune's Saga", number: 2.5 },
  description: "<p>One &amp; two</p>\n<p>“Three”</p>",
  publisher: "Ace & Sons",
  year: "1976",
  language: "pt-BR",
  tags: ["Sci-Fi", "Sand & Spice"],
}
const NOTHING = {
  series: null,
  description: null,
  publisher: null,
  year: null,
  language: null,
  tags: [],
}

const COVER_ITEM = '<item id="c" href="c.jpg" media-type="image/jpeg"/>'

type Content = Record<string, string>

/** Every file of a book by its name, in order. */
const contentOf = async (book: string): Promise<Content> => {
  const archive = await openArchive(book)
  try {
    const files: Content = {}
    for (const entry of archive.entries)
      files[entry.name] = (await archive.read(entry, 2 ** 30)).toString(
        "latin1",
      )
    return files
  } finally {
    archive.close()
  }
}

const opfOf = async (book: string): Promise<string> =>
  Buffer.from(
    (await contentOf(book))["OEBPS/content.opf"] ?? "",
    "latin1",
  ).toString()

const edit = async (
  source: string,
  details: Edit["details"],
  cover: Uint8Array | null = null,
): Promise<string> => {
  const target = path.join(temporaryFolder(), "edited.epub")
  await writeEpub(source, target, { details, cover })
  return target
}

/** Edits a book, and proves that its text and all its other files are what they were. */
const editSafely = async (
  source: string,
  details: Edit["details"],
  cover: Uint8Array | null = null,
): Promise<{ book: string; details: Details }> => {
  const [before, filesBefore] = [
    await readEpub(source),
    await contentOf(source),
  ]
  const book = await edit(source, details, cover)
  const [after, filesAfter] = [await readEpub(book), await contentOf(book)]

  expect(after.textKey).toBe(before.textKey)
  expect(after.details.isbn).toBe(before.details.isbn)
  expect(Object.keys(filesAfter)[0]).toBe("mimetype")
  const newCover = cover && Buffer.from(cover).toString("latin1")
  for (const [name, content] of Object.entries(filesBefore))
    if (!name.endsWith(".opf") && filesAfter[name] !== newCover)
      expect(filesAfter[name], name).toBe(content)
  return { book, details: after.details }
}

describe("Editing the details", () => {
  it.each(["2.0", "3.0"] as const)(
    "writes every field and clears it again in an EPUB %s",
    async (version) => {
      const source = await makeEpub({
        version,
        metadata: `${DUNE}<dc:identifier>9780441172719</dc:identifier>`,
      })

      const full = await editSafely(source, EVERYTHING)
      expect(full.details).toEqual({ ...EVERYTHING, isbn: "9780441172719" })

      const empty = await editSafely(full.book, NOTHING)
      expect(empty.details).toEqual({
        ...NOTHING,
        title: EVERYTHING.title,
        authors: EVERYTHING.authors,
        isbn: "9780441172719",
      })
      // An EPUB must have a language.
      expect(await opfOf(empty.book)).toContain(
        "<dc:language>und</dc:language>",
      )
    },
  )

  it("leaves the OPF outside the details as it is, character for character", async () => {
    const opf = makeOpf().replace("<manifest>", "<!-- mine --><manifest  >")
    const book = await edit(await makeEpub({ opf }), { title: "New" })
    const outside = (text: string): string =>
      text.replace(/<metadata[\s\S]*<\/metadata>/, "")

    expect(outside(await opfOf(book))).toBe(outside(opf))
  })

  it("touches only what changed", async () => {
    const metadata = `${DUNE}<dc:language>EN</dc:language><meta property="dcterms:modified">2020-01-01T00:00:00Z</meta>`
    const book = await edit(await makeEpub({ metadata }), { publisher: "Ace" })
    const opf = await opfOf(book)

    expect(opf).toContain("<dc:language>EN</dc:language>")
    expect(opf).toContain('<meta property="dcterms:modified">2020')
    expect(opf).toContain("<dc:publisher>Ace</dc:publisher>")
  })

  it("leaves a line end and a number as the book wrote them", async () => {
    const source = await makeEpub({
      metadata: `${DUNE}<dc:description>One&#13;&#10;Two</dc:description>
        <meta name="calibre:series" content="Dune"/><meta name="calibre:series_index" content="02"/>`,
    })
    const { book, details } = await editSafely(source, { publisher: "Ace" })

    expect(details).toMatchObject({
      description: "One\nTwo",
      series: { name: "Dune", number: 2 },
    })
    expect(await opfOf(book)).toContain('content="02"')
  })

  it("puts one title first, in place of the main one and its subtitles", async () => {
    const source = await makeEpub({
      metadata: `<dc:title id="s">A Trip</dc:title><meta refines="#s" property="title-type">subtitle</meta>
        <dc:title id="m">Fear</dc:title><meta refines="#m" property="title-type">main</meta>
        <dc:title id="t">More</dc:title><meta refines="#t" property="title-type">subtitle</meta>
        <meta refines="#m" property="file-as">Fear, The</meta><meta name="calibre:title_sort" content="Fear"/>
        <dc:title id="c">Collected</dc:title><meta refines="#c" property="title-type">collection</meta>`,
    })
    const { book, details } = await editSafely(source, { title: "Loathing" })
    const opf = await opfOf(book)

    expect(details.title).toBe("Loathing")
    expect(opf.match(/<dc:title[^>]*>[^<]*/g)).toEqual([
      "<dc:title>Loathing",
      '<dc:title id="c">Collected',
    ])
    expect(opf).not.toMatch(/#[mst]"|title_sort/)
  })

  it("replaces the authors and keeps the other people", async () => {
    const source = await makeEpub({
      version: "2.0",
      metadata: `<dc:title>T</dc:title><dc:creator opf:role="aut" opf:file-as="Unknown">Old</dc:creator>
        <dc:creator opf:role="ill">Paul Kidby</dc:creator>`,
    })
    const { book, details } = await editSafely(source, {
      authors: ["Arkady and Boris Strugatsky"],
    })
    const opf = await opfOf(book)

    expect(details.authors).toEqual(["Arkady and Boris Strugatsky"])
    expect(opf).toContain('opf:role="aut">Arkady and Boris Strugatsky<')
    expect(opf).toContain(">Paul Kidby<")
    expect(opf).not.toContain("Unknown")
  })

  it("writes the series the way KOReader reads it, in place of both kinds", async () => {
    const source = await makeEpub({
      metadata: `${DUNE}<meta property="belongs-to-collection" id="c">Old</meta><meta refines="#c" property="group-position">2</meta>
        <meta name="calibre:series_index" content="9"/>`,
    })
    const { book, details } = await editSafely(source, {
      series: { name: "New", number: 0 },
    })

    expect(details.series).toEqual({ name: "New", number: 0 })
    expect(await opfOf(book)).toMatch(
      /<meta name="calibre:series" content="New"\/>\s*<meta name="calibre:series_index" content="0"\/>/,
    )
    expect(await opfOf(book)).not.toMatch(/collection|group-position|"9"/)
  })

  it("replaces the year of the book and not the date of the file", async () => {
    const source = await makeEpub({
      version: "2.0",
      metadata: `${DUNE}<dc:date>1965</dc:date><dc:date opf:event="publication">1966-01-01</dc:date><dc:date opf:event="modification">2020</dc:date>`,
    })
    const { book, details } = await editSafely(source, { year: "1990" })

    expect(details.year).toBe("1990")
    expect(await opfOf(book)).toContain('opf:event="modification">2020<')
    expect(await opfOf(book)).not.toMatch(/196[56]/)
  })

  it("tidies what the form sends before it compares", async () => {
    const { details } = await editSafely(await makeEpub(), {
      title: "Two  spaces\u0000 ",
      publisher: "Penguin ",
      authors: ["A & B; C"],
      description: "One\u2028two\fthree",
      series: { name: " S ", number: Number.NaN },
      tags: ["a, b", ""],
    })

    expect(details).toMatchObject({
      title: "Two spaces",
      publisher: "Penguin",
      authors: ["A", "B", "C"],
      description: "One\ntwothree",
      series: { name: "S", number: 1 },
      tags: ["a", "b"],
    })
  })
})

describe("Books that are made in an unusual way", () => {
  const PACKAGE = 'xmlns="http://www.idpf.org/2007/opf"'
  const CHAPTERS =
    '<manifest><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="one"/></spine>'

  it.each<[string, Parameters<typeof makeEpub>[0]]>([
    ["no title", { metadata: "<dc:creator>A</dc:creator>" }],
    [
      "only an editor",
      {
        metadata:
          '<dc:title>T</dc:title><dc:creator opf:role="edt">E</dc:creator>',
      },
    ],
    [
      "CDATA and entities",
      {
        metadata: `${DUNE}<dc:description><![CDATA[<p>a &bull; b</p>]]></dc:description><dc:rights>R & D &nbsp;</dc:rights>`,
      },
    ],
    [
      "a > in an attribute",
      { metadata: `${DUNE}<meta name="x" content="a > b"/>` },
    ],
    [
      "-- and <metadata> in a comment",
      {
        opf: makeOpf().replace(
          "<metadata",
          "<!-- a -- <metadata>b</metadata> --><metadata",
        ),
      },
    ],
    [
      "no declared prefixes",
      {
        opf: `<package version="2.0"><metadata><dc:title>T</dc:title><dc:creator opf:role="aut">A</dc:creator></metadata>${CHAPTERS}</package>`,
      },
    ],
    [
      "a prefix for everything",
      {
        opf: `<opf:package xmlns:opf="http://www.idpf.org/2007/opf" version="2.0"><opf:metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>T</dc:title></opf:metadata>${CHAPTERS.replace(/<(\/?)/g, "<$1opf:")}</opf:package>`,
      },
    ],
    [
      "details in a <dc-metadata>",
      {
        opf: `<package ${PACKAGE} version="2.0"><metadata><dc-metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>T</dc:title><dc:creator>A</dc:creator></dc-metadata><x-metadata><meta name="a" content="b"/></x-metadata></metadata>${CHAPTERS}</package>`,
      },
    ],
    [
      "empty details",
      {
        opf: `<package ${PACKAGE} version="3.0"><metadata/>${CHAPTERS}</package>`,
      },
    ],
    ["a line before the declaration", { opf: `\n${makeOpf()}` }],
    ["a byte order mark", { opf: `\ufeff${makeOpf()}` }],
    [
      "UTF-16",
      {
        opf: Buffer.from(
          `\ufeff${makeOpf().replace("utf-8", "utf-16")}`,
          "utf16le",
        ),
      },
    ],
    [
      "Latin-1",
      {
        opf: Buffer.from(
          makeOpf({
            metadata: `${DUNE}<dc:source>Garc\u00eda</dc:source>`,
          }).replace("utf-8", "iso-8859-1"),
          "latin1",
        ),
      },
    ],
    [
      "something that refines itself",
      {
        metadata: `<dc:title id="t">A</dc:title><dc:creator id="c">B</dc:creator><meta id="m" refines="#m" property="x">y</meta><meta id="t2" refines="#t" property="title-type">main</meta><meta id="t" refines="#t" property="x">y</meta>`,
      },
    ],
    [
      "a name that only looks encoded",
      {
        manifest:
          '<item id="x" href="50% off.xhtml" media-type="application/xhtml+xml"/>',
        spine: '<itemref idref="x"/>',
        files: { "OEBPS/50% off.xhtml": "<html/>" },
      },
    ],
  ])("can be edited with %s", async (_what, parts) => {
    const { details } = await editSafely(
      await makeEpub(parts),
      EVERYTHING,
      JPEG,
    )

    expect(details).toMatchObject(EVERYTHING)
  })

  it("can be edited with bytes after the end of the ZIP", async () => {
    const source = await makeEpub()
    appendFileSync(source, "\n")

    expect((await editSafely(source, EVERYTHING)).details).toMatchObject(
      EVERYTHING,
    )
  })

  it("keep a file name that is UTF-8 without saying so", async () => {
    const source = await makeEpub({
      manifest: '<item id="p" href="Bild-ä.png" media-type="image/png"/>',
      files: { "OEBPS/Bild-XX.png": PNG },
    })
    const bytes = readFileSync(source)
    for (let at = bytes.indexOf("XX"); at >= 0; at = bytes.indexOf("XX", at))
      bytes.write("ä", at)
    writeFileSync(source, bytes)
    const { book } = await editSafely(source, { title: "New" })

    expect(Object.keys(await contentOf(book))).toContain("OEBPS/Bild-ä.png")
  })

  it("can be edited with a file from before 1970", async () => {
    const source = await makeEpub()
    const bytes = readFileSync(source)
    const timestamp = Buffer.from([0x55, 0x54, 5, 0, 3])
    let at = bytes.indexOf(timestamp)
    expect(at).toBeGreaterThan(0)
    for (; at >= 0; at = bytes.indexOf(timestamp, at + 1))
      bytes.writeInt32LE(-1, at + timestamp.length)
    writeFileSync(source, bytes)

    expect((await editSafely(source, EVERYTHING)).details).toMatchObject(
      EVERYTHING,
    )
  })

  it("keeps a letter of another encoding, a comment in a description, and a huge cover", async () => {
    const source = await makeEpub({
      opf: Buffer.from(
        makeOpf({
          metadata: `${DUNE}<dc:source>Garc\u00eda</dc:source><dc:description><![CDATA[One <!-- two --> three]]></dc:description>`,
          manifest: COVER_ITEM,
        }).replace('encoding="utf-8"', 'encoding = "iso-8859-1"'),
        "latin1",
      ),
      files: { "OEBPS/c.jpg": Buffer.alloc(31 * 2 ** 20) },
    })
    const { book } = await editSafely(source, { publisher: "Ace" })
    const opf = await opfOf(book)

    expect(opf).toContain('encoding = "utf-8"')
    expect(opf).toContain("<dc:source>Garc\u00eda</dc:source>")
    expect(opf).toContain("<![CDATA[One <!-- two --> three]]>")
  })

  it.each([
    [
      "a letter that is not in its encoding",
      Buffer.from(
        makeOpf({ metadata: `${DUNE}<dc:source>Garc\u00eda</dc:source>` }),
        "latin1",
      ),
    ],
    ["an item", makeOpf().replace('id="two"', 'id="two"" ')],
    [
      "entities of its own",
      makeOpf().replace("<package", '<!DOCTYPE p [<!ENTITY x "y">]><package'),
    ],
  ])("are refused when locked, with %s", async (_what, opf) => {
    const source = await makeEpub({ opf })
    const target = path.join(temporaryFolder(), "edited.epub")

    await expect(
      writeEpub(source, target, { details: { title: "New" }, cover: null }),
    ).rejects.toThrow(EpubError)
    expect(existsSync(target)).toBe(false)
  })
})

describe("A new cover", () => {
  it("takes the place of the old one in its own file", async () => {
    const source = await makeEpub({
      metadata: `${DUNE}<meta name="cover" content="gone"/><meta name="cover" content="c"/>`,
      manifest: COVER_ITEM,
      files: { "OEBPS/c.jpg": "old" },
    })
    const { book } = await editSafely(source, {}, JPEG)
    const opf = await opfOf(book)

    expect((await readCover(book)).bytes.equals(JPEG)).toBe(true)
    expect(Object.keys(await contentOf(book))).toEqual(
      Object.keys(await contentOf(source)),
    )
    expect(opf.match(/<meta name="cover"[^>]*>/g)).toEqual([
      '<meta name="cover" content="c"/>',
    ])
  })

  it.each(["2.0", "3.0"] as const)(
    "is added to an EPUB %s without one, and no page is",
    async (version) => {
      const source = await makeEpub({
        version,
        files: { "OEBPS/Cover.jpg": "not declared" },
      })
      const { book } = await editSafely(source, {}, JPEG)
      const opf = await opfOf(book)

      expect((await readCover(book)).bytes.equals(JPEG)).toBe(true)
      expect(Object.keys(await contentOf(book))).toContain("OEBPS/cover-2.jpg")
      expect(opf.match(/<itemref/g)).toHaveLength(2)
      expect(opf.includes('properties="cover-image"')).toBe(version === "3.0")
      expect(opf).toContain("urn:uuid:12345678")
    },
  )

  it("comes back when its file was missing", async () => {
    const source = await makeEpub({
      metadata: `${DUNE}<meta name="cover" content="c"/>`,
      manifest: COVER_ITEM,
    })
    const book = await edit(source, {}, JPEG)

    expect((await readEpub(source)).hasCover).toBe(false)
    expect((await readCover(book)).bytes.equals(JPEG)).toBe(true)
  })

  it.each([
    [
      "named by its path",
      `${DUNE}<meta name="cover" content="c.jpg"/>`,
      COVER_ITEM,
    ],
    [
      "with two items for its file",
      `${DUNE}<meta name="cover" content="c"/>`,
      `${COVER_ITEM}<item id="d" href="c.jpg" media-type="image/jpeg"/>`,
    ],
    [
      "whose item has no id",
      DUNE,
      '<item href="c.jpg" media-type="image/jpeg" properties="cover-image"/>',
    ],
  ])("replaces one %s", async (_what, metadata, manifest) => {
    const source = await makeEpub({
      metadata,
      manifest,
      files: { "OEBPS/c.jpg": "old" },
    })
    const { book } = await editSafely(source, {}, JPEG)

    expect((await readCover(book)).bytes.equals(JPEG)).toBe(true)
  })

  it("is refused in place of a GIF, and the details are not", async () => {
    const source = await makeEpub({
      manifest:
        '<item id="c" href="c.gif" media-type="image/gif" properties="cover-image"/>',
      files: { "OEBPS/c.gif": "GIF89a" },
    })

    expect((await readEpub(source)).coverType).toBeNull()
    await expect(edit(source, {}, JPEG)).rejects.toThrow(EpubError)
    expect((await editSafely(source, { title: "New" })).details.title).toBe(
      "New",
    )
  })

  it("has the type of the old one", async () => {
    const typeOf = async (type: string): Promise<string | null> =>
      (
        await readEpub(
          await makeEpub({
            manifest: `<item id="c" href="c" media-type="${type}" properties="cover-image"/>`,
            files: { "OEBPS/c": PNG },
          }),
        )
      ).coverType

    expect(await typeOf("image/png")).toBe("image/png")
    expect(await typeOf("image/jpg")).toBe("image/jpeg")
    expect((await readEpub(await makeEpub())).coverType).toBe("image/jpeg")
  })
})
