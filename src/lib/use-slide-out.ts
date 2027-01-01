import { useLayoutEffect, useState, type RefObject } from "react"

/** Whether the content of a part is on the page. It stays there after the part closes, until the CSS transition of
 * the part has ended. */
export const useSlideOut = (
  isOpen: boolean,
  element: RefObject<HTMLElement | null>,
): boolean => {
  const [isThere, setThere] = useState(isOpen)
  if (isOpen && !isThere) setThere(true)

  useLayoutEffect(() => {
    if (isOpen) return
    // jsdom has no animations.
    const moves = element.current?.getAnimations?.() ?? []
    if (moves.length === 0) {
      setThere(false)
      return
    }
    let isStillClosed = true
    void Promise.allSettled(moves.map(({ finished }) => finished)).then(() => {
      if (isStillClosed) setThere(false)
    })
    return () => {
      isStillClosed = false
    }
  }, [isOpen, element])

  return isOpen || isThere
}
