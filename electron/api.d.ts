/** Everything the page can reach outside itself, as `window.api`. */
export type Api = {
  versions: { electron: string; chrome: string; node: string }
}

declare global {
  interface Window {
    api: Api
  }
}
