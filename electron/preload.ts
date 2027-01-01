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
  getVersion: () => ipcRenderer.invoke(CHANNELS.getVersion),
  checkForUpdates: () => ipcRenderer.invoke(CHANNELS.checkForUpdates),

  getShelf: () => ipcRenderer.invoke(CHANNELS.getShelf),
  getSetup: () => ipcRenderer.invoke(CHANNELS.getSetup),
  chooseFolder: (side) => ipcRenderer.invoke(CHANNELS.chooseFolder, side),
  acceptFolder: (side) => ipcRenderer.invoke(CHANNELS.acceptFolder, side),
  acceptFoundKindle: () => ipcRenderer.invoke(CHANNELS.acceptFoundKindle),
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
  updateBook: (id, edit) =>
    ipcRenderer.invoke(CHANNELS.updateBook, { id, edit }),
  downloadPicture: (address) =>
    ipcRenderer.invoke(CHANNELS.downloadPicture, address),
  lookUp: (id, way) => ipcRenderer.invoke(CHANNELS.lookUp, { id, way }),
  findCovers: (id, site) =>
    ipcRenderer.invoke(CHANNELS.findCovers, { id, site }),
  fillIn: (ids) => ipcRenderer.invoke(CHANNELS.fillIn, ids),
  trashBooks: (ids) => ipcRenderer.invoke(CHANNELS.trashBooks, ids),
  openBook: (id) => ipcRenderer.invoke(CHANNELS.openBook, id),
  showInFinder: (id) => ipcRenderer.invoke(CHANNELS.showInFinder, id),
  findOnGoodreads: (id) => ipcRenderer.invoke(CHANNELS.findOnGoodreads, id),

  sync: () => ipcRenderer.invoke(CHANNELS.sync),
  sendToKindle: (ids) => ipcRenderer.invoke(CHANNELS.sendToKindle, ids),
  replaceOnKindle: (id) => ipcRenderer.invoke(CHANNELS.replaceOnKindle, id),
  addFromKindle: (ids) => ipcRenderer.invoke(CHANNELS.addFromKindle, ids),
  openKindle: () => ipcRenderer.invoke(CHANNELS.openKindle),
  ejectKindle: () => ipcRenderer.invoke(CHANNELS.ejectKindle),
  stop: (task) => ipcRenderer.invoke(CHANNELS.stop, task),

  onShelfChanged: listenTo("onShelfChanged"),
  onActivity: listenTo("onActivity"),
}

contextBridge.exposeInMainWorld("api", api)
