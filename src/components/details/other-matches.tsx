import { useRef, useState, type ReactElement } from "react"
import { ChevronDownIcon, Loader2Icon } from "lucide-react"

import type { Match } from "@/lib/look-up"
import { CoverPreview } from "@/components/details/cover-preview"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const MatchCover = ({ cover }: Pick<Match, "cover">): ReactElement => {
  const [isBroken, setBroken] = useState(false)
  return (
    <span className="aspect-2/3 w-9 shrink-0 overflow-hidden rounded-[3px] bg-foreground/5 shadow-edge">
      {cover && !isBroken && (
        <CoverPreview
          address={cover.preview}
          onBroken={() => setBroken(true)}
        />
      )}
    </span>
  )
}

/** A menu of the matches, to take the details from another one. */
export const OtherMatches = ({
  matches,
  shown,
  isSearching,
  onRetry,
  onShow,
}: {
  matches: Match[]
  shown: Match
  /** More of them can still come. */
  isSearching: boolean
  /** Searches again. Null when nothing failed. */
  onRetry: (() => void) | null
  onShow: (id: string) => void
}): ReactElement | null => {
  const shownItem = useRef<HTMLDivElement>(null)
  if (isSearching)
    return (
      <span
        role="status"
        className="flex h-6 items-center gap-1.5 font-normal whitespace-nowrap text-muted-foreground"
      >
        <Loader2Icon aria-hidden className="size-3 shrink-0 animate-spin" />
        Searching…
      </span>
    )
  const others = matches.length - 1
  if (others < 1)
    return (
      onRetry && (
        <Button variant="outline" size="xs" onClick={onRetry}>
          Search again
        </Button>
      )
    )
  return (
    <DropdownMenu
      // It would open at the top, far from the one that is shown.
      onOpenChangeComplete={(isOpen) => isOpen && shownItem.current?.focus()}
    >
      <DropdownMenuTrigger render={<Button variant="outline" size="xs" />}>
        {others === 1 ? "1 other" : `${others} others`}
        <ChevronDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-96 w-88">
        <DropdownMenuRadioGroup value={shown.id} onValueChange={onShow}>
          {matches.map(({ id, title, authors, edition, cover }) => (
            <DropdownMenuRadioItem
              key={id}
              ref={id === shown.id ? shownItem : undefined}
              value={id}
              label={title}
              closeOnClick
              className="gap-3 py-1.5"
            >
              <MatchCover cover={cover} />
              <span className="min-w-0 flex-1 text-xs text-muted-foreground">
                <span
                  dir="auto"
                  title={title}
                  className="block truncate text-sm text-foreground"
                >
                  {title}
                </span>
                <span dir="auto" className="block truncate">
                  {authors}
                </span>
                <span dir="auto" className="block truncate">
                  {edition}
                </span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
