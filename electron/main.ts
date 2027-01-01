import path from "node:path"

import { app, BrowserWindow } from "electron"

const createWindow = (): void => {
  const window = new BrowserWindow({
    width: 1100,
    height: 750,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: true,
    },
  })

  window.once("ready-to-show", () => window.show())

  // The app is offline, so nothing it shows may open another window.
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }))

  // vite-plugin-electron sets this in development, for hot reload. A build loads from disk.
  const devServerUrl = process.env.VITE_DEV_SERVER_URL
  if (!app.isPackaged && devServerUrl) {
    window.loadURL(devServerUrl)
  } else {
    window.loadFile(path.join(__dirname, "../dist/index.html"))
  }
}

app.whenReady().then(() => {
  createWindow()

  // On macOS a click on the Dock icon reopens the window.
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit()
})
