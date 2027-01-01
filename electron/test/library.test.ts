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

import type { Edit } from "../../shared/domain.ts"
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

const NO_CALIBRE = { isInstalled: false, convert: async () => {} }

const placesOf = (shelf: Library): string[] =>
  shelf.files.map((file) => path.relative(shelf.folder, file.path))

beforeEach(() => {
  root = temporaryFolder()
  mkdirSync(at("Books"))
  library = new Library(at("Books"), NO_CALIBRE)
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
      needCalibre: [],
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
    expect(result.needCalibre).toEqual(["only.mobi"])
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
      library.add(sources, {
        onProgress: (done) => {
          if (done === 1) renameSync(at("Books"), at("Moved"))
        },
      }),
    ).rejects.toThrow()

    expect(existsSync(at("Books"))).toBe(false)
  })

  it("stops between two books", async () => {
    const stopping = new AbortController()
    const sources = [await book("A"), await book("B"), await book("C")]
    const result = await library.add(sources, {
      onProgress: (done) => {
        if (done === 1) stopping.abort()
      },
      signal: stopping.signal,
    })

    expect(result).toMatchObject({ added: 2, unreadable: [] })
    expect(library.files).toHaveLength(2)
  })

  it("does not make a Library that is gone", async () => {
    rmSync(at("Books"), { recursive: true })

    await expect(library.add([await book("Dune")])).rejects.toThrow()
    expect(existsSync(at("Books"))).toBe(false)
  })
})

describe("Saving an edit", () => {
  const place = async (
    file: string,
    parts: Parameters<typeof makeEpub>[0] = {},
  ): Promise<void> => {
    mkdirSync(path.dirname(at("Books", file)), { recursive: true })
    await makeEpub(parts, at("Books", file))
  }

  /** Every file and folder in the Library. */
  const tree = (): string[] =>
    readdirSync(at("Books"), { recursive: true }).map(String).toSorted()

  const update = async (
    file: string,
    details: Edit["details"],
  ): Promise<void> => {
    await library.scan()
    const book = library.files.find(({ path }) => path === at("Books", file))
    await library.update(book?.id ?? 0, { details, cover: null })
  }

  it("moves the folder along with a book that is alone in it", async () => {
    await place("F/Dune/Dune - F.epub")
    await library.scan()
    const before = library.files[0]
    await update("F/Dune/Dune - F.epub", {
      title: "Dune: Messiah",
      authors: ["Frank Herbert"],
    })

    expect(tree()).toEqual([
      "Frank Herbert",
      "Frank Herbert/Dune_ Messiah",
      "Frank Herbert/Dune_ Messiah/Dune_ Messiah - Frank Herbert.epub",
    ])
    expect(library.files[0]).toMatchObject({
      id: before?.id,
      addedAt: before?.addedAt,
      epub: { details: { title: "Dune: Messiah" } },
    })
  })

  it.each<
    [string, { start: string[]; details: Edit["details"]; end: string[] }]
  >([
    [
      "from the top of the Library",
      {
        start: ["dune.epub"],
        details: { publisher: "Ace" },
        end: ["Frank Herbert/Dune/Dune - Frank Herbert.epub"],
      },
    ],
    [
      "that is alone in an author folder",
      {
        start: ["Old/dune.epub"],
        details: { authors: ["New"] },
        end: ["New/Dune/Dune - New.epub"],
      },
    ],
    [
      "that lies beside another one",
      {
        start: ["F/Dune/Dune - F.epub", "F/Dune/Dune - F (2).epub"],
        details: { title: "Other", authors: ["F"] },
        end: ["F/Dune/Dune - F (2).epub", "F/Other/Other - F.epub"],
      },
    ],
    [
      "into a folder that another book is in",
      {
        start: ["F/Old/Old - F.epub", "F/Dune/Dune - F.epub"],
        details: { title: "Dune", authors: ["F"] },
        end: ["F/Dune/Dune - F (2).epub", "F/Dune/Dune - F.epub"],
      },
    ],
    [
      "to the same names in another case",
      {
        start: ["frank herbert/DUNE/DUNE - frank herbert.epub"],
        details: { publisher: "Ace" },
        end: ["Frank Herbert/Dune/Dune - Frank Herbert.epub"],
      },
    ],
    [
      "but not the folder of an author with other books",
      {
        start: ["FRANK HERBERT/DUNE/a.epub", "FRANK HERBERT/Other/b.epub"],
        details: { publisher: "Ace" },
        end: [
          "FRANK HERBERT/Dune/Dune - Frank Herbert.epub",
          "FRANK HERBERT/Other/b.epub",
        ],
      },
    ],
  ])("moves a book %s", async (_what, { start, details, end }) => {
    for (const [index, file] of start.entries())
      await place(file, { files: { "OEBPS/one.xhtml": `${index}` } })
    await update(start[0] ?? "", details)

    expect(tree().filter((name) => name.endsWith(".epub"))).toEqual(end)
    expect(placesOf(library)).toEqual(end)
    // No folder is left empty.
    const folders = tree().filter((name) => !name.endsWith(".epub"))
    for (const folder of folders)
      expect(end.some((file) => file.startsWith(`${folder}/`))).toBe(true)
  })

  it("moves a book into a folder that only Finder has been in", async () => {
    await place("F/Old/Old - F.epub")
    mkdirSync(at("Books", "F", "New"))
    writeFileSync(at("Books", "F", "New", ".DS_Store"), "")
    await update("F/Old/Old - F.epub", { title: "New", authors: ["F"] })

    expect(placesOf(library)).toEqual(["F/New/New - F.epub"])
    expect(existsSync(at("Books", "F", "Old"))).toBe(false)
  })

  it("keeps the number in the name of a second edition", async () => {
    const second = "Frank Herbert/Dune/Dune - Frank Herbert (2).epub"
    await place("Frank Herbert/Dune/Dune - Frank Herbert.epub")
    await place(second, { files: { "OEBPS/one.xhtml": "second" } })
    for (const publisher of ["A", "B", "C"]) await update(second, { publisher })

    expect(placesOf(library)).toEqual([
      second,
      "Frank Herbert/Dune/Dune - Frank Herbert.epub",
    ])
  })

  it("keeps the book as it was when the copy has anything else changed", async () => {
    await place("Dune.epub")
    const file = at("Books", "Dune.epub")
    const bytes = readFileSync(file)
    // A chapter that is not what the directory of the ZIP says it is.
    const directory = bytes.lastIndexOf("OEBPS/one.xhtml")
    bytes.writeUInt32LE(1, directory - 46 + 16)
    writeFileSync(file, bytes)
    const other = { title: "Other", authors: ["Someone"] }

    await expect(update("Dune.epub", other)).rejects.toThrow(
      /Nothing was saved/,
    )
    expect(readFileSync(file).equals(bytes)).toBe(true)
    expect(tree()).toEqual(["Dune.epub"])
  })

  it("says in words that the disk refuses it", async () => {
    await place("F/Dune/Dune - F.epub")
    chmodSync(at("Books/F/Dune"), 0o500)
    await expect(
      update("F/Dune/Dune - F.epub", { title: "Other" }),
    ).rejects.toThrow(/^macOS does not let the app change this book/)
    chmodSync(at("Books/F/Dune"), 0o700)
  })

  it("says that the book is gone", async () => {
    await expect(update("none.epub", { title: "A" })).rejects.toThrow(
      /no longer/,
    )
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
