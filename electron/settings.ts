import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs"
import path from "node:path"

import type { Rectangle } from "electron"
import { z } from "zod"

import { THEMES } from "../shared/domain.ts"

const WINDOW_STATE = z.object({
  /** The bounds of the window when it is neither maximized nor full screen. */
  bounds: z.object({
    x: z.number(),
    y: z.number(),
    width: z.number().positive(),
    height: z.number().positive(),
  }),
  isMaximized: z.boolean(),
  isFullScreen: z.boolean(),
})

export type WindowState = z.infer<typeof WINDOW_STATE>

/** `settings.json` can be edited by hand, so each field is checked and falls back alone. */
const SETTINGS = z.object({
  theme: z.enum(THEMES).catch("system"),
  isTransparent: z.boolean().catch(true),
  /** Null until the user chooses a folder. */
  libraryFolder: z.string().min(1).nullable().catch(null),
  kindleFolder: z.string().min(1).nullable().catch(null),
  windowState: WINDOW_STATE.nullable().catch(null),
})

export type Settings = z.infer<typeof SETTINGS>

/** Enough of the window on a display to find it and drag it back. */
const MIN_VISIBLE_PX = 100

const overlap = (
  start: number,
  length: number,
  areaStart: number,
  areaLength: number,
): number =>
  Math.min(start + length, areaStart + areaLength) - Math.max(start, areaStart)

/** A window restored to a display that was unplugged would open where the user cannot reach it. */
export const restorableWindowState = (
  saved: WindowState | null,
  workAreas: Rectangle[],
): WindowState | null => {
  if (!saved) return null
  const { x, y, width, height } = saved.bounds
  const isVisible = workAreas.some(
    (area) =>
      overlap(x, width, area.x, area.width) >= MIN_VISIBLE_PX &&
      overlap(y, height, area.y, area.height) >= MIN_VISIBLE_PX,
  )
  return isVisible ? saved : null
}

/** What the user chose, in `settings.json`. Everything else in `userData` can be rebuilt. */
export class SettingsStore {
  private readonly file: string
  private settings: Settings

  public constructor(directory: string) {
    this.file = path.join(directory, "settings.json")
    this.settings = this.read()
  }

  public get<TKey extends keyof Settings>(key: TKey): Settings[TKey] {
    return this.settings[key]
  }

  /** Throws when the file cannot be written, and then nothing has changed. */
  public set(changes: Partial<Settings>): void {
    const settings = { ...this.settings, ...changes }
    mkdirSync(path.dirname(this.file), { recursive: true })
    // A crash halfway through a write in place would leave half a file, and every choice would be lost.
    const draft = `${this.file}.part`
    writeFileSync(draft, `${JSON.stringify(settings, null, 2)}\n`)
    renameSync(draft, this.file)
    this.settings = settings
  }

  private read(): Settings {
    if (!existsSync(this.file)) return SETTINGS.parse({})
    try {
      return SETTINGS.parse(JSON.parse(readFileSync(this.file, "utf8")))
    } catch {
      // The next write would replace the file. A comma too many by hand must not cost the user the
      // rest of what is in it.
      copyFileSync(this.file, `${this.file}.broken`)
      return SETTINGS.parse({})
    }
  }
}
