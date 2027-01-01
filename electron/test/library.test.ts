import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs"
import path from "node:path"

import { beforeEach, describe, expect, it, vi } from "vitest"

import { runJob } from "../jobs.ts"
import { Library } from "../library.ts"
import { makeEpub, temporaryFolder } from "./make-epub.ts"

let root: string
let library: Library
const at = (...names: string[]): string => path.join(root, ...names)

/** A book of its own: the text of its first chapter is the title. */
const book = (title: string, author = "Ann Other", text = title) =>
  makeEpub({
    metadata: `<dc:title>${title}</dc:title><dc:creator>${author}</dc:creator>`,
    files: { "OEBPS/one.xhtml": text },
  })

const placesOf = (shelf: Library): string[] =>
  shelf.files.map((file) => path.relative(shelf.folder, file.path))

beforeEach(() => {
  root = temporaryFolder()
  mkdirSync(at("Books"))
  library = new Library(at("Books"))
})

describe("Adding books", () => {
  it("copies a book to its place and leaves the original", async () => {
    const source = await book("Who? Me", "Frank Herbert; B. H.")
    const original = readFileSync(source)
    const result = await library.add([source])

    expect(placesOf(library)).toEqual([
      "Frank Herbert/Who_ Me/Who_ Me - Frank Herbert.epub",
    ])
    expect(readFileSync(source).equals(original)).toBe(true)
    expect(result).toEqual({
      added: 1,
      alreadyThere: 0,
      unreadable: [],
      unsupported: [],
    })
  })

  it("skips a book that is there, also under other details", async () => {
    await library.add([await book("Dune")])
    const result = await library.add([
      await book("Dune"),
      await book("Dune, again", "Someone", "Dune"),
    ])

    expect(result.alreadyThere).toBe(2)
    expect(library.files).toHaveLength(1)
  })

  it("keeps two editions with one title, added at once", async () => {
    const [one, two] = [
      await book("Dune", "F", "first"),
      await book("Dune", "F", "second"),
    ]
    await Promise.all([
      runJob(() => library.add([one])),
      runJob(() => library.add([two])),
    ])

    expect(placesOf(library)).toEqual([
      "F/Dune/Dune - F (2).epub",
      "F/Dune/Dune - F.epub",
    ])
  })

  it("takes the books of a calibre library, and changes nothing there", async () => {
    const calibre = at("Calibre")
    const list = (): string[] =>
      readdirSync(calibre, { recursive: true }).map(String)
    for (const title of ["A", "B"]) {
      mkdirSync(at("Calibre", "X", title), { recursive: true })
      await makeEpub(
        { metadata: `<dc:title>${title}</dc:title>`, files: { t: title } },
        at("Calibre", "X", title, "b.epub"),
      )
    }
    writeFileSync(at("Calibre", "metadata.db"), "")
    writeFileSync(at("Calibre", "X", "A", "b.mobi"), "")
    writeFileSync(at("Calibre", "X", "only.mobi"), "")
    writeFileSync(at("Calibre", "X", "A", "cover.jpg"), "")
    const before = list()

    const result = await library.add([calibre])

    expect(result.added).toBe(1)
    expect(result.alreadyThere).toBe(1)
    expect(result.unsupported).toEqual(["only.mobi"])
    expect(list()).toEqual(before)
  })

  it("names what it could not add, and adds the rest", async () => {
    writeFileSync(at("bad.epub"), "x")
    writeFileSync(at("paper.pdf"), "x")
    const result = await library.add([
      at("bad.epub"),
      at("paper.pdf"),
      await book("Good"),
    ])

    expect(result.unreadable).toEqual(["bad.epub"])
    expect(result.unsupported).toEqual(["paper.pdf"])
    expect(result.added).toBe(1)
  })

  it("passes over a file that it may not read, and adds the rest", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {})
    const [locked, readOnly] = [await book("Locked"), await book("Read only")]
    chmodSync(locked, 0o000)
    chmodSync(readOnly, 0o444)
    const result = await library.add([locked, readOnly, await book("Good")])

    expect(result).toMatchObject({ added: 2, unreadable: ["book.epub"] })
    expect(library.files).toHaveLength(2)
  })

  it("dates a book by the day it came in, also beside another edition", async () => {
    const before = Date.now() - 1000
    for (const text of ["first", "second"]) {
      const source = await book("Dune", "F", text)
      utimesSync(source, 1, 1)
      await library.add([source])
    }

    for (const { addedAt } of library.files)
      expect(addedAt).toBeGreaterThan(before)
  })

  it("uses an author folder that is there in another case", async () => {
    mkdirSync(at("Books", "LE GUIN"))
    await library.add([await book("Gifts", "Le Guin")])

    expect(placesOf(library)).toEqual(["LE GUIN/Gifts/Gifts - Le Guin.epub"])
  })

  it("keeps both of two books whose names the disk takes for one", async () => {
    await library.add([
      await book("Marat", "Peter Weiß", "first"),
      await book("Marat", "Peter Weiss", "second"),
    ])

    expect(placesOf(library)).toHaveLength(2)
  })

  it("is not hidden by an author with the name of calibre's database", async () => {
    await library.add([await book("A", "metadata.db"), await book("B")])

    expect(library.files).toHaveLength(2)
  })

  it("does not go on in a new folder when the Library goes away", async () => {
    const sources = [await book("A"), await book("B"), await book("C")]
    await expect(
      library.add(
        sources,
        (done) => done === 1 && renameSync(at("Books"), at("Moved")),
      ),
    ).rejects.toThrow()

    expect(existsSync(at("Books"))).toBe(false)
  })

  it("does not make a Library that is gone", async () => {
    rmSync(at("Books"), { recursive: true })

    await expect(library.add([await book("Dune")])).rejects.toThrow()
    expect(existsSync(at("Books"))).toBe(false)
  })
})

describe("Moving books to the Trash", () => {
  it("takes the file, and the folders that it leaves empty", async () => {
    await library.add([
      await book("A", "One"),
      await book("B", "One"),
      await book("C", "Two"),
    ])
    writeFileSync(at("Books", "Two", "C", ".DS_Store"), "")
    writeFileSync(at("Books", "One", "A", "notes.txt"), "mine")
    mkdirSync(at("Trash"))
    await library.trash(
      library.files.map(({ id }) => id),
      async (file) => renameSync(file, at("Trash", path.basename(file))),
    )

    expect(readdirSync(at("Trash"))).toHaveLength(3)
    expect(readdirSync(at("Books"), { recursive: true }).toSorted()).toEqual([
      "One",
      "One/A",
      "One/A/notes.txt",
    ])
    expect(library.files).toEqual([])
  })
})

describe("Scanning", () => {
  it("shows a broken book, and does not crash on it", async () => {
    writeFileSync(at("Books", "broken.epub"), "x")
    await library.scan()

    expect(library.files[0]).toMatchObject({ epub: null })
    expect(library.files[0]?.problem).toMatch(/damaged/)
  })

  it("leaves a calibre library alone, and removes old drafts", async () => {
    mkdirSync(at("Books", "Calibre", "A"), { recursive: true })
    writeFileSync(at("Books", "Calibre", "metadata.db"), "")
    await makeEpub({}, at("Books", "Calibre", "A", "a.epub"))
    writeFileSync(at("Books", ".bc-123.part"), "half")
    await library.scan()

    expect(library.files).toEqual([])
    expect(readdirSync(at("Books"))).toEqual(["Calibre"])
  })

  it("keeps the number of a file, and never gives one out again", async () => {
    await library.add([await book("A"), await book("B")])
    const [first, second] = library.files
    renameSync(first?.path ?? "", at("Books", "moved.epub"))
    await library.scan()

    const ids = library.files.map(({ id }) => id)
    expect(ids).toContain(second?.id)
    expect(ids).not.toContain(first?.id)
    expect(Math.max(...ids)).toBeGreaterThan(second?.id ?? 0)
  })

  it("says that the folder is gone, and finds it again", async () => {
    await library.add([await book("A")])
    renameSync(at("Books"), at("Away"))
    const [before] = library.files
    await library.scan()
    expect(library.problem).not.toBeNull()

    renameSync(at("Away"), at("Books"))
    await library.scan()
    expect(library.problem).toBeNull()
    expect(library.files.map(({ id }) => id)).toEqual([before?.id])
  })
})
