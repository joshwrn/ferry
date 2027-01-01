import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs"
import path from "node:path"

import { beforeEach, describe, expect, it } from "vitest"

import {
  canonical,
  existingPath,
  freePath,
  placeNew,
  replaceFile,
  safeName,
  walk,
} from "../files.ts"
import { temporaryFolder } from "./make-epub.ts"

let folder: string
const at = (...names: string[]): string => path.join(folder, ...names)

beforeEach(() => {
  folder = temporaryFolder()
})

describe("Names", () => {
  it.each([
    ["Who? What: A/B\\C", "Who_ What_ A_B_C"],
    ["..hidden", "hidden"],
    ["Etc. ", "Etc"],
    ["Jr...", "Jr"],
    ["a\u0000b\nc", "a_b_c"],
    ["Garci\u0301a", "García"],
    ["", "Unknown"],
    [" . ", "Unknown"],
    [null, "Unknown"],
  ])("makes %j into %j", (text, name) => {
    expect(safeName(text)).toBe(name)
  })

  it("cuts a long name, and never through a character", () => {
    expect(safeName("x".repeat(200))).toHaveLength(80)

    const wide = safeName("𠮷".repeat(200))
    expect(Buffer.byteLength(`${wide} - ${wide} (2).epub`)).toBeLessThan(256)
    expect(wide).toMatch(/^𠮷+$/u)
  })

  it("gives a clash a number, in any case and any form of accent", async () => {
    writeFileSync(at("GARCI\u0301A.epub"), "")
    expect(await freePath(folder, "García", ".epub")).toBe(
      at("García (2).epub"),
    )

    writeFileSync(at("García (2).epub"), "")
    expect(await freePath(folder, "García", ".epub")).toBe(
      at("García (3).epub"),
    )
  })

  it("takes no name that only the disk knows to be the same", async () => {
    writeFileSync(at("Große Erwartungen.epub"), "")

    expect(await freePath(folder, "GROSSE ERWARTUNGEN", ".epub")).toBe(
      at("GROSSE ERWARTUNGEN (2).epub"),
    )
    expect(canonical("Peter Weiß")).toBe(canonical("PETER WEISS"))
  })

  it("uses a folder that is there in another case", async () => {
    mkdirSync(at("LE GUIN"))

    expect(await existingPath(folder, "Le Guin")).toBe(at("LE GUIN"))
    expect(await existingPath(folder, "Herbert")).toBe(at("Herbert"))
  })
})

describe("placeNew", () => {
  it("leaves the source and no other file", async () => {
    writeFileSync(at("source"), "book")
    mkdirSync(at("a", "b"), { recursive: true })
    await placeNew(at("source"), at("a", "b", "book.epub"))

    expect(readFileSync(at("a", "b", "book.epub"), "utf8")).toBe("book")
    expect(readdirSync(at("a", "b"))).toEqual(["book.epub"])
    expect(existsSync(at("source"))).toBe(true)
  })

  it("never overwrites", async () => {
    writeFileSync(at("source"), "new")
    writeFileSync(at("Book.epub"), "old")

    writeFileSync(at("Weiß.epub"), "old")

    await expect(placeNew(at("source"), at("book.epub"))).rejects.toThrow()
    await expect(placeNew(at("source"), at("WEISS.epub"))).rejects.toThrow()
    expect(readFileSync(at("Weiß.epub"), "utf8")).toBe("old")
    expect(readFileSync(at("Book.epub"), "utf8")).toBe("old")
    expect(readdirSync(folder).toSorted()).toEqual([
      "Book.epub",
      "Weiß.epub",
      "source",
    ])
  })

  it("leaves nothing behind when the source cannot be read", async () => {
    await expect(placeNew(at("gone"), at("book.epub"))).rejects.toThrow()
    expect(readdirSync(folder)).toEqual([])
  })
})

describe("replaceFile", () => {
  it("puts the whole new file in place of the old one", async () => {
    writeFileSync(at("source"), "new")
    writeFileSync(at("book.epub"), "an old and longer one")
    await replaceFile(at("source"), at("book.epub"), async () => {})

    expect(readFileSync(at("book.epub"), "utf8")).toBe("new")
    expect(readdirSync(folder).toSorted()).toEqual(["book.epub", "source"])
  })

  it("leaves the old file whole when the copy fails", async () => {
    writeFileSync(at("book.epub"), "old")

    await expect(
      replaceFile(at("gone"), at("book.epub"), async () => {}),
    ).rejects.toThrow()
    expect(readFileSync(at("book.epub"), "utf8")).toBe("old")
    expect(readdirSync(folder)).toEqual(["book.epub"])
  })
})

describe("walk", () => {
  it("finds files in order, without hidden ones, and lists old drafts", async () => {
    mkdirSync(at("b", ".hidden"), { recursive: true })
    for (const name of ["c.epub", "._c.epub", "b/a.epub", "b/.hidden/x.epub"])
      writeFileSync(at(name), "")
    writeFileSync(at("b", ".bc-1.part"), "")

    expect(await walk(folder)).toEqual({
      files: [at("b", "a.epub"), at("c.epub")],
      drafts: [at("b", ".bc-1.part")],
    })
  })

  it("passes over a folder that it cannot open, and not over the top one", async () => {
    mkdirSync(at("locked"))
    writeFileSync(at("a.epub"), "")
    chmodSync(at("locked"), 0o000)

    expect((await walk(folder)).files).toEqual([at("a.epub")])
    await expect(walk(at("locked"))).rejects.toThrow()
    chmodSync(at("locked"), 0o700)
  })
})
