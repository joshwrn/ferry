import { contextBridge, ipcRenderer, webUtils } from "electron"

import { CHANNELS, type Api, type Events } from "../shared/ipc.ts"

const listenTo =
  <TValue>(name: keyof Events) =>
  (listener: (value: TValue) => void): (() => void) => {
    const receive = (_event: unknown, value: TValue): void => listener(value)
    ipcRenderer.on(CHANNELS[name], receive)
    return () => ipcRenderer.off(CHANNELS[name], receive)
  }

const api: Api = {
  getTheme: () => ipcRenderer.invoke(CHANNELS.getTheme),
  setTheme: (theme) => ipcRenderer.invoke(CHANNELS.setTheme, theme),
  getTransparency: () => ipcRenderer.invoke(CHANNELS.getTransparency),
  setTransparency: (isTransparent) =>
    ipcRenderer.invoke(CHANNELS.setTransparency, isTransparent),

  getShelf: () => ipcRenderer.invoke(CHANNELS.getShelf),
  getSetup: () => ipcRenderer.invoke(CHANNELS.getSetup),
  chooseLibraryFolder: () => ipcRenderer.invoke(CHANNELS.chooseLibraryFolder),
  acceptLibraryFolder: () => ipcRenderer.invoke(CHANNELS.acceptLibraryFolder),
  addFromCalibre: () => ipcRenderer.invoke(CHANNELS.addFromCalibre),
  chooseBooks: () => ipcRenderer.invoke(CHANNELS.chooseBooks),
  // Only a file that the user dropped has a path. One that the page made has none. `Array.from`, because
  // the page could send a `map` of its own.
  addDropped: (files) =>
    ipcRenderer.invoke(
      CHANNELS.addDropped,
      Array.from(files, (file) => webUtils.getPathForFile(file)).filter(
        Boolean,
      ),
    ),
  trashBooks: (ids) => ipcRenderer.invoke(CHANNELS.trashBooks, ids),
  showInFinder: (id) => ipcRenderer.invoke(CHANNELS.showInFinder, id),

  onShelfChanged: listenTo("onShelfChanged"),
  onActivity: listenTo("onActivity"),
}

contextBridge.exposeInMainWorld("api", api)
