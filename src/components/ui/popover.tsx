import { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import { cn } from "@/lib/utils"

function Popover({ ...props }: PopoverPrimitive.Root.Props) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />
}

function PopoverTrigger({ ...props }: PopoverPrimitive.Trigger.Props) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
}

function PopoverContent({
  className,
  side = "bottom",
  sideOffset = 8,
  align = "center",
  alignOffset = 0,
  anchor,
  ...props
}: PopoverPrimitive.Popup.Props &
  Pick<
    PopoverPrimitive.Positioner.Props,
    "align" | "alignOffset" | "anchor" | "side" | "sideOffset"
  >) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        // `fixed` gives the popup viewport coordinates, not document coordinates.
        //
        // The Base UI default is `absolute`. For the first paint after it places the popup,
        // Base UI puts the popup at the document origin, at top: -scrollY. On a scrolled page
        // that position is far above the window. A child that measures itself in that frame
        // finds itself off screen. cmdk scrolls its selected row into view when it mounts, and
        // the browser then scrolls the document to reach that row. The page under the user
        // jumps. Viewport coordinates have no such in-between state. The popup sits below its
        // trigger from the first frame, so `scrollIntoView` stays inside the list.
        positionMethod="fixed"
        className="isolate z-50"
      >
        {/* `outline-none` on the popup itself. Base UI gives the popup `tabindex="-1"` and moves
            the focus to it whenever the focused control inside it goes away, which a send button
            does the moment it is disabled. Chromium then draws a focus ring around the whole
            panel. The ring says nothing: the panel is not a control, and the reader did not tab
            to it. */}
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          className={cn(
            "relative isolate z-50 max-h-(--available-height) w-72 origin-(--transform-origin) rounded-xl bg-popover p-0 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 outline-none data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
            className,
          )}
          {...props}
        />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  )
}

function PopoverTitle({ className, ...props }: PopoverPrimitive.Title.Props) {
  return (
    <PopoverPrimitive.Title
      data-slot="popover-title"
      className={cn(
        "font-heading text-sm font-medium text-foreground",
        className,
      )}
      {...props}
    />
  )
}

export { Popover, PopoverTrigger, PopoverContent, PopoverTitle }
