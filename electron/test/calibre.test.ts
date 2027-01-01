import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import path from "node:path"

import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Activity, EditableDetails } from "../../shared/domain.ts"
import { Bookshelf } from "../bookshelf.ts"
import { Calibre } from "../calibre.ts"
import { missingDetails } from "../fill-in.ts"
import { runJob } from "../jobs.ts"
import { Library } from "../library.ts"
import { SettingsStore } from "../settings.ts"
import { makeEpub, temporaryFolder } from "./make-epub.ts"

let root: string
const at = (...names: string[]): string => path.join(root, ...names)

const APPLICATIONS = ["/Applications"]
const hasCalibre = new Calibre({ configFolder: "", applications: APPLICATIONS })
  .isInstalled

const QUERY = {
  title: "Emma",
  authors: ["Jane Austen", "Ann Other"],
  isbn: "9780000000002",
}

/** A calibre of which the commands are shell scripts, so that no test needs the internet. */
const fakeCalibre = (
  search: string,
  convert = "exit 1",
): { applications: string[] } => {
  const programs = at("Applications/calibre.app/Contents/MacOS")
  mkdirSync(programs, { recursive: true })
  const scripts = { "calibre-debug": search, "ebook-convert": convert }
  for (const [name, script] of Object.entries(scripts)) {
    writeFileSync(path.join(programs, name), `#!/bin/sh\n${script}`)
    chmodSync(path.join(programs, name), 0o755)
  }
  return { applications: [at("Applications")] }
}

const opf = (metadata: string): string =>
  `<?xml version='1.0' encoding='utf-8'?><package xmlns="http://www.idpf.org/2007/opf" version="2.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">${metadata}</metadata></package>`

const COVER = "https://books.google.com/books?id=0&img=1"

/** A search that answers with these for every book. */
const found = (...matches: string[]): string =>
  `cat <<'END'\n${JSON.stringify(
    matches.map((metadata, index) => ({
      id: String(index),
      opf: opf(metadata),
      cover: index === 0 ? COVER : null,
    })),
  )}\nEND`

const FAR_FROM_DONE = "exec sleep 20"
const NOTHING_FOUND = `echo "No results found" >&2\nexit 1`
const NO_INTERNET = `echo "URLError: <urlopen error>" >&2\n${NOTHING_FOUND}`

beforeEach(() => {
  root = temporaryFolder()
  for (const folder of ["Books", "data", "home", "Volumes"])
    mkdirSync(at(folder))
})

describe.skipIf(!hasCalibre)("Converting", () => {
  const openLibrary = (): Library =>
    new Library(
      at("Books"),
      new Calibre({ configFolder: at("calibre"), applications: APPLICATIONS }),
    )

  /** RTF, because that is the one that is plain text. */
  const writeRtf = (name: string, title: string, author: string): string => {
    writeFileSync(
      at(name),
      String.raw`{\rtf1\ansi{\info{\title ${title}}{\author ${author}}}{\fonttbl{\f0 Times;}}\f0 Once there was a zone.\par}`,
    )
    return at(name)
  }

  it("makes an EPUB, with one author who has an “and”, and no cover", async () => {
    const source = writeRtf(
      "zone.rtf",
      "The Zone",
      "Arkady and Boris Strugatsky",
    )
    const original = readFileSync(source)
    const library = openLibrary()
    const result = await library.add([source])

    expect(result).toMatchObject({ added: 1, unreadable: [], needCalibre: [] })
    expect(library.files[0]?.epub).toMatchObject({
      details: { title: "The Zone", authors: ["Arkady and Boris Strugatsky"] },
      hasCover: false,
      lock: null,
    })
    expect(readFileSync(source).equals(original)).toBe(true)
  }, 20_000)

  it("knows a book that it converted before, and one that is there as an EPUB", async () => {
    const source = writeRtf("zone.rtf", "The Zone", "Ann Other")
    const other = writeRtf("dune.rtf", "Dune", "Frank Herbert")
    const epub = await makeEpub({
      metadata:
        "<dc:title>Dune</dc:title><dc:creator>Frank Herbert</dc:creator>",
    })
    const library = openLibrary()
    await library.add([source, epub])
    const id = library.files.find(({ path: file }) => file.includes("Zone"))?.id
    await library.update(id ?? 0, { details: { title: "New" }, cover: null })

    expect(await library.add([source, other])).toMatchObject({
      added: 0,
      alreadyThere: 2,
    })
  }, 20_000)

  it("keeps two files apart that say nothing about themselves", async () => {
    for (const [folder, text] of [
      ["a", "One."],
      ["b", "Two."],
    ] as const) {
      mkdirSync(at(folder))
      writeFileSync(at(folder, "notes.rtf"), String.raw`{\rtf1 ${text}\par}`)
    }
    const library = openLibrary()
    await library.add([at("a"), at("b")])

    expect(
      library.files.map(({ epub }) => [
        epub?.details.title,
        epub?.details.authors,
      ]),
    ).toEqual([
      ["notes", []],
      ["notes", []],
    ])
  }, 20_000)

  it("names a book that cannot be converted", async () => {
    writeFileSync(at("junk.mobi"), "junk")
    vi.spyOn(console, "error").mockImplementationOnce(() => {})

    expect(await openLibrary().add([at("junk.mobi")])).toMatchObject({
      added: 0,
      unreadable: ["junk.mobi"],
    })
  }, 20_000)
})

describe("Adding with calibre", () => {
  const openShelf = async (
    convert: string,
    onActivity: (activity: Activity | null) => void = () => {},
  ): Promise<Bookshelf> => {
    const settings = new SettingsStore(at("data"))
    settings.set({ libraryFolder: at("Books") })
    const shelf = new Bookshelf({
      settings,
      dataFolder: at("data"),
      onShelfChanged: () => {},
      onActivity,
      keepCover: async () => {},
      home: at("home"),
      volumes: at("Volumes"),
      ...fakeCalibre("exit 1", convert),
    })
    await shelf.getShelf()
    return shelf
  }

  it("can be stopped during a book", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {})
    writeFileSync(at("slow.mobi"), "")
    const shelf: Bookshelf = await openShelf(FAR_FROM_DONE, (activity) => {
      if (activity) setTimeout(() => shelf.stop("add"), 50)
    })

    expect(await shelf.add([at("slow.mobi")])).toMatchObject({
      added: 0,
      unreadable: [],
    })
  })

  it("is off as soon as calibre is gone", async () => {
    const shelf = await openShelf("exit 1")
    expect((await shelf.getShelf()).hasCalibre).toBe(true)
    rmSync(at("Applications"), { recursive: true })

    expect((await shelf.getShelf()).hasCalibre).toBe(false)
    writeFileSync(at("old.mobi"), "")
    expect(await shelf.add([at("old.mobi")])).toMatchObject({
      needCalibre: ["old.mobi"],
    })
  })
})

describe("The formats of one book", () => {
  it("are one book, by the best of them", async () => {
    mkdirSync(at("In"))
    for (const name of ["a.lit", "a.AZW3", "a.mobi", "b.mobi", "c.txt"])
      writeFileSync(at("In", name), "")
    await makeEpub({}, at("In", "b.epub"))
    const converted: string[] = []
    const library = new Library(at("Books"), {
      isInstalled: true,
      convert: async (source, target) => {
        converted.push(path.basename(source))
        await makeEpub({ files: { "OEBPS/one.xhtml": source } }, target)
      },
    })

    expect(await library.add([at("In")])).toMatchObject({
      added: 2,
      unsupported: [],
    })
    expect(converted).toEqual(["a.AZW3"])
  })
})

describe("A search", () => {
  const lookUp = (script: string, signal?: AbortSignal) =>
    new Calibre({ configFolder: at("calibre"), ...fakeCalibre(script) }).lookUp(
      QUERY,
      signal,
    )

  it("gives each match, and the address of its cover", async () => {
    const matches = await lookUp(
      `printf '%s\\n' "$@" | tail -n 1 > "${at("asked")}"
      echo "$CALIBRE_CONFIG_DIRECTORY" > "${at("folder")}"
      ${found(
        "<dc:title>Emma</dc:title><dc:language>eng</dc:language><dc:date>2003-05-06T05:19:58+00:00</dc:date>",
        "<dc:title>Emma (Annotated)</dc:title>",
      )}`,
    )

    expect(matches).toMatchObject([
      {
        id: "0",
        details: { title: "Emma", language: "en", year: "2003" },
        cover: { preview: COVER, address: `${COVER}&zoom=0` },
      },
      { id: "1", details: { title: "Emma (Annotated)" }, cover: null },
    ])
    // Nothing else may leave the Mac.
    expect(JSON.parse(readFileSync(at("asked"), "utf8"))).toEqual({
      title: "Emma",
      authors: ["Jane Austen", "Ann Other"],
      identifiers: { isbn: "9780000000002" },
      allowed_plugins: ["Google"],
    })
    // The settings of the user's own calibre are left alone.
    expect(readFileSync(at("folder"), "utf8").trim()).toBe(at("calibre"))
    expect(existsSync(at("calibre/plugins"))).toBe(true)
  })

  it.skipIf(!hasCalibre)(
    "runs in the calibre on this Mac",
    async () => {
      // Nothing answers at this address, so the search ends at once and asks no website.
      for (const name of ["http_proxy", "https_proxy"])
        vi.stubEnv(name, "http://127.0.0.1:9")
      vi.spyOn(console, "error").mockImplementationOnce(() => {})
      const calibre = new Calibre({
        configFolder: at("calibre"),
        applications: APPLICATIONS,
      })
      await expect(calibre.lookUp(QUERY)).rejects.toThrow(/does not answer/)
      vi.unstubAllEnvs()
    },
    30_000,
  )

  it("gives nothing when there is no such book", async () => {
    expect(await lookUp(NOTHING_FOUND)).toEqual([])
  })

  it("gives no author when calibre found none", async () => {
    const [result] = await lookUp(
      found("<dc:title>Emma</dc:title><dc:creator>Unknown</dc:creator>"),
    )
    expect(result?.details.authors).toEqual([])
  })

  it.each([
    "URLError: <urlopen error>",
    "HTTP Error 429: Too Many Requests",
    "The read operation timed out",
  ])(
    "does not take a site without an answer for no result: %s",
    async (log) => {
      vi.spyOn(console, "error").mockImplementationOnce(() => {})
      await expect(
        lookUp(`echo "${log}" >&2\n${NOTHING_FOUND}`),
      ).rejects.toThrow(/does not answer/)
    },
  )

  it("does not blame the internet when calibre fails", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {})
    await expect(lookUp("exit 1")).rejects.toThrow(/^calibre could not/)
  })

  it("can be stopped", async () => {
    const stopping = new AbortController()
    const search = lookUp("sleep 20", stopping.signal)
    setTimeout(() => stopping.abort(), 50)
    await expect(search).rejects.toMatchObject({ name: "AbortError" })
  })

  it("fails without calibre", async () => {
    const calibre = new Calibre({ configFolder: at("c"), applications: [] })
    expect(calibre.isInstalled).toBe(false)
    await expect(calibre.lookUp(QUERY)).rejects.toThrow(/not on this Mac/)
  })
})

describe("The two ways to look up a book", () => {
  const openWith = async (identifier: string) => {
    await makeEpub(
      {
        metadata: `<dc:title>A</dc:title>${identifier}`,
        files: { "OEBPS/one.xhtml": "A" },
      },
      at("Books/A.epub"),
    )
    const settings = new SettingsStore(at("data"))
    settings.set({ libraryFolder: at("Books") })
    const shelf = new Bookshelf({
      settings,
      dataFolder: at("data"),
      onShelfChanged: () => {},
      onActivity: () => {},
      keepCover: async () => {},
      home: at("home"),
      volumes: at("Volumes"),
      ...fakeCalibre(
        `printf '%s\\n' "$@" | tail -n 1 > "${at("asked")}"\n${found("<dc:title>A</dc:title>")}`,
      ),
    })
    const { books } = await shelf.getShelf()
    return { shelf, id: books[0]?.id ?? 0 }
  }

  it("send the ISBN only to search by it", async () => {
    const { shelf, id } = await openWith(
      "<dc:identifier>urn:isbn:9780143107712</dc:identifier>",
    )
    await shelf.lookUp(id, "isbn")
    expect(JSON.parse(readFileSync(at("asked"), "utf8"))).toMatchObject({
      identifiers: { isbn: "9780143107712" },
    })
    await shelf.lookUp(id, "title")
    expect(JSON.parse(readFileSync(at("asked"), "utf8"))).toMatchObject({
      identifiers: {},
    })
  })

  it("search by no ISBN when there is none", async () => {
    const { shelf, id } = await openWith("")
    expect(await shelf.lookUp(id, "isbn")).toEqual([])
    expect(existsSync(at("asked"))).toBe(false)
  })
})

const details = (parts: Partial<EditableDetails>): EditableDetails => ({
  title: "Emma",
  authors: ["Jane Austen"],
  series: null,
  description: null,
  publisher: null,
  year: null,
  language: null,
  tags: [],
  ...parts,
})

describe("What is filled in without a look", () => {
  const fill = (
    own: Partial<EditableDetails>,
    other: Partial<EditableDetails> = {},
  ) =>
    missingDetails(
      { ...details(own), isbn: null },
      {
        id: "1",
        details: details({
          description: "New",
          tags: ["New"],
          publisher: "New",
          year: "2000",
          ...other,
        }),
        cover: null,
      },
    )

  it("is only the description and the tags", () => {
    expect(fill({})).toEqual({ description: "New", tags: ["New"] })
  })

  it("is never a detail that the book has", () => {
    expect(fill({ description: "Old" })).toEqual({ tags: ["New"] })
    expect(fill({ description: "Old", tags: ["Old"] })).toBeNull()
  })

  it.each<[Partial<EditableDetails>, Partial<EditableDetails>]>([
    [{ title: "Emma: A Novel" }, { title: "EMMA (Penguin Classics)" }],
    [{ authors: ["J. Austen"] }, { authors: ["Jane Austen", "Ann Other"] }],
    [{ authors: ["Gabriel García"] }, { authors: ["Gabriel Garcia"] }],
  ])("is for the same book: %o and %o", (own, other) => {
    expect(fill(own, other)).not.toBeNull()
  })

  it.each<[Partial<EditableDetails>, Partial<EditableDetails>]>([
    [{}, { title: "Emma and the Vampires" }],
    [{}, { authors: ["Alexander McCall Smith"] }],
    [{ title: "Emma: Volume One" }, { title: "Emma: Volume Two" }],
    [{}, { authors: [] }],
    [{ authors: [] }, { authors: [] }],
    [{ title: null }, { title: null }],
    [{ title: "(untitled)" }, { title: ": a novel" }],
  ])("is not for another book: %o and %o", (own, other) => {
    expect(fill(own, other)).toBeNull()
  })
})

describe("Filling in several books", () => {
  const open = async (
    script: string,
    onActivity: (activity: Activity | null) => void = () => {},
  ): Promise<{ shelf: Bookshelf; ids: number[] }> => {
    for (const title of ["A", "B", "C"])
      await makeEpub(
        {
          metadata: `<dc:title>${title}</dc:title><dc:creator>Ann Other</dc:creator>`,
          files: { "OEBPS/one.xhtml": title },
        },
        at("Books", `${title}.epub`),
      )
    const settings = new SettingsStore(at("data"))
    settings.set({ libraryFolder: at("Books") })
    const shelf = new Bookshelf({
      settings,
      dataFolder: at("data"),
      onShelfChanged: () => {},
      onActivity,
      keepCover: async () => {},
      home: at("home"),
      volumes: at("Volumes"),
      ...fakeCalibre(script),
    })
    const { books } = await shelf.getShelf()
    return { shelf, ids: books.map(({ id }) => id) }
  }
  const FOUND_B = found(
    "<dc:title>B</dc:title><dc:creator>Ann Other</dc:creator><dc:description>Good</dc:description>",
  )
  const descriptions = async (shelf: Bookshelf) =>
    Object.fromEntries(
      (await shelf.getShelf()).books.map(
        ({ name, details: { description } }) => [name, description],
      ),
    )

  it("saves what it is sure of, and names the others", async () => {
    const { shelf, ids } = await open(FOUND_B)

    expect(await shelf.fillIn(ids)).toEqual({
      filledIn: 1,
      notFound: ["A", "C"],
      failed: [],
      isCutOff: false,
    })
    expect(await descriptions(shelf)).toEqual({ A: null, B: "Good", C: null })
  })

  it("goes on after a book for which calibre fails", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {})
    const { shelf, ids } = await open(
      `case "$*" in *'"title":"A"'*) exit 1;; esac\n${FOUND_B}`,
    )

    expect(await shelf.fillIn(ids)).toEqual({
      filledIn: 1,
      notFound: ["C"],
      failed: ["A"],
      isCutOff: false,
    })
  })

  it("does not overwrite what the user typed during the search", async () => {
    const { shelf, ids } = await open(FOUND_B, (activity) => {
      if (activity?.done === 1)
        void shelf.update(ids[1] ?? 0, {
          details: { description: "Mine", tags: ["Mine"] },
          cover: null,
        })
    })
    await shelf.fillIn(ids)

    expect(await descriptions(shelf)).toMatchObject({ B: "Mine" })
  })

  it("can be stopped, and shows what goes on beside it", async () => {
    const shown: (string | undefined)[] = []
    const { shelf, ids } = await open("sleep 20", (activity) => {
      shown.push(activity?.task)
      if (activity?.task === "fillIn" && shown.length === 1)
        void shelf.add([at("Books", "A.epub")]).then(() => shelf.stop("fillIn"))
    })

    expect(await shelf.fillIn(ids)).toMatchObject({ filledIn: 0, notFound: [] })
    expect(shown).toEqual(["fillIn", "add", "fillIn", undefined])
  })

  it("saves nothing after a Stop, also when the save was waiting", async () => {
    const { shelf, ids } = await open(`${FOUND_B}\ntouch "${at("searched")}"`)
    let endJob = (): void => {}
    void runJob(
      () =>
        new Promise<void>((resolve) => {
          endJob = resolve
        }),
    )
    const filling = shelf.fillIn(ids.slice(1, 2))
    await expect.poll(() => existsSync(at("searched"))).toBe(true)
    // The search has to end as well, or the Stop would end that.
    await new Promise((resolve) => setTimeout(resolve, 200))
    shelf.stop("fillIn")
    endJob()

    expect(await filling).toMatchObject({ filledIn: 0, failed: [] })
    expect(await descriptions(shelf)).toMatchObject({ B: null })
  })

  it("keeps what it did when the internet goes away", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {})
    const { shelf, ids } = await open(
      `case "$*" in *'"title":"C"'*)\n${NO_INTERNET};; esac\n${FOUND_B}`,
    )
    expect(await shelf.fillIn(ids)).toEqual({
      filledIn: 1,
      notFound: ["A"],
      failed: [],
      isCutOff: true,
    })
  })

  it("passes over what is complete, and what cannot be edited", async () => {
    const { shelf } = await open(`echo "$*" >> "${at("searches")}"\n${FOUND_B}`)
    await makeEpub(
      {
        metadata:
          "<dc:title>Full</dc:title><dc:description>Good</dc:description><dc:subject>Sand</dc:subject>",
        files: { "OEBPS/one.xhtml": "Full" },
      },
      at("Books/Full.epub"),
    )
    await makeEpub(
      {
        metadata: '<dc:title>Locked</dc:title><meta name="x"" content="y"/>',
        files: { "OEBPS/one.xhtml": "Locked" },
      },
      at("Books/Locked.epub"),
    )
    await shelf.scan()
    const { books } = await shelf.getShelf()
    expect(books.filter(({ lock }) => lock)).toHaveLength(1)
    await shelf.fillIn(books.map(({ id }) => id))

    expect(
      readFileSync(at("searches"), "utf8").match(/"title":"\w+"/g),
    ).toEqual(['"title":"A"', '"title":"B"', '"title":"C"'])
  })
})
