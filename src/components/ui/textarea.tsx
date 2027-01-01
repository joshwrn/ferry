import * as React from "react"

import { SHORTCUTS, shortcutPressed } from "@/lib/shortcuts"
import { cn } from "@/lib/utils"

function Textarea({
  className,
  onKeyDown,
  ...props
}: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      // The focus border is a stronger `--input`, not `--ring`. This field shows no ring, so the
      // border carries all of the signal, and `--ring` makes the field look lit instead of
      // focused. A fifth of the foreground is sufficient.
      //
      // `field-sizing-content` makes the longest word the least width of the field, so a pasted URL
      // would push a dialog wider than its card. `wrap-anywhere` lets that word break.
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-base wrap-anywhere transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-foreground/20 disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/45 dark:focus-visible:border-white/20 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className,
      )}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.defaultPrevented) return
        if (shortcutPressed(event.nativeEvent) !== SHORTCUTS.save) return
        // A press on the submit button, and not `requestSubmit`. A disabled button then blocks the send,
        // as it blocks Enter in a one-line field, and a second press cannot send the form twice.
        event.preventDefault()
        event.currentTarget.form
          ?.querySelector<HTMLButtonElement>('button[type="submit"]')
          ?.click()
      }}
      {...props}
    />
  )
}

export { Textarea }
