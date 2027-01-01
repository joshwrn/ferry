import "@testing-library/jest-dom/vitest"

import { cleanup } from "@testing-library/react"
import { afterEach } from "vitest"

// jsdom has no `matchMedia`. A "no" to each query is the light theme, with motion allowed.
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  addEventListener: () => {},
  removeEventListener: () => {},
})) as unknown as typeof window.matchMedia

globalThis.ResizeObserver ??= class {
  public observe(): void {}
  public unobserve(): void {}
  public disconnect(): void {}
} as typeof ResizeObserver

Element.prototype.scrollIntoView ??= () => {}

// The app is for macOS only, and jsdom reports no platform.
Object.defineProperty(window.navigator, "platform", { value: "MacIntel" })

afterEach(() => {
  cleanup()
  localStorage.clear()
})
