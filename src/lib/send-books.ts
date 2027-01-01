import { useMutation, type UseMutationResult } from "@tanstack/react-query"
import type { SendResult } from "@shared/domain"

import { countBooks } from "@/lib/count-books"
import { listNames } from "@/lib/list-names"
import { toast } from "@/components/ui/toast"

/** What to tell the user after a Sync, or null when the marks on the covers say it all. */
export const describeSend = ({
  sent,
  failed,
  isCutOff,
}: SendResult): { title: string; description: string } | null => {
  if (isCutOff)
    return {
      title: "The Kindle went away",
      description: `${countBooks(sent)} arrived. Connect it again, and a Sync sends what is missing.`,
    }
  if (failed.length > 0)
    return {
      title: `${countBooks(failed.length)} could not be sent`,
      description: listNames(failed),
    }
  return null
}

/** Sends books in one of the ways that main has. */
export const useSendBooks = (): UseMutationResult<
  void,
  Error,
  () => Promise<SendResult>
> =>
  useMutation({
    mutationFn: async (send) => {
      const message = describeSend(await send())
      if (message) toast.add({ type: "warning", ...message })
    },
  })
