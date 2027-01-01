import { useMutation, type UseMutationResult } from "@tanstack/react-query"
import type { FillInResult } from "@shared/domain"

import { countBooks } from "@/lib/count-books"
import { listNames } from "@/lib/list-names"
import { toast } from "@/components/ui/toast"

/** What to tell the user after a search for several books. The new details are not on the covers, so it
 * says also when all went well. Null when it was stopped before the first. */
export const describeFillIn = ({
  filledIn,
  notFound,
  failed,
  isCutOff,
}: FillInResult): { title: string; description?: string } | null => {
  const notes = [
    notFound.length > 0 && `Nothing new found for ${listNames(notFound)}.`,
    failed.length > 0 && `Could not fill in ${listNames(failed)}.`,
    isCutOff &&
      "Google and Open Library do not answer. Check your internet connection, or try the rest later.",
  ].filter((note) => note !== false)
  if (filledIn === 0 && notes.length === 0) return null
  return {
    title:
      filledIn > 0
        ? `Filled in the details of ${countBooks(filledIn)}`
        : "No details filled in",
    ...(notes.length > 0 && { description: notes.join(" ") }),
  }
}

export const useFillIn = (): UseMutationResult<void, Error, number[]> =>
  useMutation({
    mutationFn: async (ids) => {
      const message = describeFillIn(await window.api.fillIn(ids))
      if (message) toast.add(message)
    },
  })
