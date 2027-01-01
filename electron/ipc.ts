import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  nativeTheme,
  net,
  shell,
  type OpenDialogOptions,
} from "electron"
import { z } from "zod"

import {
  COVER_SITES,
  LOOK_UP_WAYS,
  SIDES,
  TASKS,
  THEMES,
  type EditableDetails,
  type Side,
} from "../shared/domain.ts"
import { CHANNELS, type Events, type Requests } from "../shared/ipc.ts"
import { BOOK_FORMATS, nameOf } from "./book-files.ts"
import type { Bookshelf } from "./bookshelf.ts"
import { ejectVolume } from "./eject.ts"
import { findCovers } from "./find-covers.ts"
import { goodreadsSearchFor } from "./goodreads.ts"
import { VOLUMES } from "./kindle.ts"
import { downloadPicture } from "./picture.ts"
import type { SettingsStore } from "./settings.ts"
import { checkForUpdates } from "./update-dialog.ts"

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
const Ids = z.array(Id)

const LookUp = z.object({ id: Id, way: z.enum(LOOK_UP_WAYS) })
const FindCovers = z.object({ id: Id, site: z.enum(COVER_SITES) })

const NullableText = z.string().nullable()

const EDITABLE_DETAILS = {
  title: NullableText,
  authors: z.array(z.string()),
  series: z.object({ name: z.string(), number: z.number() }).nullable(),
  description: NullableText,
  publisher: NullableText,
  year: NullableText,
  language: NullableText,
  tags: z.array(z.string()),
} satisfies Record<keyof EditableDetails, z.ZodType>

const UpdateBook = z.object({
  id: Id,
  edit: z.object({
    details: z.object(EDITABLE_DETAILS).partial(),
    cover: z.instanceof(Uint8Array).nullable(),
  }),
})

const FOLDER_DIALOGS: Record<Side, OpenDialogOptions> = {
  library: {
    message: "Choose the folder for your books.",
    buttonLabel: "Choose",
    properties: ["openDirectory", "createDirectory"],
  },
  kindle: {
    message: "Choose the folder on your Kindle that holds its books.",
    buttonLabel: "Choose",
    defaultPath: VOLUMES,
    properties: ["openDirectory"],
  },
}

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
  handle("getVersion", () => app.getVersion())
  handle("checkForUpdates", checkForUpdates)

  handle("getShelf", () => bookshelf.getShelf())
  handle("getSetup", () => bookshelf.getSetup())
  handle("chooseFolder", async (value) => {
    const side = z.enum(SIDES).parse(value)
    const [folder] = await pickPaths(FOLDER_DIALOGS[side])
    return folder ? bookshelf.offerFolder(side, folder) : null
  })
  handle("acceptFolder", (value) =>
    bookshelf.acceptFolder(z.enum(SIDES).parse(value)),
  )
  handle("acceptFoundKindle", () => bookshelf.acceptFoundKindle())
  handle("addFromCalibre", () => bookshelf.addFromCalibre())
  handle("chooseBooks", async () => {
    const sources = await pickPaths({
      message: "Choose books, or a folder of them.",
      buttonLabel: "Add",
      properties: ["openFile", "openDirectory", "multiSelections"],
      filters: [{ name: "Books", extensions: BOOK_FORMATS }],
    })
    return sources.length > 0 ? bookshelf.add(sources) : null
  })
  handle("addDropped", (value) =>
    bookshelf.add(z.array(z.string()).parse(value)),
  )
  handle("updateBook", (value) => {
    const { id, edit } = UpdateBook.parse(value)
    return bookshelf.update(id, edit)
  })
  handle("downloadPicture", (value) =>
    downloadPicture(z.string().parse(value), net.fetch),
  )
  handle("lookUp", (value) => {
    const { id, way } = LookUp.parse(value)
    return bookshelf.lookUp(id, way)
  })
  handle("findCovers", (value) => {
    const { id, site } = FindCovers.parse(value)
    return findCovers(site, bookshelf.queryFor(id), net.fetch)
  })
  handle("fillIn", (value) => bookshelf.fillIn(Ids.parse(value)))
  handle("trashBooks", (value) =>
    bookshelf.trash(Ids.parse(value), (file) => shell.trashItem(file)),
  )
  handle("openBook", async (value) => {
    const file = bookshelf.findFile(Id.parse(value))
    if (!file) return
    const problem = await shell.openPath(file.path)
    if (problem) throw new Error("macOS could not open this book.")
  })
  handle("showInFinder", (value) => {
    const file = bookshelf.findFile(Id.parse(value))
    if (file) shell.showItemInFolder(file.path)
  })
  handle("findOnGoodreads", async (value) => {
    const file = bookshelf.findFile(Id.parse(value))
    if (!file) return
    await shell.openExternal(goodreadsSearchFor(nameOf(file))).catch(() => {
      throw new Error("macOS could not open your browser.")
    })
  })

  handle("sync", () => bookshelf.sync())
  handle("sendToKindle", (value) => bookshelf.sendToKindle(Ids.parse(value)))
  handle("replaceOnKindle", (value) =>
    bookshelf.replaceOnKindle(Id.parse(value)),
  )
  handle("addFromKindle", (value) => bookshelf.addFromKindle(Ids.parse(value)))
  handle("openKindle", async () => {
    const problem = await shell.openPath(bookshelf.kindlePath())
    if (problem) throw new Error("macOS could not open the Kindle.")
  })
  handle("ejectKindle", () => bookshelf.ejectKindle(ejectVolume))
  handle("stop", (value) => bookshelf.stop(z.enum(TASKS).parse(value)))
}
