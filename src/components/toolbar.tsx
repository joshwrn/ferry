import type { ReactElement, ReactNode, Ref } from "react"
import {
  ArrowUpDownIcon,
  LayoutGridIcon,
  ListIcon,
  PanelRightIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  type LucideIcon,
} from "lucide-react"

import { SORTS, type Order, type Sort } from "@/lib/book-order"
import { SHORTCUTS, type ShortcutId } from "@/lib/shortcuts"
import { cn } from "@/lib/utils"
import type { View } from "@/components/book-list"
import { ShortcutTooltip } from "@/components/shortcut-tooltip"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"

const SORT_LABELS: Record<Sort, string> = {
  author: "Author",
  title: "Title",
  added: "Recently added",
  read: "Recently read",
}

const REVERSED_LABELS: Record<Sort, string> = {
  author: "Author, Z–A",
  title: "Title, Z–A",
  added: "Oldest added",
  read: "Oldest read",
}

/** As quiet as "Up to date" beside it, until it is used. */
const QUIET = "text-muted-foreground aria-expanded:text-foreground"

const ToolbarButton = ({
  id,
  icon: Icon,
  isPressed,
  onClick,
}: {
  id: ShortcutId
  icon: LucideIcon
  isPressed?: boolean
  onClick: () => void
}): ReactElement => (
  <ShortcutTooltip id={id}>
    <Button
      variant="ghost"
      size="icon"
      aria-label={SHORTCUTS[id].label}
      aria-pressed={isPressed}
      className={cn(
        QUIET,
        "aria-pressed:bg-foreground/10 aria-pressed:text-foreground",
      )}
      onClick={onClick}
    >
      <Icon />
    </Button>
  </ShortcutTooltip>
)

export type ShelfTools = {
  query: string
  onSearch: (query: string) => void
  searchRef: Ref<HTMLInputElement>
  order: Order
  onSort: (sort: Sort) => void
  view: View
  onView: (view: View) => void
  onAdd: () => void
  isPanelOpen: boolean
  onTogglePanel: () => void
  syncButton: ReactNode
}

const ShelfToolbar = ({
  query,
  onSearch,
  searchRef,
  order: { sort, isReversed },
  onSort,
  view,
  onView,
  onAdd,
  isPanelOpen,
  onTogglePanel,
  syncButton,
}: ShelfTools): ReactElement => (
  <>
    <InputGroup className="no-drag mr-2 w-56 shrink rounded-full">
      <InputGroupAddon className="pl-3">
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        ref={searchRef}
        type="search"
        aria-label="Search"
        placeholder="Search"
        value={query}
        onChange={(event) => onSearch(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || query === "") return
          event.preventDefault()
          onSearch("")
        }}
      />
    </InputGroup>
    <div className="no-drag ml-auto flex items-center gap-1">
      {syncButton}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" className={QUIET} />}
        >
          <ArrowUpDownIcon />
          {(isReversed ? REVERSED_LABELS : SORT_LABELS)[sort]}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup
            value={isReversed ? null : sort}
            onValueChange={onSort}
          >
            {SORTS.map((value) => (
              <DropdownMenuRadioItem key={value} value={value}>
                {SORT_LABELS[value]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <ToolbarButton
        id="showGrid"
        icon={LayoutGridIcon}
        isPressed={view === "grid"}
        onClick={() => onView("grid")}
      />
      <ToolbarButton
        id="showList"
        icon={ListIcon}
        isPressed={view === "list"}
        onClick={() => onView("list")}
      />
      <ToolbarButton
        id="editDetails"
        icon={PanelRightIcon}
        isPressed={isPanelOpen}
        onClick={onTogglePanel}
      />
      <ToolbarButton id="addBooks" icon={PlusIcon} onClick={onAdd} />
    </div>
  </>
)

/** The top of the window, which also drags it. The left padding clears the traffic lights
 * (`trafficLightPosition` in `electron/main.ts`). Together with the 8px over the page below it, there is as much
 * room under the search field as above it. */
export const Toolbar = ({
  tools,
  onOpenSettings,
}: {
  /** Null while there are no books to work on. */
  tools: ShelfTools | null
  onOpenSettings: () => void
}): ReactElement => (
  <header className="drag-region flex h-12 shrink-0 items-center gap-1 pt-3 pr-4 pb-1 pl-24">
    {tools ? <ShelfToolbar {...tools} /> : <span className="flex-1" />}
    <div className="no-drag">
      <ToolbarButton
        id="openSettings"
        icon={SettingsIcon}
        onClick={onOpenSettings}
      />
    </div>
  </header>
)
