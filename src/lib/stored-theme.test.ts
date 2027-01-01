import { beforeEach, describe, expect, it, vi } from "vitest"

import { applyStoredTheme, storeTheme, storeTransparency } from "./stored-theme"

const root = document.documentElement

describe("The look before the first paint", () => {
  beforeEach(() => {
    root.classList.remove("dark")
    root.removeAttribute("data-transparent")
  })

  it("is transparent on the first launch", () => {
    applyStoredTheme()

    expect(root).toHaveAttribute("data-transparent")
    expect(root).not.toHaveClass("dark")
  })

  it("is dark on the first launch when the system is", () => {
    vi.spyOn(window, "matchMedia").mockReturnValueOnce({
      matches: true,
    } as MediaQueryList)
    applyStoredTheme()

    expect(root).toHaveClass("dark")
    expect(root).toHaveAttribute("data-transparent")
  })

  it("is what the user chose on the next launch", () => {
    storeTheme("dark")
    storeTransparency(false)
    applyStoredTheme()

    expect(root).toHaveClass("dark")
    expect(root).not.toHaveAttribute("data-transparent")
  })

  it("follows the system when the stored theme is not a theme", () => {
    localStorage.setItem("theme", "solarized")
    applyStoredTheme()

    expect(root).not.toHaveClass("dark")
  })
})
