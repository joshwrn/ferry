import { type ReactElement } from "react"
import type { ResolvedTheme, Theme } from "@shared/domain"

import { cn } from "@/lib/utils"

// These colors are fixed. A preview draws a theme that the app is not in, so the tokens of the
// current theme cannot draw it.
const PREVIEW_COLORS: Record<
  ResolvedTheme,
  { page: string; bar: string; cover: string }
> = {
  light: {
    page: "bg-neutral-50",
    bar: "bg-neutral-300",
    cover: "bg-neutral-300",
  },
  dark: {
    page: "bg-neutral-900",
    bar: "bg-neutral-700",
    cover: "bg-neutral-700",
  },
}

const COVERS = [1, 2, 3, 4, 5, 6, 7, 8]

const WindowPreview = ({
  theme,
  className,
}: {
  theme: ResolvedTheme
  className?: string
}): ReactElement => {
  const { page, bar, cover } = PREVIEW_COLORS[theme]

  return (
    <span
      className={cn(
        "absolute inset-0 flex flex-col gap-2 p-2.5",
        page,
        className,
      )}
    >
      <span className={cn("h-1 w-1/3 shrink-0 rounded-full", bar)} />
      <span className="grid flex-1 grid-cols-4 grid-rows-2 gap-1.5">
        {COVERS.map((number) => (
          <span key={number} className={cn("rounded-[2px]", cover)} />
        ))}
      </span>
    </span>
  )
}

/** A small drawing of the app in one theme. `system` can be either, thus it shows both. */
export const ThemePreview = ({ theme }: { theme: Theme }): ReactElement => (
  <span
    aria-hidden="true"
    className="relative block aspect-[16/10] w-full overflow-hidden rounded-lg ring-1 ring-foreground/10"
  >
    <WindowPreview theme={theme === "dark" ? "dark" : "light"} />
    {theme === "system" && (
      <WindowPreview
        theme="dark"
        className="[clip-path:polygon(100%_0,100%_100%,0_100%)]"
      />
    )}
  </span>
)
