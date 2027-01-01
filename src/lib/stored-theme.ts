import { THEMES, type ResolvedTheme, type Theme } from "@shared/domain"

/** Copies of two settings in `localStorage`, which can be read before the first paint.
 * `settings.json` is the truth, but its answer comes over IPC, and the window would show the wrong
 * colours until then. */
const THEME_KEY = "theme"
const TRANSPARENCY_KEY = "transparent"

const resolveTheme = (theme: Theme): ResolvedTheme => {
  if (theme !== "system") return theme
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light"
}

export const applyTheme = (theme: Theme): void => {
  document.documentElement.classList.toggle(
    "dark",
    resolveTheme(theme) === "dark",
  )
}

export const applyTransparency = (isTransparent: boolean): void => {
  document.documentElement.toggleAttribute("data-transparent", isTransparent)
}

export const storeTheme = (theme: Theme): void =>
  localStorage.setItem(THEME_KEY, theme)

export const storeTransparency = (isTransparent: boolean): void =>
  localStorage.setItem(TRANSPARENCY_KEY, String(isTransparent))

/** Call this before `createRoot`. On the first launch nothing is stored, and the two defaults are
 * the ones of `settings.json`: follow the system, and transparent. */
export const applyStoredTheme = (): void => {
  const stored = localStorage.getItem(THEME_KEY)
  applyTheme(THEMES.find((theme) => theme === stored) ?? "system")
  applyTransparency(localStorage.getItem(TRANSPARENCY_KEY) !== "false")
}
