import { contextBridge } from "electron"

import type { Api } from "./api.d.ts"

const { electron, chrome, node } = process.versions

const api: Api = {
  versions: { electron, chrome, node },
}

contextBridge.exposeInMainWorld("api", api)
