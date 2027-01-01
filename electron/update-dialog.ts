import {
  app,
  BrowserWindow,
  dialog,
  net,
  shell,
  type MessageBoxOptions,
} from "electron"

import { findUpdate, type Update } from "./updates.ts"

/** Shows a message, and gives the number of the button. Says nothing when the user has closed the window: on
 * macOS a dialog without a window stops all of main until it is answered, also a Sync that runs. */
const show = async (options: MessageBoxOptions): Promise<number | null> => {
  const [window] = BrowserWindow.getAllWindows()
  if (!window) return null
  const { response } = await dialog.showMessageBox(window, options)
  return response
}

const check = async (): Promise<void> => {
  const current = app.getVersion()
  let update: Update | null
  try {
    update = await findUpdate(current, net.fetch)
  } catch (error) {
    console.error(error)
    await show({
      type: "warning",
      message: "Ferry could not check for updates",
      detail: "Check your internet connection, or try again later.",
    })
    return
  }
  if (!update) {
    await show({
      message: "Ferry is up to date",
      detail: `Ferry ${current} is the latest version.`,
    })
    return
  }
  const choice = await show({
    message: `Ferry ${update.version} is available`,
    detail: [`You have ${current}.`, update.notes].filter(Boolean).join("\n\n"),
    buttons: ["Download", "Not Now"],
    defaultId: 0,
    cancelId: 1,
  })
  if (choice !== 0) return
  await shell.openExternal(update.page).catch(() =>
    show({
      type: "warning",
      message: "macOS could not open your browser",
      detail: update.page,
    }),
  )
}

/** The menu and Settings can both ask. Two checks at once would show two dialogs. */
let running: Promise<void> | null = null

/** Looks for a newer Ferry, and says what it found. It installs nothing, because macOS lets only an app with a
 * certificate from Apple replace itself. */
export const checkForUpdates = (): Promise<void> => {
  running ??= check().finally(() => {
    running = null
  })
  return running
}
