import { useMutation, type UseMutationResult } from "@tanstack/react-query"
import type { FolderOffer, Side } from "@shared/domain"

/** Asks the user for another folder and takes it at once. The answer is the offer that could not be
 * taken, with the reason. */
export const useChangeFolder = (
  side: Side,
): UseMutationResult<FolderOffer | null, Error, void> =>
  useMutation({
    mutationFn: async () => {
      const offer = await window.api.chooseFolder(side)
      if (!offer || offer.problem) return offer
      await window.api.acceptFolder(side)
      return null
    },
  })
