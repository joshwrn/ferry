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
  hasOldCovers,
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
  if (hasOldCovers)
    return {
      title: "KOReader still shows the old covers",
      description:
        "The app tries again when you next connect the Kindle. Or hold a book in KOReader, and choose “Refresh cached book information”.",
    }
  return null
}

const SEND_KEY = ["send"]

/** Whether books are on their way, or are about to be. */
export const useIsSending = (): boolean =>
  useIsMutating({ mutationKey: SEND_KEY }) > 0

// Main cannot stop what it has not heard of yet, which is the case while the details are being saved.
let sending = new AbortController()

/** Sends no more books after the one that is on its way. */
export const stopSending = (): Promise<void> => {
  sending.abort()
  sending = new AbortController()
  return window.api.stop("send")
}

/** Sends books in one of the ways that main has, once the open details are saved. Their panel says why
 * when they cannot be, and then nothing is sent. */
export const useSendBooks = (
  saveDetails: () => Promise<boolean>,
): UseMutationResult<void, Error, () => Promise<SendResult>> =>
  useMutation({
    mutationKey: SEND_KEY,
    mutationFn: async (send) => {
      const { signal } = sending
      if (!(await saveDetails()) || signal.aborted) return
      const message = describeSend(await send())
      if (message) toast.add({ type: "warning", ...message })
    },
  })
