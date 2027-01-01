import type { ReactElement } from "react"

import { MIN_WIDTH, widestPanel } from "@/lib/panel-width"

const STEP = 20

/** The left edge of the panel, which the user drags to make it wider. A double click puts it back. */
export const ResizeHandle = ({
  width,
  onResize,
  onReset,
}: {
  width: number
  onResize: (width: number) => void
  onReset: () => void
}): ReactElement => (
  <div
    role="separator"
    aria-label="Width of the details"
    aria-orientation="vertical"
    aria-valuenow={Math.min(width, widestPanel())}
    aria-valuemin={MIN_WIDTH}
    aria-valuemax={widestPanel()}
    tabIndex={0}
    // Mostly inside the panel, because the scrollbar of the books is on the other side.
    className="absolute inset-y-0 -left-0.5 z-10 w-2 cursor-col-resize touch-none outline-none after:absolute after:inset-y-0 after:left-px after:w-0.5 after:transition-colors hover:after:bg-foreground/25 focus-visible:after:bg-ring"
    onPointerDown={(event) => {
      if (event.button !== 0) return
      // Or the drag would select text, and take the keyboard from a field.
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
    }}
    onPointerMove={(event) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId))
        onResize(window.innerWidth - event.clientX)
    }}
    onDoubleClick={onReset}
    onKeyDown={(event) => {
      const step = { ArrowLeft: STEP, ArrowRight: -STEP }[event.key]
      if (!step) return
      event.preventDefault()
      onResize(Math.min(width, widestPanel()) + step)
    }}
  />
)
