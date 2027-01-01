import {
  useIsMutating,
  useMutation,
  type UseMutationResult,
} from "@tanstack/react-query"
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
      description: `${sent === 0 ? "No books" : countBooks(sent)} arrived. Connect it again, then send the rest.`,
    }
  if (failed.length > 0)
    return {
      title: `${countBooks(failed.length)} could not be sent`,
      description: listNames(failed),
    }
  return null
}

const SEND_KEY = ["send"]

/** Whether books are on their way, or are about to be. */
export const useIsSending = (): boolean =>
  useIsMutating({ mutationKey: SEND_KEY }) > 0

/** Sends books in one of the ways that main has. */
export const useSendBooks = (): UseMutationResult<
  void,
  Error,
  () => Promise<SendResult>
> =>
  useMutation({
    mutationKey: SEND_KEY,
    mutationFn: async (send) => {
      const message = describeSend(await send())
      if (message) toast.add({ type: "warning", ...message })
    },
  })
