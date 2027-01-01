import {
  chmodSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import { beforeEach, describe, expect, it } from "vitest"

import {
  restorableWindowState,
  SettingsStore,
  type WindowState,
} from "../settings.ts"

let directory: string

const save = (text: string): void =>
  writeFileSync(path.join(directory, "settings.json"), text)

beforeEach(() => {
  directory = mkdtempSync(path.join(tmpdir(), "better-calibre-settings-"))
})

describe("Settings", () => {
  it("starts transparent, in the theme of the system, with no folders", () => {
    const settings = new SettingsStore(directory)

    expect(settings.get("isTransparent")).toBe(true)
    expect(settings.get("theme")).toBe("system")
    expect(settings.get("libraryFolder")).toBeNull()
    expect(settings.get("kindleFolder")).toBeNull()
  })

  it("keeps what was chosen, and leaves no other file", () => {
    const settings = new SettingsStore(directory)
    settings.set({ isTransparent: false })
    settings.set({ theme: "dark" })
    const windowState = {
      bounds: { x: 10, y: 20, width: 900, height: 600 },
      isMaximized: true,
      isFullScreen: false,
    }
    settings.set({ windowState })

    const reopened = new SettingsStore(directory)
    expect(reopened.get("windowState")).toEqual(windowState)
    expect(reopened.get("isTransparent")).toBe(false)
    expect(reopened.get("theme")).toBe("dark")
    expect(readdirSync(directory)).toEqual(["settings.json"])
  })

  it.each(["", "{", "null", "[]", '"dark"'])(
    "falls back when the file holds %j",
    (text) => {
      save(text)

      expect(new SettingsStore(directory).get("isTransparent")).toBe(true)
    },
  )

  it("falls back for a broken field alone", () => {
    save(JSON.stringify({ theme: "solarized", libraryFolder: "/Books" }))

    const settings = new SettingsStore(directory)
    expect(settings.get("theme")).toBe("system")
    expect(settings.get("libraryFolder")).toBe("/Books")
  })
})

describe("A settings file that goes wrong", () => {
  it("is kept aside, so that a typo does not cost the rest", () => {
    const typo = '{ "libraryFolder": "/Books", }'
    save(typo)
    new SettingsStore(directory).set({ theme: "dark" })

    const aside = path.join(directory, "settings.json.broken")
    expect(readFileSync(aside, "utf8")).toBe(typo)
  })

  it("changes nothing when it cannot be written", () => {
    const settings = new SettingsStore(directory)
    chmodSync(directory, 0o500)

    expect(() => settings.set({ theme: "dark" })).toThrow()
    chmodSync(directory, 0o700)
    expect(settings.get("theme")).toBe("system")
  })
})

describe("The place of the window", () => {
  const display = { x: 0, y: 0, width: 1440, height: 900 }
  const at = (x: number, y: number): WindowState => ({
    bounds: { x, y, width: 1180, height: 780 },
    isMaximized: false,
    isFullScreen: false,
  })

  it("is restored when enough of the window is on a display", () => {
    expect(restorableWindowState(at(200, 50), [display])).toEqual(at(200, 50))
  })

  it("is dropped when its display is gone", () => {
    expect(restorableWindowState(at(2000, 50), [display])).toBeNull()
    expect(restorableWindowState(null, [display])).toBeNull()
  })
})
