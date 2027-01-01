import {
  BrowserWindow,
  dialog,
  ipcMain,
  nativeTheme,
  shell,
  type OpenDialogOptions,
} from "electron"
import { z } from "zod"

import { THEMES } from "../shared/domain.ts"
import { CHANNELS, type Events, type Requests } from "../shared/ipc.ts"
import type { Bookshelf } from "./bookshelf.ts"
import type { SettingsStore } from "./settings.ts"

type Answer<TName extends keyof Requests> = Awaited<ReturnType<Requests[TName]>>

/** Answers one request of the page. The page is not trusted to send the right type, so each handler
 * parses what it gets. */
const handle = <TName extends keyof Requests>(
  name: TName,
  answer: (value: unknown) => Answer<TName> | Promise<Answer<TName>>,
): void => {
  ipcMain.handle(CHANNELS[name], (_event, value: unknown) => answer(value))
}

/** Tells the page something. Without a window there is nobody to tell, and the next one asks. */
export const tellPage = (name: keyof Events, value?: unknown): void => {
  for (const window of BrowserWindow.getAllWindows())
    window.webContents.send(CHANNELS[name], value)
}

const pickPaths = async (options: OpenDialogOptions): Promise<string[]> => {
  const [window] = BrowserWindow.getAllWindows()
  if (!window) return []
  const { filePaths } = await dialog.showOpenDialog(window, options)
  return filePaths
}

const Id = z.number().int()

export const registerIpc = (
  settings: SettingsStore,
  bookshelf: Bookshelf,
): void => {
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

  handle("getShelf", () => bookshelf.getShelf())
  handle("getSetup", () => bookshelf.getSetup())
  handle("chooseLibraryFolder", async () => {
    const [folder] = await pickPaths({
      message: "Choose the folder for your books.",
      buttonLabel: "Choose",
      properties: ["openDirectory", "createDirectory"],
    })
    return folder ? bookshelf.offerLibraryFolder(folder) : null
  })
  handle("acceptLibraryFolder", () => bookshelf.acceptLibraryFolder())
  handle("addFromCalibre", () => bookshelf.addFromCalibre())
  handle("chooseBooks", async () => {
    const sources = await pickPaths({
      message: "Choose books, or a folder of them.",
      buttonLabel: "Add",
      properties: ["openFile", "openDirectory", "multiSelections"],
      filters: [{ name: "EPUB", extensions: ["epub"] }],
    })
    return sources.length > 0 ? bookshelf.add(sources) : null
  })
  handle("addDropped", (value) =>
    bookshelf.add(z.array(z.string()).parse(value)),
  )
  handle("trashBooks", (value) =>
    bookshelf.trash(z.array(Id).parse(value), (file) => shell.trashItem(file)),
  )
  handle("showInFinder", (value) => {
    const file = bookshelf.findFile(Id.parse(value))
    if (file) shell.showItemInFolder(file.path)
  })
}
