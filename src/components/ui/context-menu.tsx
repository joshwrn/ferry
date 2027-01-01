import { Combobox } from "@base-ui/react/combobox"
import { ContextMenu as ContextMenuPrimitive } from "@base-ui/react/context-menu"
import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { ChevronRightIcon, SearchIcon } from "lucide-react"

import { cn } from "@/lib/utils"

function ContextMenu({ ...props }: ContextMenuPrimitive.Root.Props) {
  return <ContextMenuPrimitive.Root data-slot="context-menu" {...props} />
}

function ContextMenuTrigger({ ...props }: ContextMenuPrimitive.Trigger.Props) {
  return (
    <ContextMenuPrimitive.Trigger data-slot="context-menu-trigger" {...props} />
  )
}

function ContextMenuContent({
  className,
  ...props
}: ContextMenuPrimitive.Popup.Props) {
  return (
    <ContextMenuPrimitive.Portal>
      <ContextMenuPrimitive.Positioner className="isolate z-50">
        <ContextMenuPrimitive.Popup
          data-slot="context-menu-content"
          className={cn(
            "relative isolate z-50 max-w-72 min-w-40 origin-(--transform-origin) overflow-hidden rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
            className,
          )}
          {...props}
        />
      </ContextMenuPrimitive.Positioner>
    </ContextMenuPrimitive.Portal>
  )
}

const ITEM =
  "relative flex w-full cursor-default items-center gap-1.5 rounded-md px-1.5 py-1 text-sm whitespace-nowrap outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

function ContextMenuItem({
  className,
  variant = "default",
  ...props
}: ContextMenuPrimitive.Item.Props & {
  variant?: "default" | "destructive"
}) {
  return (
    <ContextMenuPrimitive.Item
      data-slot="context-menu-item"
      className={cn(
        ITEM,
        variant === "destructive" &&
          "text-destructive data-highlighted:bg-destructive/10 data-highlighted:text-destructive",
        className,
      )}
      {...props}
    />
  )
}

function ContextMenuSeparator({
  className,
  ...props
}: ContextMenuPrimitive.Separator.Props) {
  return (
    <ContextMenuPrimitive.Separator
      data-slot="context-menu-separator"
      className={cn("-mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  )
}

/** A submenu with a search field, for a list too long to read through. */
function ContextMenuSearchSub({
  ...props
}: ContextMenuPrimitive.SubmenuRoot.Props) {
  const { contains } = Combobox.useFilter()
  return (
    <MenuPrimitive.FilterProvider
      autoHighlight
      filter={(text, query) =>
        query.split(/\s+/).every((word) => contains(text, word))
      }
    >
      <ContextMenuPrimitive.SubmenuRoot
        data-slot="context-menu-sub"
        {...props}
      />
    </MenuPrimitive.FilterProvider>
  )
}

function ContextMenuSubTrigger({
  className,
  children,
  ...props
}: ContextMenuPrimitive.SubmenuTrigger.Props) {
  return (
    <ContextMenuPrimitive.SubmenuTrigger
      data-slot="context-menu-sub-trigger"
      className={cn(ITEM, "data-popup-open:bg-accent", className)}
      {...props}
    >
      {children}
      <ChevronRightIcon className="ml-auto text-muted-foreground" />
    </ContextMenuPrimitive.SubmenuTrigger>
  )
}

/** Near the bottom of the window a submenu hangs from its lower edge. As the list got shorter, the
 * search field at the top would move away from what the user types. */
const keepOpeningHeight = (popup: HTMLElement | null): void => {
  if (popup) popup.style.height = `${popup.offsetHeight}px`
}

/** The field matches the `label` of an item, or its text where it has none. */
function ContextMenuSearchSubContent({
  placeholder,
  emptyText,
  children,
}: {
  placeholder: string
  emptyText: string
  children: React.ReactNode
}) {
  return (
    <ContextMenuContent
      ref={keepOpeningHeight}
      data-slot="context-menu-sub-content"
      className="flex max-h-(--available-height) w-72 flex-col p-0"
    >
      <div className="flex shrink-0 items-center gap-2 border-b px-3">
        <SearchIcon className="size-4 shrink-0 opacity-50" />
        <MenuPrimitive.Input
          // Base UI focuses the field on a click or a key. After a hover, it waits for the pointer
          // to enter the submenu, and the first letters would be lost.
          autoFocus
          aria-label={placeholder}
          placeholder={placeholder}
          className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-hidden placeholder:text-muted-foreground"
        />
      </div>
      <MenuPrimitive.Empty className="py-6 text-center text-sm text-muted-foreground">
        {emptyText}
      </MenuPrimitive.Empty>
      <MenuPrimitive.List className="max-h-72 min-h-0 scroll-py-1 overflow-y-auto p-1 outline-hidden">
        {children}
      </MenuPrimitive.List>
    </ContextMenuContent>
  )
}

export {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSearchSub,
  ContextMenuSubTrigger,
  ContextMenuSearchSubContent,
}
