import { mkdirSync, symlinkSync, writeFileSync } from "node:fs"
import path from "node:path"

import { beforeEach, describe, expect, it } from "vitest"

import type { Side } from "../../shared/domain.ts"
import {
  checkFolder,
  displayPath,
  findCalibreLibrary,
  type Surroundings,
} from "../folders.ts"
import { temporaryFolder } from "./make-epub.ts"

let home: string
const at = (...names: string[]): string => path.join(home, ...names)

const check = (
  side: Side,
  folder: string,
  more: Partial<Surroundings> = {},
): string | null =>
  checkFolder(side, folder, {
    home,
    calibreLibrary: at("Calibre Library"),
    otherFolder: null,
    ...more,
  })

beforeEach(() => {
  home = temporaryFolder()
  mkdirSync(at("Calibre Library", "Author"), { recursive: true })
})

describe.each(["library", "kindle"] as const)("The %s folder", (side) => {
  it("can be a folder that is there, or is not there yet", () => {
    mkdirSync(at("Books"))

    expect(check(side, at("Books"))).toBeNull()
    expect(check(side, at("New", "Books"))).toBeNull()
  })

  it("cannot be calibre's library, above it or inside it", () => {
    expect(check(side, at("Calibre Library"))).toMatch(/calibre/)
    expect(check(side, at("calibre library", "Author"))).toMatch(/calibre/)
    expect(check(side, home)).not.toBeNull()
  })

  it("cannot be inside any folder with a calibre database", () => {
    mkdirSync(at("Old", "Author"), { recursive: true })
    writeFileSync(at("Old", "metadata.db"), "")
    symlinkSync(at("Old"), at("Link"))

    expect(check(side, at("Old"))).toMatch(/calibre/)
    expect(check(side, at("Old", "Author"))).toMatch(/calibre/)
    expect(check(side, at("Link", "New"))).toMatch(/calibre/)
  })

  it("can hold a folder with the name of that database", () => {
    mkdirSync(at("Books", "metadata.db"), { recursive: true })

    expect(check(side, at("Books"))).toBeNull()
  })

  it("cannot be inside the other folder, or around it", () => {
    const otherFolder = at("Books", "Inner")

    expect(check(side, at("Books"), { otherFolder })).toMatch(/each other/)
    expect(check(side, otherFolder, { otherFolder })).toMatch(/each other/)
    expect(check(side, at("Books", "Inner", "a"), { otherFolder })).toMatch(
      /each other/,
    )
    expect(check(side, at("Books", "Inner 2"), { otherFolder })).toBeNull()
  })
})

it("does not let the Library be the home folder, above it, or a whole disk", () => {
  const alone = { calibreLibrary: null }

  expect(check("library", home, alone)).not.toBeNull()
  expect(check("library", path.dirname(home), alone)).not.toBeNull()
  expect(check("library", "/", alone)).not.toBeNull()
  expect(check("library", "/Volumes/Backup", alone)).not.toBeNull()
  expect(check("kindle", "/Volumes/Kindle", alone)).toBeNull()
  expect(check("kindle", "/Volumes", alone)).not.toBeNull()
  expect(check("kindle", "/", alone)).not.toBeNull()
})

it("writes the home folder as ~", () => {
  expect(displayPath("/Users/me/Books", "/Users/me")).toBe("~/Books")
  expect(displayPath("/Users/me", "/Users/me")).toBe("~")
  expect(displayPath("/Users/meg/Books", "/Users/me")).toBe("/Users/meg/Books")
})

it("finds the library of calibre in its settings", () => {
  const settings = at("Library", "Preferences", "calibre")
  expect(findCalibreLibrary(home)).toBeNull()

  mkdirSync(settings, { recursive: true })
  const save = (text: string): void =>
    writeFileSync(path.join(settings, "global.py.json"), text)
  save("{")
  expect(findCalibreLibrary(home)).toBeNull()
  save(JSON.stringify({ library_path: at("Gone") }))
  expect(findCalibreLibrary(home)).toBeNull()
  save(JSON.stringify({ library_path: at("Calibre Library") }))
  expect(findCalibreLibrary(home)).toBe(at("Calibre Library"))
})
