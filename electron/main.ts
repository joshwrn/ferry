import path from "node:path"
import { pathToFileURL } from "node:url"

import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  nativeTheme,
  screen,
  type MenuItemConstructorOptions,
} from "electron"

import { TASKS } from "../shared/domain.ts"
import { Bookshelf } from "./bookshelf.ts"
import { declareCoverScheme, serveCovers } from "./cover-protocol.ts"
import { Covers } from "./covers.ts"
import { registerIpc, tellPage } from "./ipc.ts"
import { restorableWindowState, SettingsStore } from "./settings.ts"
import { checkForUpdates } from "./update-dialog.ts"

const PAGE = path.join(__dirname, "../dist/index.html")

/** vite-plugin-electron sets this in development, for hot reload. A build loads from disk. */
const devServerUrl = app.isPackaged
  ? undefined
  : process.env.VITE_DEV_SERVER_URL

const PAGE_URL = new URL(devServerUrl ?? pathToFileURL(PAGE).href)

/** Whether a URL is the page itself. A link, or a file dropped on the window, would otherwise replace
 * the page and get its `window.api`. */
const isOwnPage = (url: string): boolean => {
  const target = new URL(url)
  return (
    target.origin === PAGE_URL.origin && target.pathname === PAGE_URL.pathname
  )
}

const createWindow = (settings: SettingsStore): void => {
  const restored = restorableWindowState(
    settings.get("windowState"),
    screen.getAllDisplays().map((display) => display.workArea),
  )
  const window = new BrowserWindow({
    width: 1180,
    height: 780,
    ...restored?.bounds,
    // Only ever `true`: an explicit `false` disables the full-screen button on macOS.
    ...(restored?.isFullScreen && { fullscreen: true }),
    minWidth: 760,
    minHeight: 520,
    show: false,
    title: "Ferry",
    titleBarStyle: "hiddenInset",
    // The toolbar (`components/toolbar.tsx`) leaves room for the lights, and its buttons have their middle at 28px.
    trafficLightPosition: { x: 18, y: 21 },
    // The page is a tint over the vibrancy. Without a transparent background, Chromium would paint
    // its own opaque one over it.
    backgroundColor: "#00000000",
    vibrancy: "sidebar",
    visualEffectState: "active",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: true,
    },
  })

  // `maximize` also shows a hidden window, so it waits for the page too.
  window.once("ready-to-show", () => {
    if (restored?.isMaximized) window.maximize()
    window.show()
  })

  window.on("close", () => {
    try {
      settings.set({
        windowState: {
          bounds: window.getNormalBounds(),
          isMaximized: window.isMaximized(),
          isFullScreen: window.isFullScreen(),
        },
      })
    } catch (error) {
      // A full disk costs the place of the window, and Electron would show the error in a dialog.
      console.error(error)
    }
  })

  // Nothing the app shows may open another window or leave the page.
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }))
  window.webContents.on("will-navigate", (event) => {
    if (!isOwnPage(event.url)) event.preventDefault()
  })

  // The page holds back the close while an edit is not saved (`src/lib/editor.ts`).
  window.webContents.on("will-prevent-unload", (event) => {
    const choice = dialog.showMessageBoxSync(window, {
      type: "warning",
      message: "Close without saving your changes?",
      detail: "What you changed will be lost.",
      buttons: ["Keep Editing", "Discard Changes"],
      defaultId: 0,
      cancelId: 0,
    })
    if (choice === 1) event.preventDefault()
  })

  void window.loadURL(PAGE_URL.href)
}

const showWindow = (settings: SettingsStore): void => {
  const [window] = BrowserWindow.getAllWindows()
  if (!window) {
    createWindow(settings)
    return
  }
  if (window.isMinimized()) window.restore()
  window.focus()
}

const checkForUpdatesItem: MenuItemConstructorOptions = {
  label: "Check for Updates…",
  // Disabled until the answer is read, so that a second click does not ask twice.
  click: (item) => {
    item.enabled = false
    void checkForUpdates().finally(() => {
      item.enabled = true
    })
  },
}

/** Electron's default menu, without its Help links to the web, and with a check for updates. */
const buildMenu = (): Menu =>
  Menu.buildFromTemplate([
    {
      role: "appMenu",
      submenu: [
        { role: "about" },
        checkForUpdatesItem,
        { type: "separator" },
        { role: "services" },
        { type: "separator" },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    { role: "fileMenu" },
    { role: "editMenu" },
    { role: "viewMenu" },
    { role: "windowMenu" },
  ])

const start = async (): Promise<void> => {
  await app.whenReady()

  const settings = new SettingsStore(app.getPath("userData"))
  nativeTheme.themeSource = settings.get("theme")
  Menu.setApplicationMenu(buildMenu())
  const dataFolder = app.getPath("userData")
  const covers = new Covers(path.join(dataFolder, "covers"), (key) =>
    bookshelf.findCoverFile(key),
  )
  const bookshelf: Bookshelf = new Bookshelf({
    settings,
    dataFolder,
    onShelfChanged: () => tellPage("onShelfChanged"),
    onActivity: (activity) => tellPage("onActivity", activity),
    keepCover: (key) => covers.thumbnail(key),
  })
  serveCovers(covers)
  registerIpc(settings, bookshelf)
  createWindow(settings)

  // No watcher looks at the Kindle folder, and the user can have changed it in Finder.
  app.on("browser-window-focus", () => void bookshelf.scan())

  // A command of calibre would go on without the app.
  app.on("will-quit", () => {
    for (const task of TASKS) bookshelf.stop(task)
  })

  app.on("second-instance", () => showWindow(settings))
  // On macOS a click on the Dock icon reopens the window.
  app.on("activate", () => showWindow(settings))
}

// Without a listener, Electron quits. A Mac app stays open without its window.
app.on("window-all-closed", () => {})

declareCoverScheme()

// Two instances would write the same settings and the same books.
if (app.requestSingleInstanceLock()) void start()
else app.quit()
