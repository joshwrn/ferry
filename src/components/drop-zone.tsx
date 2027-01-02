import {
  useState,
  type DragEvent,
  type ReactElement,
  type ReactNode,
} from "react"

const hasFiles = (event: DragEvent): boolean =>
  event.dataTransfer.types.includes("Files")

/** Takes files that are dropped anywhere on the window. */
export const DropZone = ({
  isEnabled,
  onDrop,
  children,
}: {
  isEnabled: boolean
  onDrop: (files: File[]) => void
  children: ReactNode
}): ReactElement => {
  const [isOver, setIsOver] = useState(false)

  return (
    <div
      // The panel slides in from outside the window, which must not make the page wider.
      // It is isolated so that the glow of a cover lies on its fill, and under everything else.
      className="relative isolate flex h-screen flex-col overflow-clip bg-page-surface"
      onDragOver={(event) => {
        if (!hasFiles(event)) return
        // The cover in the details takes a picture for itself.
        if (event.defaultPrevented) {
          setIsOver(false)
          return
        }
        // Without this, the browser opens the file in place of the page.
        event.preventDefault()
        event.dataTransfer.dropEffect = isEnabled ? "copy" : "none"
        setIsOver(isEnabled)
      }}
      onDragLeave={(event) => {
        // The pointer also leaves one element for another inside the window.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setIsOver(false)
      }}
      onDrop={(event) => {
        if (!hasFiles(event)) return
        setIsOver(false)
        if (event.defaultPrevented) return
        event.preventDefault()
        if (isEnabled) onDrop([...event.dataTransfer.files])
      }}
    >
      {children}
      {isOver && (
        <div className="pointer-events-none absolute inset-2 z-40 flex items-end justify-center rounded-xl bg-foreground/5 pb-16 ring-2 ring-foreground/40 ring-inset">
          <span className="rounded-full bg-popover px-4 py-2 text-sm font-medium text-popover-foreground shadow-md ring-1 ring-foreground/10">
            Drop to add to your Library
          </span>
        </div>
      )}
    </div>
  )
}
