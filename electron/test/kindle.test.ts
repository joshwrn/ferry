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
import { setTimeout } from "node:timers/promises"

import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Activity, Book, Edit, SendResult } from "../../shared/domain.ts"
import type { KindleFile } from "../book-files.ts"
import { Bookshelf } from "../bookshelf.ts"
import { runJob } from "../jobs.ts"
import {
  findKindleFolder,
  Kindle,
  spaceNeeded,
  type Delivery,
} from "../kindle.ts"
import { Library } from "../library.ts"
import { SettingsStore } from "../settings.ts"
import { JPEG, makeEpub, temporaryFolder } from "./make-epub.ts"

let root: string
const at = (...names: string[]): string => path.join(root, ...names)
const KINDLE = "Kindle/books"

const put = (
  place: string,
  title: string,
  { text = title, tag = "" }: { text?: string; tag?: string } = {},
): Promise<string> => {
  mkdirSync(path.dirname(at(place)), { recursive: true })
  return makeEpub(
    {
      metadata: `<dc:title>${title}</dc:title><dc:creator>Ann</dc:creator><dc:subject>${tag}</dc:subject>`,
      files: { "OEBPS/one.xhtml": text },
    },
    at(place),
  )
}

const openShelf = ({
  onActivity = () => {},
  keepCover = async () => {},
  kindleFolder = at(KINDLE),
}: {
  onActivity?: (activity: Activity | null) => void
  keepCover?: (key: string) => Promise<unknown>
  kindleFolder?: string
} = {}): Bookshelf => {
  const settings = new SettingsStore(at("data"))
  settings.set({ libraryFolder: at("Books"), kindleFolder })
  return new Bookshelf({
    settings,
    dataFolder: at("data"),
    onShelfChanged: () => {},
    onActivity,
    keepCover,
    home: at("home"),
    volumes: at("Volumes"),
  })
}

const statesOf = (books: Book[]): Record<string, string> =>
  Object.fromEntries(books.map(({ name, state }) => [name, state]))

const states = async (shelf: Bookshelf): Promise<Record<string, string>> =>
  statesOf((await shelf.getShelf()).books)

beforeEach(() => {
  root = temporaryFolder()
  for (const folder of ["Books", KINDLE, "data", "home", "Volumes"])
    mkdirSync(at(folder), { recursive: true })
})

describe("A save that waits for another job", () => {
  const edit = (details: Edit["details"]): Edit => ({ details, cover: null })

  it("is in the Sync that comes right after it", async () => {
    await put("Books/Dune.epub", "Dune")
    await put(`${KINDLE}/Dune.epub`, "Dune")
    const shelf = openShelf()
    const [book] = (await shelf.getShelf()).books
    void shelf.update(book?.id ?? 0, edit({ title: "Dune Messiah" }))

    expect(await shelf.sync()).toMatchObject({ sent: 1, failed: [] })
    expect(await states(shelf)).toEqual({ "Dune Messiah": "synced" })
    expect(readdirSync(at(KINDLE))).toEqual(["Dune.epub"])
  })

  it("still finds its book after the one before it moved the folder", async () => {
    await put("Books/Ann/Dune/Dune - Ann.epub", "Dune")
    const shelf = openShelf()
    const id = (await shelf.getShelf()).books[0]?.id ?? 0
    await Promise.all([
      shelf.update(id, edit({ title: "Día" })),
      shelf.update(id, edit({ publisher: "Ace" })),
      shelf.update(id, edit({ year: "1965" })),
    ])

    expect((await shelf.getShelf()).books).toMatchObject([
      { id, details: { title: "Día", publisher: "Ace", year: "1965" } },
    ])
    expect(shelf.findFile(id)?.path.normalize()).toBe(
      at("Books/Ann/Día/Día - Ann.epub"),
    )
  })
})

describe("Sync", () => {
  it("sends what is missing, and overwrites what has changed where it is", async () => {
    await put("Books/New.epub", "New")
    await put("Books/Dune.epub", "Dune", { tag: "sand" })
    await put(`${KINDLE}/sub/old name.epub`, "Dune")
    await put(`${KINDLE}/Mine.epub`, "Mine")
    mkdirSync(at(KINDLE, "sub", "old name.sdr"))
    writeFileSync(at(KINDLE, "sub", "old name.sdr", "metadata.epub.lua"), "x")
    writeFileSync(at(KINDLE, "notes.txt"), "x")
    const shelf = openShelf()
    expect(await states(shelf)).toEqual({
      New: "missing",
      Dune: "changed",
      Mine: "onlyOnKindle",
    })

    const result = await shelf.sync()

    expect(result).toMatchObject({ sent: 2, failed: [], isCutOff: false })
    expect(await states(shelf)).toEqual({
      New: "synced",
      Dune: "synced",
      Mine: "onlyOnKindle",
    })
    expect(
      readdirSync(at(KINDLE), { recursive: true }).map(String).toSorted(),
    ).toEqual([
      "Mine.epub",
      "New - Ann.epub",
      "notes.txt",
      "sub",
      "sub/old name.epub",
      "sub/old name.sdr",
      "sub/old name.sdr/metadata.epub.lua",
    ])
    expect(
      readFileSync(at(KINDLE, "sub", "old name.epub")).equals(
        readFileSync(at("Books", "Dune.epub")),
      ),
    ).toBe(true)
  })

  it("leaves another edition alone until the user replaces it", async () => {
    await put("Books/Dune.epub", "Dune", { text: "second" })
    await put(`${KINDLE}/Dune.epub`, "Dune", { text: "first" })
    const before = readFileSync(at(KINDLE, "Dune.epub"))
    const shelf = openShelf()

    expect((await shelf.sync()).sent).toBe(0)
    expect(readFileSync(at(KINDLE, "Dune.epub")).equals(before)).toBe(true)

    const [book] = (await shelf.getShelf()).books
    expect(book?.state).toBe("otherEdition")
    await shelf.replaceOnKindle(book?.id ?? 0)
    expect(await states(shelf)).toEqual({ Dune: "synced" })
    expect(readdirSync(at(KINDLE))).toEqual(["Dune.epub"])
    await expect(shelf.replaceOnKindle(book?.id ?? 0)).rejects.toThrow(
      /no other edition/,
    )
  })

  it("does not take a name that another book has", async () => {
    await put("Books/Dune.epub", "Dune", { text: "mine" })
    await put(`${KINDLE}/dune - ann.epub`, "Something else")
    const shelf = openShelf()
    await shelf.sync()

    expect(readdirSync(at(KINDLE)).toSorted()).toEqual([
      "Dune - Ann (2).epub",
      "dune - ann.epub",
    ])
  })

  it("sends only the chosen books", async () => {
    await put("Books/A.epub", "A")
    await put("Books/B.epub", "B")
    const shelf = openShelf()
    const { books } = await shelf.getShelf()
    const b = books.find(({ name }) => name === "B")
    await shelf.sendToKindle([b?.id ?? 0])

    expect(await states(shelf)).toEqual({ A: "missing", B: "synced" })
  })

  it("settles with two equal books in the Library", async () => {
    await put("Books/A.epub", "A")
    await put("Books/A copy.epub", "A")
    const shelf = openShelf()

    expect((await shelf.sync()).sent).toBe(2)
    expect((await shelf.sync()).sent).toBe(0)
  })

  it("names a book that fails, and sends the rest", async () => {
    await put("Books/A.epub", "A")
    await put("Books/B.epub", "B")
    const shelf = openShelf({
      onActivity: (activity) =>
        activity?.done === 0 && rmSync(at("Books", "A.epub")),
    })
    vi.spyOn(console, "error").mockImplementationOnce(() => {})

    expect(await shelf.sync()).toMatchObject({
      sent: 1,
      failed: ["A"],
      isCutOff: false,
    })
  })

  it("stops between two books", async () => {
    for (const title of ["A", "B", "C"]) await put(`Books/${title}.epub`, title)
    const shelf: Bookshelf = openShelf({
      onActivity: (activity) => activity?.done === 1 && shelf.stop("send"),
    })

    expect((await shelf.sync()).sent).toBe(2)
    expect(readdirSync(at(KINDLE))).toHaveLength(2)
  })

  it("is stopped for good, also with another Send behind it", async () => {
    for (const title of ["A", "B", "C"]) await put(`Books/${title}.epub`, title)
    const later: Promise<SendResult>[] = []
    const shelf: Bookshelf = openShelf({
      onActivity: (activity) => {
        if (activity?.done !== 0 || later.length > 0) return
        shelf.stop("send")
        later.push(shelf.sendToKindle([]))
      },
    })

    expect((await shelf.sync()).sent).toBe(1)
    expect((await later[0])?.sent).toBe(0)
  })

  it("sends nothing when there is too little room", async () => {
    await put(`Books/A.epub`, "A")
    const library = new Library(at("Books"), {
      isInstalled: false,
      convert: async () => {},
    })
    await library.scan()
    const [book] = library.files
    const kindle = new Kindle(at(KINDLE), at("data", "kindle.json"))
    await kindle.scan()
    kindle.freeSpace = 10

    await expect(
      kindle.send(book ? [{ book, replaces: null }] : [], {
        onProgress: () => {},
        shouldStop: () => false,
      }),
    ).rejects.toThrow("The Kindle has 1 MB free, and these books need 1 MB.")
    expect(readdirSync(at(KINDLE))).toEqual([])
  })

  it.each([
    ["the Library", "Books/B.epub"],
    ["the Kindle", `${KINDLE}/B.epub`],
  ])(
    "leaves a book alone when it became another one in %s meanwhile",
    async (_where, place) => {
      for (const title of ["A", "B"]) {
        await put(`Books/${title}.epub`, title, { tag: "new" })
        await put(`${KINDLE}/${title}.epub`, title)
      }
      const other = await put("other.epub", "Another book")
      const shelf = openShelf({
        onActivity: (activity) =>
          activity?.done === 0 && renameSync(other, at(place)),
      })
      await shelf.getShelf()
      const before = readFileSync(at(KINDLE, "B.epub"))
      const expected = place.startsWith("Books") ? before : readFileSync(other)
      vi.spyOn(console, "error").mockImplementationOnce(() => {})

      expect(await shelf.sync()).toMatchObject({ sent: 1, failed: ["B"] })
      expect(readFileSync(at(KINDLE, "B.epub")).equals(expected)).toBe(true)
    },
  )

  it("is stopped before it starts, while it waits for another job", async () => {
    await put("Books/A.epub", "A")
    const shelf = openShelf()
    await shelf.getShelf()
    void shelf.scan()
    const sync = shelf.sync()
    shelf.stop("send")

    expect((await sync).sent).toBe(0)
    expect((await shelf.sync()).sent).toBe(1)
  })

  it("does not go on in the old folder when the user takes another one", async () => {
    for (const title of ["A", "B", "C"]) await put(`Books/${title}.epub`, title)
    mkdirSync(at("Other"))
    const shelf: Bookshelf = openShelf({
      onActivity: (activity) => {
        if (activity?.done !== 0) return
        shelf.offerFolder("kindle", at("Other"))
        void shelf.acceptFolder("kindle")
      },
    })

    expect((await shelf.sync()).sent).toBe(1)
    expect(await states(shelf)).toMatchObject({ A: "missing" })
  })

  it("keeps what was sent when the Kindle goes away", async () => {
    for (const title of ["A", "B", "C"]) await put(`Books/${title}.epub`, title)
    const shelf = openShelf({
      onActivity: (activity) =>
        activity?.done === 1 && renameSync(at("Kindle"), at("Away")),
    })

    expect(await shelf.sync()).toMatchObject({
      sent: 1,
      failed: [],
      isCutOff: true,
    })
    expect(existsSync(at("Kindle"))).toBe(false)
    expect(await states(shelf)).toMatchObject({ A: "synced", B: "missing" })
    expect(await states(openShelf())).toMatchObject({
      A: "synced",
      B: "missing",
    })
  })

  it("does nothing without a Kindle, and never makes its folder", async () => {
    await put("Books/A.epub", "A")
    rmSync(at("Kindle"), { recursive: true })
    const shelf = openShelf()

    expect(await states(shelf)).toEqual({ A: "unknown" })
    await expect(shelf.sync()).rejects.toThrow(/not connected/)
    expect(existsSync(at("Kindle"))).toBe(false)
  })
})

describe("The Kindle while it is away", () => {
  it("is remembered, also by the next launch", async () => {
    await put("Books/A.epub", "A")
    await put(`${KINDLE}/B.epub`, "B")
    await openShelf().getShelf()
    renameSync(at("Kindle"), at("Away"))

    const shelf = await openShelf().getShelf()
    expect(statesOf(shelf.books)).toEqual({ A: "missing", B: "onlyOnKindle" })
    expect(shelf.kindle.isConnected).toBe(false)
    expect(shelf.kindle.lastSeenAt).toBeGreaterThan(0)
  })

  it("is not mixed up with another folder, or with a broken memory", async () => {
    await put(`${KINDLE}/B.epub`, "B")
    const memory = at("data", "kindle.json")
    await new Kindle(at(KINDLE), memory).scan()

    expect(new Kindle(at(KINDLE), memory).files).toHaveLength(1)
    expect(new Kindle(at("other"), memory).files).toEqual([])
    writeFileSync(memory, "{")
    expect(new Kindle(at(KINDLE), memory).lastSeenAt).toBeNull()
  })

  it("keeps its books when it goes away during a scan", async () => {
    await put(`${KINDLE}/A.epub`, "A")
    await put(`${KINDLE}/B.epub`, "B")
    const kindle = new Kindle(at(KINDLE), at("data", "kindle.json"))
    await kindle.scan()
    const memory = readFileSync(at("data", "kindle.json"), "utf8")
    utimesSync(at(KINDLE, "A.epub"), 1, 1)

    const scan = kindle.scan()
    renameSync(at("Kindle"), at("Away"))
    await scan

    expect(kindle.isConnected).toBe(false)
    expect(kindle.files).toHaveLength(2)
    expect(readFileSync(at("data", "kindle.json"), "utf8")).toBe(memory)
  })
})

it("says that the folder of the Kindle cannot be read", async () => {
  await put("Books/A.epub", "A")
  chmodSync(at(KINDLE), 0o000)
  vi.spyOn(console, "error").mockImplementation(() => {})
  const shelf = openShelf()

  expect((await shelf.getShelf()).kindle).toMatchObject({
    isConnected: true,
    problem: expect.stringMatching(/Privacy/),
  })
  expect(await states(shelf)).toEqual({ A: "unknown" })
  await expect(shelf.sync()).rejects.toThrow(/cannot be used/)

  chmodSync(at(KINDLE), 0o755)
  await shelf.scan()
  expect((await shelf.getShelf()).kindle.problem).toBeNull()
  vi.restoreAllMocks()
})

it("shows a bad file on the Kindle beside the good ones", async () => {
  await put(`${KINDLE}/A.epub`, "A")
  writeFileSync(at(KINDLE, "bad.epub"), "x")
  const shelf = openShelf()

  expect(await states(shelf)).toEqual({
    A: "onlyOnKindle",
    bad: "onlyOnKindle",
  })
})

it("copies a book that is only on the Kindle into the Library", async () => {
  await put(`${KINDLE}/A.epub`, "A")
  const shelf = openShelf()
  const [book] = (await shelf.getShelf()).books
  await shelf.addFromKindle([book?.id ?? 0])

  expect(await states(shelf)).toEqual({ A: "synced" })
  expect(existsSync(at("Books", "Ann", "A", "A - Ann.epub"))).toBe(true)
})

it("says that the Kindle went away before its books were added", async () => {
  await put(`${KINDLE}/A.epub`, "A")
  const shelf = openShelf()
  const [book] = (await shelf.getShelf()).books
  renameSync(at("Kindle"), at("Away"))

  await expect(shelf.addFromKindle([book?.id ?? 0])).rejects.toThrow(
    "The Kindle is not connected.",
  )
})

it("keeps the covers of the books that are only on the Kindle", async () => {
  const COVER = {
    manifest: '<item id="c" href="cover.jpg" media-type="image/jpeg"/>',
  }
  for (const place of ["Books/A.epub", `${KINDLE}/A.epub`, `${KINDLE}/B.epub`])
    await makeEpub(
      {
        ...COVER,
        files: {
          "OEBPS/cover.jpg": JPEG,
          "OEBPS/one.xhtml": path.basename(place),
        },
      },
      at(place),
    )
  const keepCover = vi.fn(async () => {})
  const { books } = await openShelf({ keepCover }).getShelf()
  const own = books.find(({ state }) => state === "onlyOnKindle")

  expect(keepCover.mock.calls).toEqual([[own?.coverKey]])
})

describe("The room that books need", () => {
  const delivery = (size: number, replaced: number | null): Delivery => {
    const file = (bytes: number): KindleFile => ({
      id: 1,
      path: "",
      size: bytes,
      modifiedAt: 0,
      addedAt: 0,
      epub: null,
      problem: null,
      reading: null,
    })
    return {
      book: file(size),
      replaces: replaced === null ? null : file(replaced),
    }
  }

  it.each<[string, Delivery[], number]>([
    ["nothing", [], 0],
    ["new books", [delivery(5, null), delivery(3, null)], 8],
    ["a book that grows", [delivery(5, 3)], 5],
    ["a book that shrinks", [delivery(5, 9)], 5],
    [
      "one that grows before one that shrinks",
      [delivery(18, 3), delivery(10, 20)],
      25,
    ],
  ])("counts %s", (_what, deliveries, needed) => {
    expect(spaceNeeded(deliveries)).toBe(needed)
  })
})

it("ejects only after the job before it", async () => {
  const steps: string[] = []
  const shelf = openShelf({ kindleFolder: "/Volumes/No such Kindle/books" })
  void runJob(async () => {
    await setTimeout(20)
    steps.push("sent a book")
  })
  await shelf.ejectKindle(async (volume) => void steps.push(volume))

  expect(steps).toEqual(["sent a book", "/Volumes/No such Kindle"])
})

it.each([
  ["/Volumes/No such Kindle/koreader/books", "/Volumes/No such Kindle"],
  ["/Users/me/Kindle books", "/Users/me/Kindle books"],
])(
  "opens the disk of %s in Finder, or the folder when it is on the Mac",
  (kindleFolder, place) => {
    expect(openShelf({ kindleFolder }).kindlePath()).toBe(place)
  },
)

describe("Finding the folder of a Kindle", () => {
  const write = (settings: string): void => {
    mkdirSync(at("Volumes", "K", "koreader"), { recursive: true })
    mkdirSync(at("Volumes", "K", "ebooks"), { recursive: true })
    mkdirSync(at("Volumes", "Other"), { recursive: true })
    writeFileSync(
      at("Volumes", "K", "koreader", "settings.reader.lua"),
      settings,
    )
  }

  it.each([
    ['return {\n    ["home_dir"] = "/mnt/us/ebooks",\n}', "Volumes/K/ebooks"],
    ["return {}", "Volumes/K"],
  ])("reads it from KOReader", async (settings, folder) => {
    write(settings)
    expect(await findKindleFolder(at("Volumes"))).toBe(at(folder))
  })

  it("finds none that is not there", async () => {
    expect(await findKindleFolder(at("Volumes"))).toBeNull()
    write('["home_dir"] = "/mnt/us/gone"')
    expect(await findKindleFolder(at("Volumes"))).toBeNull()
    write('["home_dir"] = "/mnt/us/koreader/settings.reader.lua/books"')
    expect(await findKindleFolder(at("Volumes"))).toBeNull()
    expect(await findKindleFolder(at("nowhere"))).toBeNull()
  })

  it.each(["/mnt/us/../../../Books", "/mnt", "/"])(
    "does not follow a Kindle out of its own disk, to %s",
    async (home) => {
      write(`["home_dir"] = "${home}"`)
      expect(await findKindleFolder(at("Volumes"))).toBeNull()
    },
  )
})
