import { useEffect, useRef, type RefObject } from "react"

/** The current value of something, in a ref that a callback outside React can read.
 *
 * The write is in an effect, because React does not promise to run a render one time. An effect with
 * no dependency list runs after every render, so the ref is current before the user can press a key. */
export const useLiveRef = <TValue>(value: TValue): RefObject<TValue> => {
  const live = useRef(value)

  useEffect(() => {
    live.current = value
  })

  return live
}
