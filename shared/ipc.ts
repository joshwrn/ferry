import type { Theme } from "./domain.ts"

/** Everything the page can reach outside itself, as `window.api`. */
export type Api = {
  getTheme: () => Promise<Theme>
  setTheme: (theme: Theme) => Promise<void>
  getTransparency: () => Promise<boolean>
  setTransparency: (isTransparent: boolean) => Promise<void>
}

/** One channel for each call. The preload exposes them one by one, so the page cannot name a channel
 * that is not here. */
export const CHANNELS = {
  getTheme: "theme:get",
  setTheme: "theme:set",
  getTransparency: "transparency:get",
  setTransparency: "transparency:set",
} as const satisfies Record<keyof Api, string>

declare global {
  interface Window {
    api: Api
  }
}
