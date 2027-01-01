import { useEffect } from "react"

import { useLiveRef } from "@/lib/use-live-ref"

/** Where a shortcut works. `outsideField` leaves its key to a field that holds the focus. `field` is
 * for a key that only a field answers, so it has no handler here. */
type ShortcutPlace = "anywhere" | "outsideField" | "field"

type Shortcut = {
  label: string
  place: ShortcutPlace
  /** `Mod` is ⌘, and every shortcut has it. */
  keys: string
}

/** Every shortcut in the app. A test fails when two entries want one key.
 *
 * Enter, Escape and ⌘V are not here. As app-wide shortcuts they would cancel the click of a focused
 * button and a paste into a field, so the grid and the form answer them. */
const DECLARED = {
  search: { label: "Search", place: "anywhere", keys: "Mod-f" },
  addBooks: { label: "Add books", place: "anywhere", keys: "Mod-o" },
  showGrid: { label: "Show as covers", place: "anywhere", keys: "Mod-1" },
  showList: { label: "Show as a list", place: "anywhere", keys: "Mod-2" },
  editDetails: {
    label: "Edit details",
    place: "outsideField",
    keys: "Mod-i",
  },
  sync: { label: "Sync", place: "anywhere", keys: "Shift-Mod-s" },
  openSettings: { label: "Settings", place: "anywhere", keys: "Mod-," },
  save: { label: "Save", place: "field", keys: "Mod-Enter" },
} satisfies Record<string, Shortcut>

export type ShortcutId = keyof typeof DECLARED

export const SHORTCUTS: Record<ShortcutId, Shortcut> = DECLARED

const FIELD =
  'input, textarea, [contenteditable="true"], [role="textbox"], [role="combobox"]'

const SYMBOLS: Record<string, string> = {
  Mod: "⌘",
  Shift: "⇧",
  Enter: "↵",
  Backspace: "⌫",
}

/** Writes the keys of a shortcut the way macOS does: ⇧⌘S. */
export const formatKeys = (keys: string): string =>
  keys
    .split("-")
    .map((key) => SYMBOLS[key] ?? key.toUpperCase())
    .join("")

const isPressed = (event: KeyboardEvent, keys: string): boolean => {
  const isPlain = !event.altKey && !event.ctrlKey && event.metaKey
  if (!isPlain || event.shiftKey !== keys.includes("Shift-")) return false

  // The browser reports "S" for ⇧S, and for S with Caps Lock on.
  const key = keys.slice(keys.lastIndexOf("-") + 1)
  return event.key.toLowerCase() === key.toLowerCase()
}

/** The shortcut that a press belongs to, for a field that must not give the key a second job. */
export const shortcutPressed = (event: KeyboardEvent): Shortcut | undefined =>
  Object.values(SHORTCUTS).find(({ keys }) => isPressed(event, keys))

const handlers = new Map<ShortcutId, () => void>()

const isInField = (event: KeyboardEvent): boolean =>
  event.target instanceof Element && event.target.closest(FIELD) !== null

const runPressed = (event: KeyboardEvent): void => {
  for (const [id, run] of handlers) {
    const { place, keys } = SHORTCUTS[id]
    if (!isPressed(event, keys)) continue
    if (place === "outsideField" && isInField(event)) return
    event.preventDefault()
    // A dialog waits for an answer, and a shortcut would change the page behind it. A held key would
    // run the shortcut many times a second.
    if (!event.repeat && !document.body.hasAttribute("data-scrim-open")) run()
    return
  }
}

const bind = (id: ShortcutId, run: () => void): (() => void) => {
  // In the capture phase, because a base-ui menu stops the keys that it uses for typeahead before
  // they bubble. The browser ignores a listener it already has, so binding again is harmless.
  window.addEventListener("keydown", runPressed, true)
  handlers.set(id, run)

  return () => {
    // The next component can bind the shortcut before this one leaves.
    if (handlers.get(id) === run) handlers.delete(id)
  }
}

/** `null` leaves the shortcut unbound. */
export const useShortcut = (id: ShortcutId, run: (() => void) | null): void => {
  const latest = useLiveRef(run)
  const isBound = run !== null
  useEffect(() => {
    if (!isBound) return
    return bind(id, () => latest.current?.())
  }, [id, isBound])
}
