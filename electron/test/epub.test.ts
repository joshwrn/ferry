import { appendFileSync, readFileSync, writeFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import type { Details } from "../../shared/domain.ts"
import { EpubError, readCover, readEpub } from "../epub/index.ts"
import { DUNE, JPEG, makeEpub, makeOpf, PNG } from "./make-epub.ts"

const detailsOf = async (
  metadata: string,
  version: "2.0" | "3.0" = "3.0",
): Promise<Details> =>
  (await readEpub(await makeEpub({ metadata, version }))).details

describe("Reading the details", () => {
  it("reads a plain EPUB 2", async () => {
    const details = await detailsOf(
      `<dc:title>Good  Omens </dc:title>
       <dc:creator opf:role="aut">Terry Pratchett &amp; Neil Gaiman</dc:creator>
       <dc:creator opf:role="ill">Paul Kidby</dc:creator>
       <dc:publisher>Gollancz</dc:publisher>
       <dc:date opf:event="modification">2020-01-01</dc:date>
       <dc:date opf:event="publication">1990-05-01</dc:date>
       <dc:language>en</dc:language>
       <dc:subject>Fantasy, Humour</dc:subject><dc:subject>Angels</dc:subject>
       <dc:identifier opf:scheme="ISBN">0-441-17271-7</dc:identifier>
       <meta name="calibre:series" content="Omens"/>
       <meta name="calibre:series_index" content="1.5"/>`,
      "2.0",
    )

    expect(details).toEqual({
      title: "Good Omens",
      authors: ["Terry Pratchett", "Neil Gaiman"],
      series: { name: "Omens", number: 1.5 },
      description: null,
      publisher: "Gollancz",
      year: "1990",
      language: "en",
      tags: ["Fantasy", "Humour", "Angels"],
      isbn: "0441172717",
    })
  })

  it("joins the title and the subtitle of an EPUB 3", async () => {
    const details = await detailsOf(
      `<dc:title id="s">A Trip</dc:title><meta refines="#s" property="title-type">subtitle</meta>
       <dc:title id="m">Fear</dc:title><meta refines="#m" property="title-type">main</meta>
       <dc:creator id="a">Ann</dc:creator><meta refines="#a" property="role">aut</meta>
       <dc:creator id="t">Tom</dc:creator><meta refines="#t" property="role">trl</meta>
       <meta property="belongs-to-collection" id="c">Trips</meta><meta refines="#c" property="group-position">2</meta>`,
    )

    expect(details.title).toBe("Fear: A Trip")
    expect(details.authors).toEqual(["Ann"])
    expect(details.series).toEqual({ name: "Trips", number: 2 })
  })

  it("does not compare the prefix of an element", async () => {
    const { details } = await readEpub(
      await makeEpub({
        opf: `<opf:package xmlns:opf="http://www.idpf.org/2007/opf" version="2.0"><opf:metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
          <dc:title>1984</dc:title><opf:meta name="calibre:series" content="No number"/>
          <description xmlns="http://purl.org/dc/elements/1.1/">&lt;p&gt;One&lt;/p&gt;</description>
        </opf:metadata><opf:manifest/><opf:spine/></opf:package>`,
      }),
    )

    expect(details.title).toBe("1984")
    expect(details.series).toEqual({ name: "No number", number: 1 })
    expect(details.description).toBe("<p>One</p>")
  })

  it("takes what says nothing as absent", async () => {
    const details = await detailsOf(
      `<dc:title> </dc:title><dc:date>0101-01-01T00:00:00+00:00</dc:date><dc:language>und</dc:language>
       <dc:publisher/><meta name="calibre:series_index" content="3"/>`,
    )

    expect(details).toMatchObject({
      title: null,
      authors: [],
      series: null,
      publisher: null,
      year: null,
      language: null,
    })
  })

  it("takes the date of publication before one without an event", async () => {
    const details = await detailsOf(
      `${DUNE}<dc:date>2020</dc:date><dc:date opf:event="publication">1965-08-01</dc:date>`,
      "2.0",
    )

    expect(details.year).toBe("1965")
  })

  it("lists the editor of a book with no author", async () => {
    const details = await detailsOf(
      '<dc:title>T</dc:title><dc:creator opf:role="edt">Ed Itor</dc:creator>',
      "2.0",
    )

    expect(details.authors).toEqual(["Ed Itor"])
  })

  it("reads characters and undeclared prefixes as they are meant", async () => {
    const { details } = await readEpub(
      await makeEpub({
        opf: `\n<?xml version="1.0"?><!DOCTYPE package PUBLIC "a" "b">
        <!-- <metadata>-- not this --><package version="2.0"><metadata>
        <dc:title>Garc&#237;a</dc:title><dc:creator opf:role="aut">R&D</dc:creator>
        <dc:description><![CDATA[<p>Tom &bull; Ann</p>]]></dc:description></metadata>
        <manifest/><spine/></package>`,
      }),
    )

    expect(details.title).toBe("García")
    expect(details.authors).toEqual(["R", "D"])
    expect(details.description).toBe("<p>Tom &bull; Ann</p>")
  })

  it("reads other encodings", async () => {
    const latin = makeOpf({ metadata: "<dc:title>Garc\u00eda</dc:title>" })
    const opf = latin.replace('encoding="utf-8"', 'encoding="iso-8859-1"')
    const { details } = await readEpub(
      await makeEpub({ opf: Buffer.from(opf, "latin1") }),
    )
    const marked = await readEpub(await makeEpub({ opf: `\ufeff${makeOpf()}` }))

    expect(details.title).toBe("García")
    expect(marked.details.title).toBe("Dune")
  })
})

describe("The cover", () => {
  const cover = async (
    metadata: string,
    manifest: string,
  ): Promise<string | null> => {
    const book = await makeEpub({
      metadata: DUNE + metadata,
      manifest,
      files: { "OEBPS/a.png": PNG, "OEBPS/b c.jpg": JPEG },
    })
    if (!(await readEpub(book)).hasCover) return null
    const { bytes, type } = await readCover(book)
    expect(bytes.equals(type === "image/png" ? PNG : JPEG)).toBe(true)
    return type
  }
  const A = '<item id="a" href="a.png" media-type="image/png"/>'
  const B = '<item id="b" href="b%20c.jpg" media-type="image/jpeg"/>'

  it("is the one that the book declares", async () => {
    expect(
      await cover(
        '<meta name="cover" content="a"/>',
        `${A}<item id="b" href="b%20c.jpg" media-type="image/jpeg" properties="svg cover-image"/>`,
      ),
    ).toBe("image/jpeg")
    expect(await cover('<meta name="cover" content="b"/>', A + B)).toBe(
      "image/jpeg",
    )
    expect(
      await cover(
        '<meta name="cover" content="x"/><meta name="cover" content="a.png"/>',
        A + B,
      ),
    ).toBe("image/png")
  })

  it("is a file named cover when nothing is declared", async () => {
    const book = await makeEpub({
      manifest: '<item id="z" href="Cover.JPG" media-type="image/jpeg"/>',
      files: { "OEBPS/Cover.JPG": JPEG },
    })

    expect((await readEpub(book)).hasCover).toBe(true)
  })

  it("is none when the book has none, or its file is not there", async () => {
    expect(await cover("", A + B)).toBeNull()
    expect(
      await cover(
        '<meta name="cover" content="gone"/>',
        '<item id="gone" href="gone.jpg" media-type="image/jpeg"/>',
      ),
    ).toBeNull()
  })
})

describe("The keys", () => {
  const withPicture = (picture: Buffer): Parameters<typeof makeEpub>[0] => ({
    manifest: '<item id="p" href="p.png" media-type="image/png"/>',
    files: { "OEBPS/p.png": picture },
  })

  it("keeps the text key through other details and another cover", async () => {
    const manifest =
      '<item id="c" href="c.jpg" media-type="image/jpeg" properties="cover-image"/>'
    const before = await readEpub(
      await makeEpub({ manifest, files: { "OEBPS/c.jpg": JPEG } }),
    )
    const after = await readEpub(
      await makeEpub({
        manifest,
        metadata: "<dc:title>Other</dc:title>",
        files: { "OEBPS/c.jpg": PNG },
      }),
    )

    expect(after.textKey).toBe(before.textKey)
    expect(after.contentsKey).not.toBe(before.contentsKey)
  })

  it("tells two comics with the same pages apart", async () => {
    const one = await readEpub(await makeEpub(withPicture(PNG)))
    const two = await readEpub(await makeEpub(withPicture(JPEG)))

    expect(one.textKey).not.toBeNull()
    expect(two.textKey).not.toBe(one.textKey)
  })

  it.each([
    ["no spine", { spine: "" }],
    ["a chapter that is not there", { files: { "OEBPS/two.xhtml": null } }],
    [
      "a picture that is not there",
      { manifest: '<item id="p" href="p.png" media-type="image/png"/>' },
    ],
  ])("has no text key with %s", async (_what, parts) => {
    expect((await readEpub(await makeEpub(parts))).textKey).toBeNull()
  })

  it("finds a chapter whose name only looks encoded", async () => {
    const { textKey } = await readEpub(
      await makeEpub({
        manifest:
          '<item id="x" href="50% off.xhtml" media-type="application/xhtml+xml"/>',
        spine: '<itemref idref="x"/>',
        files: { "OEBPS/50% off.xhtml": "<html/>" },
      }),
    )

    expect(textKey).not.toBeNull()
  })
})

describe("A locked book", () => {
  it.each([
    ["an item", makeOpf().replace('id="two"', 'id="two"" ')],
    [
      "an itemref",
      makeOpf().replace('<itemref idref="two"', '<itemref idref="two"" '),
    ],
    [
      "entities of its own",
      makeOpf().replace("<package", '<!DOCTYPE p [<!ENTITY x "y">]><package'),
    ],
  ])("is one with %s that the parser guessed at", async (_what, opf) => {
    const book = await readEpub(await makeEpub({ opf }))

    expect(book.details.title).toBe("Dune")
    expect(book.lock).not.toBeNull()
    expect(book.textKey).toBeNull()
  })

  it("is one with a stray quote in a meta", async () => {
    const book = await readEpub(
      await makeEpub({
        metadata: '<dc:title>Dune</dc:title><meta name="x"" content="y"/>',
      }),
    )

    expect(book.lock).not.toBeNull()
  })

  it("is one with a file name in an old encoding", async () => {
    const book = await makeEpub({ files: { "OEBPS/qqqq.txt": "x" } })
    const bytes = readFileSync(book)
    for (
      let at = bytes.indexOf("qqqq");
      at >= 0;
      at = bytes.indexOf("qqqq", at)
    )
      bytes.set([0x8f, 0xe0, 0xa8, 0xa2], at)
    writeFileSync(book, bytes)

    expect((await readEpub(book)).lock).not.toBeNull()
  })

  it("is not one with a comment, a bare & or an unknown entity", async () => {
    const book = await readEpub(
      await makeEpub({
        metadata:
          "<!-- a -- b --><dc:title>R & D &nbsp;</dc:title><meta name='x' content='a > b'/>",
      }),
    )

    expect(book.lock).toBeNull()
  })
})

it("finds a picture whose name is UTF-8 without saying so", async () => {
  const book = await makeEpub({
    manifest: '<item id="p" href="Bild-ä.png" media-type="image/png"/>',
    files: { "OEBPS/Bild-XX.png": PNG },
  })
  const bytes = readFileSync(book)
  for (let at = bytes.indexOf("XX"); at >= 0; at = bytes.indexOf("XX", at))
    bytes.write("ä", at)
  writeFileSync(book, bytes)
  const { lock, textKey } = await readEpub(book)

  expect(lock).toBeNull()
  expect(textKey).not.toBeNull()
})

describe("A file that is no good", () => {
  it("still opens with bytes after its end", async () => {
    const book = await makeEpub()
    appendFileSync(book, "\n")

    expect((await readEpub(book)).details.title).toBe("Dune")
  })

  it.each([
    ["no OPF", { files: { "OEBPS/content.opf": null } }],
    ["no container", { files: { "META-INF/container.xml": null } }],
    ["an OPF that is no XML", { opf: "<package><metadata" }],
    ["an OPF of 11 MB", { opf: makeOpf() + " ".repeat(11 * 2 ** 20) }],
    ["a container of 11 MB", { container: " ".repeat(11 * 2 ** 20) }],
    [
      "an unknown encoding",
      { opf: '<?xml version="1.0" encoding="x-y"?><a/>' },
    ],
  ])("is a problem and not a crash with %s", async (_what, parts) => {
    await expect(readEpub(await makeEpub(parts))).rejects.toThrow(EpubError)
  })

  it.each(["<!DOCTYPE".padEnd(2 ** 20), "<!DOCTYPE package [".padEnd(2 ** 20)])(
    "does not hold up the app with a DOCTYPE that never ends",
    async (opf) => {
      const start = performance.now()
      await expect(readEpub(await makeEpub({ opf }))).rejects.toThrow(EpubError)

      expect(performance.now() - start).toBeLessThan(2000)
    },
  )

  it("is a problem when it is no ZIP", async () => {
    const book = await makeEpub()
    writeFileSync(book, "Not a book")
    await expect(readEpub(book)).rejects.toThrow(EpubError)

    writeFileSync(book, "")
    await expect(readEpub(book)).rejects.toThrow(EpubError)
  })

  it("keeps the error of the disk when the file is gone", async () => {
    await expect(readEpub("/nowhere/book.epub")).rejects.toMatchObject({
      code: "ENOENT",
    })
  })
})
