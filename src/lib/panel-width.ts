import { useState } from "react"

const KEY = "panelWidth"
const INITIAL = 320
export const MIN_WIDTH = 280
const MAX_WIDTH = 640
/** What stays for the books: two covers in a row. */
const BOOKS_WIDTH = 360

export const widestPanel = (): number =>
  Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, window.innerWidth - BOOKS_WIDTH))

const fit = (width: number): number =>
  Math.round(Math.min(Math.max(width, MIN_WIDTH), widestPanel()))

/** How wide the panel with the details is, which this window remembers the next time. */
export const usePanelWidth = (): {
  width: number
  /** Gives way in a narrow window, and comes back in a wide one. */
  cssWidth: string
  resize: (width: number) => void
  reset: () => void
} => {
  const [width, setWidth] = useState(
    () => Number(localStorage.getItem(KEY)) || INITIAL,
  )
  const resize = (next: number): void => {
    const fitting = fit(next)
    localStorage.setItem(KEY, String(fitting))
    setWidth(fitting)
  }
  return {
    width,
    cssWidth: `clamp(${MIN_WIDTH}px, ${width}px, calc(100vw - ${BOOKS_WIDTH}px))`,
    resize,
    reset: () => resize(INITIAL),
  }
}
