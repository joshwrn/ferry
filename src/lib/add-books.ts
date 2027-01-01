import { useMutation, type UseMutationResult } from "@tanstack/react-query"
import type { AddResult } from "@shared/domain"

import { countBooks } from "@/lib/count-books"
import { toast } from "@/components/ui/toast"

const listNames = (names: string[]): string => {
  const shown = names.slice(0, 3).map((name) => `“${name}”`)
  const more = names.length - shown.length
  return more > 0 ? `${shown.join(", ")} and ${more} more` : shown.join(", ")
}

/** What to tell the user about the books that were not added, or null when every book was. The ones
 * that were added are on the screen, and need no message. */
export const describeAdd = ({
  added,
  alreadyThere,
  unreadable,
  unsupported,
}: AddResult): { title: string; description: string } | null => {
  const notes = [
    alreadyThere > 0 && `${countBooks(alreadyThere)} already in your Library.`,
    unreadable.length > 0 && `Could not read ${listNames(unreadable)}.`,
    unsupported.length > 0 && `Not an EPUB: ${listNames(unsupported)}.`,
  ].filter((note) => note !== false)

  if (notes.length === 0) {
    return added > 0
      ? null
      : { title: "No books added", description: "There are no EPUBs in it." }
  }
  return {
    title: added > 0 ? `Added ${countBooks(added)}` : "No books added",
    description: notes.join(" "),
  }
}

/** Adds books in one of the ways that main has, and tells the user what was left out. */
export const useAddBooks = ({
  onAdded,
}: {
  onAdded?: () => void
} = {}): UseMutationResult<void, Error, () => Promise<AddResult | null>> =>
  useMutation({
    mutationFn: async (add) => {
      const result = await add()
      if (!result) return
      if (result.added > 0) onAdded?.()
      const message = describeAdd(result)
      if (message) toast.add(message)
    },
  })
