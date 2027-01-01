/** Gives the books their last width at once, while the panel slides in or out beside them. With the width of each
 * moment, the covers in a row and the columns of the list would change on the way, and the books would jump. */
export const settleBooks = ({
  content,
  panel,
  isOpening,
  selected,
}: {
  /** What holds the books, inside the element that scrolls. */
  content: HTMLElement
  panel: HTMLElement
  isOpening: boolean
  selected: Element | null
}): void => {
  const scroller = content.parentElement
  const slide = panel
    .getAnimations?.()
    .find(
      (animation) =>
        "transitionProperty" in animation &&
        animation.transitionProperty === "--panel-shown",
    )
  if (!scroller || !slide) {
    // A panel that turns back before its first frame does not slide at all.
    content.style.width = ""
    return
  }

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
  content.style.width = `${width}px`
  // The selected book keeps its height on the screen.
  if (selected && top !== undefined)
    scroller.scrollTop += selected.getBoundingClientRect().y - top

  slide.finished.then(
    () => {
      content.style.width = ""
    },
    // The panel has turned back, and the next call sets the width.
    () => {},
  )
}
