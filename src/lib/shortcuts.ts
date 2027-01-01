import { useEffect } from "react"

import { useLiveRef } from "@/lib/use-live-ref"

type Shortcut = {
  label: string
  /** `Mod` is ⌘, and every shortcut has it. */
  keys: string
}

/** Every shortcut in the app. A test fails when two entries want one key.
 *
 * Enter, Escape and ⌘V are not here. As app-wide shortcuts they would cancel the click of a focused
 * button and a paste into a field, so the grid and the form answer them. */
const DECLARED = {
  search: { label: "Search", keys: "Mod-f" },
  addBooks: { label: "Add books", keys: "Mod-o" },
  showGrid: { label: "Show as covers", keys: "Mod-1" },
  showList: { label: "Show as a list", keys: "Mod-2" },
  editDetails: { label: "Edit details", keys: "Mod-i" },
  sync: { label: "Sync", keys: "Shift-Mod-s" },
  openSettings: { label: "Settings", keys: "Mod-," },
  // Only the fields answer this one, so it has no handler here.
  save: { label: "Save", keys: "Mod-Enter" },
} satisfies Record<string, Shortcut>

export type ShortcutId = keyof typeof DECLARED

export const SHORTCUTS: Record<ShortcutId, Shortcut> = DECLARED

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

const runPressed = (event: KeyboardEvent): void => {
  for (const [id, run] of handlers) {
    if (!isPressed(event, SHORTCUTS[id].keys)) continue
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
