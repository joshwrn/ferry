/** The same as `slide-panel` in `index.css`, so that the books keep up with the edge of the panel. */
const TIMING = { duration: 350, easing: "cubic-bezier(0.32, 0.72, 0, 1)" }
const ID = "slide-books"
/** What stays free above and below the selected book. */
const MARGIN = 16

const placesOf = (books: Element[]): DOMRect[] =>
  books.map((book) => book.getBoundingClientRect())

const moveOf = (from: DOMRect, to: DOMRect): Keyframe[] => {
  const x = from.x - to.x
  const y = from.y - to.y
  // A book that goes to another row would fly over the others.
  if (Math.hypot(x, y) > to.width) return [{ opacity: 0 }, { opacity: 1 }]
  return [
    {
      transformOrigin: "0 0",
      transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})`,
    },
    { transformOrigin: "0 0", transform: "none" },
  ]
}

/** Moves the books of the grid to where they are beside the panel, or without it, while the panel slides.
 * The grid gets its last width at once. With the width of each moment, the number of books in a row would
 * change a few times on the way, and the books would jump each time.
 * False when the panel does not slide. */
export const slideBooks = ({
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

  const books = [...grid.children]
  const before = placesOf(books)
  const top = selected?.getBoundingClientRect().y
  for (const book of books)
    for (const animation of book.getAnimations())
      if (animation.id === ID) animation.cancel()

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

  const view = scroller.getBoundingClientRect()
  const isInView = (place: DOMRect): boolean =>
    place.bottom > view.top && place.top < view.bottom
  const after = placesOf(books)
  for (const [index, book] of books.entries()) {
    const from = before[index]
    const to = after[index]
    if (from && to && (isInView(from) || isInView(to)))
      book.animate(moveOf(from, to), { id: ID, ...TIMING })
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
