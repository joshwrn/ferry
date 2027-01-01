import type { ReactElement } from "react"
import { ChevronRightIcon } from "lucide-react"
import type { Control } from "react-hook-form"
import type { Book } from "@shared/domain"

import type { DetailsValues } from "@/lib/details-values"
import { useStoredChoice } from "@/lib/stored-choice"
import { cn } from "@/lib/utils"
import { LanguageField } from "@/components/details/language-field"
import { TextField } from "@/components/details/text-field"

export const MORE_NAMES = ["publisher", "language", "year", "tags"] as const

/** The details that are not often needed, which the user can leave closed. */
export const MoreFields = ({
  book,
  control,
  isReadOnly,
  mustShow,
}: {
  book: Book
  control: Control<DetailsValues>
  isReadOnly: boolean
  /** One of the fields has changed, such as by a look-up. */
  mustShow: boolean
}): ReactElement => {
  const [more, setMore] = useStoredChoice("more", ["closed", "open"], "closed")
  const isOpen = more === "open" || mustShow
  const field = { control, isReadOnly }
  const { isbn, language } = book.details

  return (
    <>
      <button
        type="button"
        aria-expanded={isOpen}
        className="flex items-center gap-1 self-start rounded-md text-xs text-muted-foreground hover:text-foreground"
        onClick={() => setMore(isOpen ? "closed" : "open")}
      >
        <ChevronRightIcon
          className={cn("size-3.5 transition-transform", isOpen && "rotate-90")}
        />
        More details
      </button>
      {isOpen && (
        <>
          <TextField {...field} name="publisher" label="Publisher" />
          <div className="flex gap-3">
            <LanguageField {...field} current={language ?? ""} />
            <TextField {...field} name="year" label="Year" className="w-18" />
          </div>
          <TextField
            {...field}
            name="tags"
            label="Tags"
            placeholder="Fantasy, Humour"
          />
          {isbn && (
            <p className="flex justify-between text-xs text-muted-foreground">
              ISBN
              <span className="text-foreground tabular-nums select-text">
                {isbn}
              </span>
            </p>
          )}
        </>
      )}
    </>
  )
}
