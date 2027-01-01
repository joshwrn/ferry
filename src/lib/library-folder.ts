import { useMutation, type UseMutationResult } from "@tanstack/react-query"
import type { FolderOffer } from "@shared/domain"

/** Asks the user for another Library folder and takes it at once. The answer is the offer that could
 * not be taken, with the reason. */
export const useChangeLibraryFolder = (): UseMutationResult<
  FolderOffer | null,
  Error,
  void
> =>
  useMutation({
    mutationFn: async () => {
      const offer = await window.api.chooseLibraryFolder()
      if (!offer || offer.problem) return offer
      await window.api.acceptLibraryFolder()
      return null
    },
  })
