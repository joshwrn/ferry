import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"

import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Activity, Reading } from "../../shared/domain.ts"
import { Bookshelf } from "../bookshelf.ts"
import { parseLuaTable } from "../lua-table.ts"
import { SettingsStore } from "../settings.ts"
import { makeEpub, temporaryFolder } from "./make-epub.ts"

const parse = (text: string): unknown => parseLuaTable(Buffer.from(text))

describe("A table of KOReader", () => {
  it("is read as KOReader writes it", () => {
    const table = parse(`-- /mnt/us/books/A.sdr/metadata.epub.lua
return {
    ["annotations"] = {
        [1] = {
            ["text"] = "He said \\"no\\" \\\\ and\\
left\\13\\0091",
        },
    },
    ["empty"] = {},
    ["last"] = -5,
    ["percent_finished"] = 0.54838709677419,
    ["big"] = 1e+15,
    ["no"] = false,
    ["title"] = "Día",
}
`)

    expect(table).toEqual(
      new Map<string, unknown>([
        [
          "annotations",
          new Map([[1, new Map([["text", 'He said "no" \\ and\nleft\r\t1']])]]),
        ],
        ["empty", new Map()],
        ["last", -5],
        ["percent_finished", 0.548_387_096_774_19],
        ["big", 1e15],
        ["no", false],
        ["title", "Día"],
      ]),
    )
  })

  it.each([
    ["nothing", ""],
    ["half a file", 'return {\n    ["a"] = "b'],
    ["a program", 'return os.execute("rm -rf /")'],
    ["a program in a table", 'return { ["a"] = os.exit(), }'],
    ["a program after the table", "return {}\nos.exit()"],
    ["a table without an end", `return ${'{ ["a"] = '.repeat(100_000)}`],
  ])("is refused when it is %s", (_what, text) => {
    expect(() => parse(text)).toThrow()
  })
})

let root: string
const at = (...names: string[]): string => path.join(root, ...names)
const SETTINGS = "Kindle/koreader/settings"
const STATISTICS = `${SETTINGS}/statistics.sqlite3`
const COVERS = `${SETTINGS}/bookinfo_cache.sqlite3`

const put = (place: string, title: string, tag = ""): Promise<string> => {
  mkdirSync(path.dirname(at(place)), { recursive: true })
  return makeEpub(
    {
      metadata: `<dc:title>${title}</dc:title><dc:creator>Ann</dc:creator><dc:subject>${tag}</dc:subject>`,
      files: { "OEBPS/one.xhtml": title },
    },
    at(place),
  )
}

const putSidecar = (name: string, table: string, ending = ""): void => {
  const folder = at("Kindle/books", `${name}.sdr`)
  mkdirSync(folder, { recursive: true })
  writeFileSync(
    path.join(folder, `metadata.epub.lua${ending}`),
    `-- x\nreturn {${table}}\n`,
  )
}

const withDatabase = <TResult>(
  place: string,
  use: (database: DatabaseSync) => TResult,
): TResult => {
  const database = new DatabaseSync(at(place))
  try {
    return use(database)
  } finally {
    database.close()
  }
}

const putStatistics = (rows: string): void =>
  withDatabase(STATISTICS, (database) =>
    database.exec(
      `PRAGMA journal_mode = WAL; CREATE TABLE book (id INTEGER PRIMARY KEY, title TEXT, last_open INTEGER, md5 TEXT, total_read_time INTEGER); INSERT INTO book VALUES ${rows}`,
    ),
  )

/** The covers that KOReader keeps, in a database like its own. */
const putCovers = (...names: string[]): void =>
  withDatabase(COVERS, (database) => {
    database.exec(
      "PRAGMA journal_mode = WAL; CREATE TABLE bookinfo (bcid INTEGER PRIMARY KEY AUTOINCREMENT, directory TEXT NOT NULL, filename TEXT NOT NULL); CREATE UNIQUE INDEX dir_filename ON bookinfo(directory, filename); CREATE TABLE config (key TEXT PRIMARY KEY, value TEXT); INSERT INTO config VALUES ('version', '20201210')",
    )
    const add = database.prepare(
      "INSERT INTO bookinfo (directory, filename) VALUES (?, ?)",
    )
    for (const name of names) add.run("/mnt/us/books/", name)
  })

const coversLeft = (): unknown[] =>
  withDatabase(COVERS, (database) =>
    database
      .prepare("SELECT filename FROM bookinfo ORDER BY filename")
      .all()
      .map(({ filename }) => filename),
  )

const openShelf = (
  onActivity: (activity: Activity | null) => void = () => {},
): Bookshelf => {
  const settings = new SettingsStore(at("data"))
  settings.set({ libraryFolder: at("Books"), kindleFolder: at("Kindle/books") })
  return new Bookshelf({
    settings,
    dataFolder: at("data"),
    onShelfChanged: () => {},
    onActivity,
    keepCover: async () => {},
    home: at("home"),
    volumes: at("Volumes"),
  })
}

const readingOf = async (
  name: string,
  shelf = openShelf(),
): Promise<Reading | null | undefined> =>
  (await shelf.getShelf()).books.find((book) => book.name === name)?.reading

beforeEach(() => {
  root = temporaryFolder()
  for (const folder of ["Books", "Kindle/books", SETTINGS, "data", "Volumes"])
    mkdirSync(at(folder), { recursive: true })
})

describe("The reading of a book", () => {
  it("is null for a book that was never opened", async () => {
    await put("Kindle/books/A.epub", "A")

    expect(await readingOf("A")).toBeNull()
  })

  it.each([
    ["reading", '["percent_finished"] = 0.5,', { progress: 0.5 }],
    [
      "finished",
      '["percent_finished"] = 0.9, ["summary"] = { ["status"] = "complete", },',
      { progress: 0.9 },
    ],
    [
      "onHold",
      '["summary"] = { ["status"] = "abandoned", },',
      { progress: null },
    ],
    ["abandoned", '["summary"] = { ["status"] = "dnf", },', { progress: null }],
    [
      "reading",
      '["percent_finished"] = 7, ["summary"] = { ["status"] = "constructor", },',
      { progress: null },
    ],
  ])("is %s", async (status, table, rest) => {
    await put("Kindle/books/A.epub", "A")
    putSidecar("A", table)

    expect(await readingOf("A")).toMatchObject({ status, ...rest })
  })

  it("comes from the file before, when the last one is cut off", async () => {
    await put("Kindle/books/A.epub", "A")
    putSidecar("A", '["percent_finished"] = 0.4,', ".old")
    writeFileSync(at("Kindle/books/A.sdr/metadata.epub.lua"), "return {\n  [")

    expect(await readingOf("A")).toMatchObject({ progress: 0.4 })
    expect(readdirSync(at("Kindle/books/A.sdr"))).toHaveLength(2)
  })

  it.each(["cover.jpg", "custom_metadata.lua"])(
    "does not need a position to know the %s of KOReader",
    async (name) => {
      await put("Kindle/books/A.epub", "A")
      const find = async (): Promise<unknown> =>
        (await openShelf().getShelf()).books[0]
      expect(await find()).toMatchObject({ hasKoreaderDetails: false })

      mkdirSync(at("Kindle/books/A.sdr"))
      writeFileSync(at("Kindle/books/A.sdr", name), "x")
      expect(await find()).toMatchObject({
        reading: null,
        hasKoreaderDetails: true,
      })
    },
  )

  it("adds up the time of a book that had two titles, and leaves no file there", async () => {
    await put("Kindle/books/A.epub", "A")
    putSidecar("A", '["partial_md5_checksum"] = "abc",')
    putStatistics(
      "(1, 'A', 1000, 'abc', 60), (2, 'Old A', 3000, 'abc', 30), (3, 'B', 9000, 'def', 7)",
    )

    expect(await readingOf("A")).toMatchObject({
      secondsRead: 90,
      lastReadAt: 3_000_000,
    })
    expect(readdirSync(at(SETTINGS))).toEqual(["statistics.sqlite3"])
  })

  it("counts the times that KOReader has not put in its database yet", async () => {
    await put("Kindle/books/A.epub", "A")
    putSidecar("A", '["partial_md5_checksum"] = "abc",')
    putStatistics("(1, 'A', 1000, 'abc', 60)")
    const koreader = new DatabaseSync(at(STATISTICS))
    koreader.exec("UPDATE book SET total_read_time = 90")

    expect(await readingOf("A")).toMatchObject({ secondsRead: 90 })
    koreader.close()
  })

  it("has no times when the book or its row has no md5", async () => {
    await put("Kindle/books/A.epub", "A")
    putSidecar("A", '["partial_md5_checksum"] = "",')
    putStatistics("(1, 'B', 1000, '', 60), (2, 'C', 1000, NULL, 60)")

    expect(await readingOf("A")).toMatchObject({ secondsRead: null })
  })

  it.each([
    ["damaged", (): void => writeFileSync(at(STATISTICS), "not a database")],
    [
      "a search without an end",
      (): void =>
        withDatabase(STATISTICS, (database) =>
          database.exec(
            "CREATE VIEW book AS WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n) SELECT i AS md5, i AS total_read_time, i AS last_open FROM n",
          ),
        ),
    ],
    [
      "without a last time that can be",
      (): void => putStatistics("(1, 'A', 9e300, 'abc', 0)"),
    ],
  ])(
    "is there without the times when the statistics are %s",
    async (_what, write) => {
      await put("Kindle/books/A.epub", "A")
      putSidecar(
        "A",
        '["percent_finished"] = 0.4, ["partial_md5_checksum"] = "abc",',
      )
      write()
      vi.spyOn(console, "error").mockImplementation(() => {})

      expect(await readingOf("A")).toMatchObject({
        progress: 0.4,
        secondsRead: null,
        lastReadAt: null,
      })
      vi.restoreAllMocks()
    },
  )

  it("is still known while the Kindle is away", async () => {
    await put("Books/A.epub", "A")
    await put("Kindle/books/A.epub", "A")
    putSidecar("A", '["percent_finished"] = 0.4,')
    await readingOf("A")
    renameSync(at("Kindle"), at("Away"))

    expect(await readingOf("A")).toMatchObject({ progress: 0.4 })
  })
})

describe("The covers that KOReader keeps", () => {
  beforeEach(async () => {
    await put("Books/Día.epub", "Día", "new")
    await put("Books/New.epub", "New")
    await put("Kindle/books/Día.epub".normalize("NFD"), "Día")
  })

  it("are forgotten for the books that a Sync sends, and for no others", async () => {
    putCovers("Día.epub", "New - Ann.epub", "Other.epub")

    expect(await openShelf().sync()).toMatchObject({
      sent: 2,
      hasOldCovers: false,
    })
    expect(coversLeft()).toEqual(["Other.epub"])
    expect(readdirSync(at(SETTINGS))).toEqual(["bookinfo_cache.sqlite3"])
    expect(
      withDatabase(COVERS, (database) =>
        database.prepare("SELECT value FROM config").get(),
      ),
    ).toEqual({ value: "20201210" })
  })

  it.each(["-wal", "-journal"])(
    "are left alone beside an unfinished %s, and forgotten once it is gone",
    async (ending) => {
      putCovers("Día.epub", "Other.epub")
      const before = readFileSync(at(COVERS))
      writeFileSync(at(`${COVERS}${ending}`), "x")
      const errors = vi.spyOn(console, "error").mockImplementation(() => {})
      const shelf = openShelf()
      expect(await shelf.sync()).toMatchObject({
        sent: 2,
        failed: [],
        hasOldCovers: true,
      })
      expect(readFileSync(at(COVERS))).toEqual(before)

      // A Sync that sends nothing has nothing to say, and a scan does not try again and again.
      expect(await shelf.sync()).toMatchObject({ sent: 0, hasOldCovers: false })
      await shelf.scan()
      expect(errors).toHaveBeenCalledOnce()

      rmSync(at(`${COVERS}${ending}`))
      renameSync(at("Kindle"), at("Away"))
      await shelf.scan()
      renameSync(at("Away"), at("Kindle"))
      await shelf.scan()
      vi.restoreAllMocks()
      expect(coversLeft()).toEqual(["Other.epub"])
    },
  )

  it("are forgotten beside the empty files that SQLite can leave", async () => {
    putCovers("Día.epub")
    writeFileSync(at(`${COVERS}-wal`), "")

    expect(await openShelf().sync()).toMatchObject({ hasOldCovers: false })
    expect(coversLeft()).toEqual([])
  })

  it("are forgotten when the Kindle is back after a Sync that was cut off", async () => {
    putCovers("Día.epub", "New - Ann.epub", "Other.epub")
    const shelf = openShelf(
      (activity) =>
        activity?.done === 1 && renameSync(at("Kindle"), at("Away")),
    )
    expect(await shelf.sync()).toMatchObject({ sent: 1, isCutOff: true })
    renameSync(at("Away"), at("Kindle"))
    expect(coversLeft()).toHaveLength(3)

    // Also of the book that failed, because nothing tells how far it came.
    await openShelf().getShelf()
    expect(coversLeft()).toEqual(["Other.epub"])
  })

  it("are left alone when their database is damaged", async () => {
    putCovers("Día.epub")
    // The last page, which no row of a book is on.
    const damaged = readFileSync(at(COVERS))
    damaged.fill(7, damaged.length - 4096)
    writeFileSync(at(COVERS), damaged)
    vi.spyOn(console, "error").mockImplementation(() => {})

    expect(await openShelf().sync()).toMatchObject({
      sent: 2,
      hasOldCovers: true,
    })
    vi.restoreAllMocks()
    expect(readFileSync(at(COVERS))).toEqual(damaged)
  })

  it("lose the draft of a refresh that was cut off", async () => {
    putCovers("Día.epub")
    writeFileSync(at(`${SETTINGS}/.bc-0a1b2c3d.part`), "x")

    await openShelf().sync()
    expect(readdirSync(at(SETTINGS))).toEqual(["bookinfo_cache.sqlite3"])
  })

  it("need nothing when the database has no table of them", async () => {
    withDatabase(COVERS, (database) => database.exec("CREATE TABLE a (b)"))
    const before = readFileSync(at(COVERS))

    expect(await openShelf().sync()).toMatchObject({ hasOldCovers: false })
    expect(readFileSync(at(COVERS))).toEqual(before)
  })

  it("need nothing when KOReader keeps none", async () => {
    expect(await openShelf().sync()).toMatchObject({ hasOldCovers: false })
    expect(existsSync(at(COVERS))).toBe(false)
  })
})
