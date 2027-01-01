import { contextBridge, ipcRenderer } from "electron"

import { CHANNELS, type Api } from "../shared/ipc.ts"

const api: Api = {
  getTheme: () => ipcRenderer.invoke(CHANNELS.getTheme),
  setTheme: (theme) => ipcRenderer.invoke(CHANNELS.setTheme, theme),
  getTransparency: () => ipcRenderer.invoke(CHANNELS.getTransparency),
  setTransparency: (isTransparent) =>
    ipcRenderer.invoke(CHANNELS.setTransparency, isTransparent),
}

contextBridge.exposeInMainWorld("api", api)
