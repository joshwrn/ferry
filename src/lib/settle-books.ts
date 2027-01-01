/** What stays free above and below the selected book. */
const MARGIN = 16

/** Gives the grid its last width at once, while the panel slides in or out beside it. With the width of each
 * moment, the number of books in a row would change a few times on the way, and the books would jump each time.
 * False when the panel does not slide. */
export const settleBooks = ({
  grid,
  panel,
  isOpening,
  selected,
}: {
  grid: HTMLElement
  panel: HTMLElement
  isOpening: boolean
  selected: Element | null
}): boolean => {
  const scroller = grid.parentElement
  const slide = panel
    .getAnimations?.()
    .find(
      (animation) =>
        "transitionProperty" in animation &&
        animation.transitionProperty === "--panel-shown",
    )
  if (!scroller || !slide) return false

  const top = selected?.getBoundingClientRect().y
  const { paddingLeft, paddingRight } = getComputedStyle(scroller)
  const beside = isOpening
    ? (panel.firstElementChild?.getBoundingClientRect().width ?? 0)
    : 0
  const width =
    scroller.clientWidth +
    panel.getBoundingClientRect().width -
    beside -
    Number.parseFloat(paddingLeft) -
    Number.parseFloat(paddingRight)
  grid.style.width = `${width}px`

  if (selected && top !== undefined) {
    // The selected book keeps its height on the screen, or comes into view.
    const view = scroller.getBoundingClientRect()
    const place = selected.getBoundingClientRect()
    const lowest = view.bottom - place.height - MARGIN
    const wanted = Math.max(view.top + MARGIN, Math.min(top, lowest))
    scroller.scrollTop += place.y - wanted
  }

  slide.finished.then(
    () => {
      grid.style.width = ""
    },
    // The panel has turned back halfway, and the slide that replaced this one sets the width.
    () => {},
  )
  return true
}
