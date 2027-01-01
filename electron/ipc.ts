import { ipcMain, nativeTheme } from "electron"
import { z } from "zod"

import { THEMES } from "../shared/domain.ts"
import { CHANNELS, type Api } from "../shared/ipc.ts"
import type { SettingsStore } from "./settings.ts"

/** Answers one call of the page. The page is not trusted to send the right type, so each handler
 * parses what it gets. */
const handle = <TName extends keyof Api>(
  name: TName,
  answer: (
    ...values: unknown[]
  ) => Awaited<ReturnType<Api[TName]>> | ReturnType<Api[TName]>,
): void => {
  ipcMain.handle(CHANNELS[name], (_event, ...values) => answer(...values))
}

export const registerIpc = (settings: SettingsStore): void => {
  handle("getTheme", () => settings.get("theme"))
  handle("setTheme", (value) => {
    const theme = z.enum(THEMES).parse(value)
    settings.set({ theme })
    // The vibrancy behind the page follows `nativeTheme`, and not the `dark` class.
    nativeTheme.themeSource = theme
  })
  handle("getTransparency", () => settings.get("isTransparent"))
  handle("setTransparency", (value) => {
    settings.set({ isTransparent: z.boolean().parse(value) })
  })
}
