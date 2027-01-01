let scrimCount = 0

/** The `ref` of a scrim. While one is mounted, the body has `data-scrim-open`, and shortcuts do
 * nothing (`lib/shortcuts.ts`). */
export const markScrim = (scrim: HTMLElement | null): (() => void) => {
  if (!scrim) return () => {}
  scrimCount += 1
  document.body.toggleAttribute("data-scrim-open", true)
  return () => {
    scrimCount -= 1
    document.body.toggleAttribute("data-scrim-open", scrimCount > 0)
  }
}
