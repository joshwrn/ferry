import {
  app,
  BrowserWindow,
  dialog,
  net,
  shell,
  type MessageBoxOptions,
} from "electron"

import { findUpdate } from "./updates.ts"

/** Shows a message on the window, or by itself when the window is closed. */
const show = async (options: MessageBoxOptions): Promise<number> => {
  const [window] = BrowserWindow.getAllWindows()
  const { response } = window
    ? await dialog.showMessageBox(window, options)
    : await dialog.showMessageBox(options)
  return response
}

const check = async (): Promise<void> => {
  const current = app.getVersion()
  const update = await findUpdate(current, net.fetch).catch(
    (error: unknown) => {
      console.error(error)
      return "failed" as const
    },
  )
  if (update === "failed") {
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

let running: Promise<void> | null = null

/** Looks for a newer Ferry, and says what it found. It installs nothing, because macOS lets only an app with a
 * certificate from Apple replace itself. The menu and Settings can both ask, and the second gets the check
 * that already runs. */
export const checkForUpdates = (): Promise<void> => {
  running ??= check().finally(() => {
    running = null
  })
  return running
}
