import * as React from "react"

import { useFormatKeys } from "@/lib/shortcuts"
import { cn } from "@/lib/utils"

/** The keys of a shortcut, written the way the reader's machine writes them. */
function Kbd({
  keys,
  className,
  ...props
}: Omit<React.ComponentProps<"kbd">, "children"> & {
  keys: string
}): React.ReactElement {
  const formatKeys = useFormatKeys()

  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "pointer-events-none shrink-0 rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[0.625rem] text-muted-foreground select-none",
        className,
      )}
      {...props}
    >
      {formatKeys(keys)}
    </kbd>
  )
}

export { Kbd }
